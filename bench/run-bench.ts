/**
 * Reproducible benchmark runner for AccessFix.
 *
 * Part 1: Ground-truth mutation corpus (clean pages -> programmatic defect injection).
 *         Measures per-rule recall, share of fixes VERIFIED, regressions (target 0),
 *         idempotency rate, and runtime per page.
 * Part 2: Independent cross-check against axe-core (in jsdom, ONLY here in bench/)
 *         on public URLs from bench/real-urls.json (fetched live, HTML never committed).
 *         Reports "agreement with axe-core", NEVER "accuracy".
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import axe from 'axe-core';
import { JSDOM } from 'jsdom';
import { runEngine } from '../src/engine/pipeline';
import { DEFAULT_RULES } from '../src/engine/rules';
import type { RuleId } from '../src/engine/types';
import { fetchHtmlSafely } from '../src/infra/url-fetcher';
import { applyAllMutations, MUTATORS } from './mutate';

interface PerRuleStats {
  ruleId: RuleId;
  injected: number;
  detected: number;
  recallPct: number;
  fixesApplied: number;
  fixesVerified: number;
  verifiedPct: number;
}

interface RealPageRuleComparison {
  accessfixRule: RuleId;
  axeRules: string[];
  accessfixCount: number;
  axeCount: number;
  presenceAgrees: boolean;
  exactCountAgrees: boolean;
}

interface RealPageBenchmarkEntry {
  label: string;
  url: string;
  status: 'ok' | 'fetch_failed';
  error?: string;
  bytes?: number;
  accessfixMs?: number;
  comparisons: RealPageRuleComparison[];
}

export interface BenchmarkResults {
  generatedAt: string;
  nodeVersion: string;
  mutationCorpus: {
    cleanPagesCount: number;
    cleanPagesViolations: number;
    mutatedCasesCount: number;
    totalInjected: number;
    totalDetected: number;
    overallRecallPct: number;
    totalFixesApplied: number;
    totalFixesVerified: number;
    overallVerifiedPct: number;
    totalRegressions: number;
    idempotentCases: number;
    idempotencyPct: number;
    avgMsPerPage: number;
    medianMsPerPage: number;
    perRule: PerRuleStats[];
  };
  axeAgreement: {
    pagesAttempted: number;
    pagesMeasured: number;
    totalRuleChecks: number;
    presenceAgreementCount: number;
    presenceAgreementPct: number;
    exactCountAgreementCount: number;
    exactCountAgreementPct: number;
    note: string;
    pages: RealPageBenchmarkEntry[];
  };
  limitations: string[];
}

const AXE_RULE_MAPPING: Array<{ accessfixRule: RuleId; axeRules: string[] }> = [
  { accessfixRule: 'img-alt', axeRules: ['image-alt'] },
  { accessfixRule: 'control-name', axeRules: ['button-name', 'link-name', 'label'] },
  { accessfixRule: 'html-lang', axeRules: ['html-has-lang'] },
  { accessfixRule: 'document-title', axeRules: ['document-title'] },
  { accessfixRule: 'positive-tabindex', axeRules: ['tabindex'] },
  { accessfixRule: 'heading-order', axeRules: ['heading-order', 'page-has-heading-one'] },
  { accessfixRule: 'landmark-main', axeRules: ['landmark-one-main'] },
];

function pct(num: number, den: number): number {
  if (den === 0) return 0;
  return Number(((num / den) * 100).toFixed(1));
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const med = sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
  return Number(med.toFixed(2));
}

async function runAxeOnHtml(html: string): Promise<Map<string, number>> {
  // Strip page scripts before loading in jsdom so only axe-core executes in the isolated DOM
  const scriptFreeHtml = html.replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '');
  const dom = new JSDOM(scriptFreeHtml, {
    url: 'https://benchmark.local/',
    runScripts: 'dangerously',
    pretendToBeVisual: false,
  });

  const { window } = dom;
  const allAxeRuleIds = AXE_RULE_MAPPING.flatMap((m) => m.axeRules);

  // Inject axe-core into the isolated jsdom window and run only mapped static rules
  window.eval(axe.source);
  const axeInstance = (window as unknown as { axe: typeof axe }).axe;

  const result = await axeInstance.run(window.document.documentElement, {
    runOnly: {
      type: 'rule',
      values: allAxeRuleIds,
    },
    resultTypes: ['violations'],
  });

  const counts = new Map<string, number>();
  for (const ruleId of allAxeRuleIds) {
    counts.set(ruleId, 0);
  }
  for (const violation of result.violations) {
    counts.set(violation.id, violation.nodes.length);
  }

  window.close();
  return counts;
}

async function main() {
  const corpusDir = path.resolve(process.cwd(), 'bench/corpus');
  const corpusFiles = (await fs.readdir(corpusDir)).filter((f) => f.endsWith('.html')).sort();

  const cleanPages = await Promise.all(
    corpusFiles.map(async (file) => ({
      name: file,
      html: await fs.readFile(path.join(corpusDir, file), 'utf8'),
    })),
  );

  // 1. Verify clean baseline pages start at 0 violations
  let cleanPagesViolations = 0;
  for (const page of cleanPages) {
    const baseReport = runEngine(page.html, { rules: DEFAULT_RULES });
    cleanPagesViolations += baseReport.summary.violationsFound;
  }

  // 2. Run single-defect mutations (5 pages x 9 rules) + combined multi-defect mutations (5 pages)
  const ruleAccumulator = new Map<
    RuleId,
    { injected: number; detected: number; fixesApplied: number; fixesVerified: number }
  >();
  for (const m of MUTATORS) {
    ruleAccumulator.set(m.ruleId, {
      injected: 0,
      detected: 0,
      fixesApplied: 0,
      fixesVerified: 0,
    });
  }

  let mutatedCasesCount = 0;
  let totalRegressions = 0;
  let idempotentCases = 0;
  const timingsMs: number[] = [];

  // Single-rule mutations
  for (const page of cleanPages) {
    for (const mutator of MUTATORS) {
      const { mutatedHtml, injectedCount } = mutator.apply(page.html);
      if (injectedCount === 0) continue;

      mutatedCasesCount += 1;
      const t0 = performance.now();
      const report = runEngine(mutatedHtml, { rules: DEFAULT_RULES });
      const elapsed = performance.now() - t0;
      timingsMs.push(elapsed);

      const acc = ruleAccumulator.get(mutator.ruleId)!;
      const detectedForRule = report.violations.filter(
        (v) => v.ruleId === mutator.ruleId && v.status === 'violation',
      ).length;
      const appliedForRule = report.fixes.filter(
        (f) => f.ruleId === mutator.ruleId && f.verificationStatus !== 'SKIPPED_CONFLICT',
      ).length;
      const verifiedForRule = report.fixes.filter(
        (f) => f.ruleId === mutator.ruleId && f.verificationStatus === 'VERIFIED',
      ).length;

      acc.injected += injectedCount;
      acc.detected += Math.min(injectedCount, detectedForRule);
      acc.fixesApplied += appliedForRule;
      acc.fixesVerified += verifiedForRule;

      totalRegressions += report.summary.regressionsIntroduced;
      if (report.summary.isIdempotent) idempotentCases += 1;
    }

    // Combined multi-defect mutation (all 9 rules injected together!)
    const combined = applyAllMutations(page.html);
    mutatedCasesCount += 1;
    const t0 = performance.now();
    const combinedReport = runEngine(combined.mutatedHtml, { rules: DEFAULT_RULES });
    timingsMs.push(performance.now() - t0);

    for (const [ruleKey, injectedCount] of Object.entries(combined.injectedByRule)) {
      const ruleId = ruleKey as RuleId;
      const count = injectedCount ?? 0;
      if (count === 0) continue;
      const acc = ruleAccumulator.get(ruleId)!;
      const detectedForRule = combinedReport.violations.filter(
        (v) => v.ruleId === ruleId && v.status === 'violation',
      ).length;
      const appliedForRule = combinedReport.fixes.filter(
        (f) => f.ruleId === ruleId && f.verificationStatus !== 'SKIPPED_CONFLICT',
      ).length;
      const verifiedForRule = combinedReport.fixes.filter(
        (f) => f.ruleId === ruleId && f.verificationStatus === 'VERIFIED',
      ).length;

      acc.injected += count;
      acc.detected += Math.min(count, detectedForRule);
      acc.fixesApplied += appliedForRule;
      acc.fixesVerified += verifiedForRule;
    }

    totalRegressions += combinedReport.summary.regressionsIntroduced;
    if (combinedReport.summary.isIdempotent) idempotentCases += 1;
  }

  const perRule: PerRuleStats[] = Array.from(ruleAccumulator.entries()).map(([ruleId, st]) => ({
    ruleId,
    injected: st.injected,
    detected: st.detected,
    recallPct: pct(st.detected, st.injected),
    fixesApplied: st.fixesApplied,
    fixesVerified: st.fixesVerified,
    verifiedPct: pct(st.fixesVerified, st.fixesApplied),
  }));

  const totalInjected = perRule.reduce((s, r) => s + r.injected, 0);
  const totalDetected = perRule.reduce((s, r) => s + r.detected, 0);
  const totalFixesApplied = perRule.reduce((s, r) => s + r.fixesApplied, 0);
  const totalFixesVerified = perRule.reduce((s, r) => s + r.fixesVerified, 0);
  const avgMsPerPage = Number(
    (timingsMs.reduce((s, v) => s + v, 0) / Math.max(1, timingsMs.length)).toFixed(2),
  );

  // 3. Real public pages agreement with axe-core (HTML never committed)
  const urlsFile = path.resolve(process.cwd(), 'bench/real-urls.json');
  const targetUrls = JSON.parse(await fs.readFile(urlsFile, 'utf8')) as Array<{
    label: string;
    url: string;
  }>;

  const realPages: RealPageBenchmarkEntry[] = [];
  let totalRuleChecks = 0;
  let presenceAgreementCount = 0;
  let exactCountAgreementCount = 0;

  for (const target of targetUrls) {
    try {
      const fetched = await fetchHtmlSafely(target.url, {
        timeoutMs: 8000,
        maxBytes: 350_000,
        maxRedirects: 3,
      });

      const t0 = performance.now();
      const report = runEngine(fetched.html, { rules: DEFAULT_RULES });
      const accessfixMs = Number((performance.now() - t0).toFixed(2));

      const axeCounts = await runAxeOnHtml(fetched.html);

      const comparisons: RealPageRuleComparison[] = AXE_RULE_MAPPING.map((mapping) => {
        const afCount = report.violations.filter(
          (v) => v.ruleId === mapping.accessfixRule && v.status === 'violation',
        ).length;
        const axCount = mapping.axeRules.reduce((sum, r) => sum + (axeCounts.get(r) ?? 0), 0);
        const presenceAgrees = (afCount > 0) === (axCount > 0);
        const exactCountAgrees = afCount === axCount;

        totalRuleChecks += 1;
        if (presenceAgrees) presenceAgreementCount += 1;
        if (exactCountAgrees) exactCountAgreementCount += 1;

        return {
          accessfixRule: mapping.accessfixRule,
          axeRules: mapping.axeRules,
          accessfixCount: afCount,
          axeCount: axCount,
          presenceAgrees,
          exactCountAgrees,
        };
      });

      realPages.push({
        label: target.label,
        url: target.url,
        status: 'ok',
        bytes: fetched.bytes,
        accessfixMs,
        comparisons,
      });
    } catch (err) {
      realPages.push({
        label: target.label,
        url: target.url,
        status: 'fetch_failed',
        error: err instanceof Error ? err.message : 'Fetch error',
        comparisons: [],
      });
    }
  }

  const pagesMeasured = realPages.filter((p) => p.status === 'ok').length;

  const results: BenchmarkResults = {
    generatedAt: new Date().toISOString(),
    nodeVersion: process.version,
    mutationCorpus: {
      cleanPagesCount: cleanPages.length,
      cleanPagesViolations,
      mutatedCasesCount,
      totalInjected,
      totalDetected,
      overallRecallPct: pct(totalDetected, totalInjected),
      totalFixesApplied,
      totalFixesVerified,
      overallVerifiedPct: pct(totalFixesVerified, totalFixesApplied),
      totalRegressions,
      idempotentCases,
      idempotencyPct: pct(idempotentCases, mutatedCasesCount),
      avgMsPerPage,
      medianMsPerPage: median(timingsMs),
      perRule,
    },
    axeAgreement: {
      pagesAttempted: targetUrls.length,
      pagesMeasured,
      totalRuleChecks,
      presenceAgreementCount,
      presenceAgreementPct: pct(presenceAgreementCount, totalRuleChecks),
      exactCountAgreementCount,
      exactCountAgreementPct: pct(exactCountAgreementCount, totalRuleChecks),
      note: 'Measures agreement with axe-core in jsdom on mapped static HTML rules — NOT ground-truth accuracy. Color contrast is measured in the mutation corpus because jsdom does not compute CSS rendering for axe-core color-contrast.',
      pages: realPages,
    },
    limitations: [
      'Analyzes static HTML plus inline style attributes and <style> blocks only; external linked CSS stylesheets and JavaScript-rendered DOM updates are not executed.',
      'Simple CSS selectors (tag, .class, #id, compound) and ancestor inheritance are resolved; gradients, background images, and CSS custom properties (var()) are reported honestly as "could not determine".',
      'Automated checks cover only machine-detectable barriers and never certify full WCAG compliance; human screen-reader and keyboard testing remain essential.',
      'Real-page HTML is fetched transiently during bench execution and is never committed to this repository.',
    ],
  };

  const outPath = path.resolve(process.cwd(), 'bench/results.json');
  await fs.writeFile(outPath, `${JSON.stringify(results, null, 2)}\n`, 'utf8');

  process.stdout.write(
    `Benchmark written to ${outPath}\n` +
      `Mutation corpus: ${totalDetected}/${totalInjected} detected (${results.mutationCorpus.overallRecallPct}%), ` +
      `${totalFixesVerified}/${totalFixesApplied} verified (${results.mutationCorpus.overallVerifiedPct}%), ` +
      `${totalRegressions} regressions, ${results.mutationCorpus.idempotencyPct}% idempotent, ` +
      `${avgMsPerPage} ms avg/page.\n` +
      `Real pages agreement with axe-core: ${pagesMeasured}/${targetUrls.length} pages fetched, ` +
      `${presenceAgreementCount}/${totalRuleChecks} presence agreement (${results.axeAgreement.presenceAgreementPct}%), ` +
      `${exactCountAgreementCount}/${totalRuleChecks} exact count agreement (${results.axeAgreement.exactCountAgreementPct}%).\n`,
  );
}

void main();
