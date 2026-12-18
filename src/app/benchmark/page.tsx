/**
 * /benchmark — Server-rendered transparency page displaying real measured
 * results from bench/results.json (ground-truth mutation corpus + independent
 * axe-core agreement on public pages).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { BenchmarkResults } from '../../../bench/run-bench';

export const metadata: Metadata = {
  title: 'Benchmark — AccessFix Measured Evaluation',
  description:
    'Reproducible ground-truth mutation corpus metrics and independent agreement with axe-core on public HTML pages.',
};

async function loadResults(): Promise<BenchmarkResults | null> {
  try {
    const filePath = path.resolve(process.cwd(), 'bench/results.json');
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw) as BenchmarkResults;
  } catch {
    return null;
  }
}

export default async function BenchmarkPage() {
  const results = await loadResults();

  if (!results) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-extrabold text-slate-900">Benchmark Results</h1>
        <p className="text-sm text-slate-700">
          No benchmark results file found yet. Run <code className="font-mono">npm run bench</code>{' '}
          locally to generate <code className="font-mono">bench/results.json</code>.
        </p>
      </section>
    );
  }

  const { mutationCorpus: mc, axeAgreement: ax } = results;

  return (
    <div className="space-y-8">
      <section aria-labelledby="bench-title" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 id="bench-title" className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Measured Benchmark &amp; Verification Report
          </h1>
          <Link
            href="/"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            Back to Patcher
          </Link>
        </div>
        <p className="max-w-3xl text-base text-slate-700">
          Every number below is measured directly by{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">npm run bench</code>{' '}
          and committed in <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">bench/results.json</code>.
          Generated on <strong>{new Date(results.generatedAt).toUTCString()}</strong> ({results.nodeVersion}).
        </p>
      </section>

      {/* Part 1: Mutation Corpus */}
      <section
        aria-labelledby="mutation-heading"
        className="space-y-4 rounded-2xl border border-slate-300 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="space-y-1">
          <h2 id="mutation-heading" className="text-xl font-bold text-slate-900">
            1. Ground-Truth Mutation Corpus
          </h2>
          <p className="text-sm text-slate-700">
            We author {mc.cleanPagesCount} clean, accessible HTML pages (verified at{' '}
            <strong>{mc.cleanPagesViolations} violations</strong>), programmatically inject known
            defects across single-rule and combined-rule cases ({mc.mutatedCasesCount} mutated runs),
            and verify every patch.
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <dt className="text-xs font-semibold text-slate-600">Detection recall</dt>
            <dd className="mt-1 text-xl font-extrabold text-slate-900">{mc.overallRecallPct}%</dd>
            <dd className="text-xs text-slate-600">
              {mc.totalDetected}/{mc.totalInjected} injected
            </dd>
          </div>
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3">
            <dt className="text-xs font-semibold text-emerald-900">Fixes VERIFIED</dt>
            <dd className="mt-1 text-xl font-extrabold text-emerald-950">{mc.overallVerifiedPct}%</dd>
            <dd className="text-xs text-emerald-800">
              {mc.totalFixesVerified}/{mc.totalFixesApplied} applied
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <dt className="text-xs font-semibold text-slate-600">Regressions</dt>
            <dd className="mt-1 text-xl font-extrabold text-emerald-800">{mc.totalRegressions}</dd>
            <dd className="text-xs text-slate-600">Target: 0</dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <dt className="text-xs font-semibold text-slate-600">Idempotency</dt>
            <dd className="mt-1 text-xl font-extrabold text-slate-900">{mc.idempotencyPct}%</dd>
            <dd className="text-xs text-slate-600">
              {mc.idempotentCases}/{mc.mutatedCasesCount} runs
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <dt className="text-xs font-semibold text-slate-600">Avg time / page</dt>
            <dd className="mt-1 text-xl font-extrabold text-slate-900">{mc.avgMsPerPage} ms</dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <dt className="text-xs font-semibold text-slate-600">Median / page</dt>
            <dd className="mt-1 text-xl font-extrabold text-slate-900">{mc.medianMsPerPage} ms</dd>
          </div>
        </dl>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">Per-rule mutation corpus recall and verification results</caption>
            <thead>
              <tr className="border-b border-slate-300 bg-slate-50 text-xs uppercase text-slate-700">
                <th scope="col" className="px-3 py-2.5 font-bold">Rule</th>
                <th scope="col" className="px-3 py-2.5 font-bold">Injected</th>
                <th scope="col" className="px-3 py-2.5 font-bold">Detected</th>
                <th scope="col" className="px-3 py-2.5 font-bold">Recall</th>
                <th scope="col" className="px-3 py-2.5 font-bold">Fixes Verified</th>
                <th scope="col" className="px-3 py-2.5 font-bold">Verified Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {mc.perRule.map((row) => (
                <tr key={row.ruleId}>
                  <td className="px-3 py-2 font-mono text-xs font-semibold text-slate-900">
                    {row.ruleId}
                  </td>
                  <td className="px-3 py-2 text-slate-700">{row.injected}</td>
                  <td className="px-3 py-2 text-slate-700">{row.detected}</td>
                  <td className="px-3 py-2 font-semibold text-slate-900">{row.recallPct}%</td>
                  <td className="px-3 py-2 text-slate-700">
                    {row.fixesVerified}/{row.fixesApplied}
                  </td>
                  <td className="px-3 py-2 font-semibold text-emerald-800">{row.verifiedPct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Part 2: Agreement with axe-core */}
      <section
        aria-labelledby="axe-heading"
        className="space-y-4 rounded-2xl border border-slate-300 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="space-y-1">
          <h2 id="axe-heading" className="text-xl font-bold text-slate-900">
            2. Real Public Pages — Agreement with axe-core
          </h2>
          <p className="text-sm text-slate-700">{ax.note}</p>
        </div>

        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <dt className="text-xs font-semibold text-slate-600">Public pages measured</dt>
            <dd className="mt-1 text-xl font-extrabold text-slate-900">
              {ax.pagesMeasured} / {ax.pagesAttempted}
            </dd>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
            <dt className="text-xs font-semibold text-blue-900">
              Rule-presence agreement with axe-core
            </dt>
            <dd className="mt-1 text-xl font-extrabold text-blue-950">
              {ax.presenceAgreementPct}% ({ax.presenceAgreementCount}/{ax.totalRuleChecks})
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <dt className="text-xs font-semibold text-slate-600">
              Exact violation-count agreement with axe-core
            </dt>
            <dd className="mt-1 text-xl font-extrabold text-slate-900">
              {ax.exactCountAgreementPct}% ({ax.exactCountAgreementCount}/{ax.totalRuleChecks})
            </dd>
          </div>
        </dl>

        <div className="space-y-4">
          {ax.pages.map((page) => (
            <div key={page.url} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{page.label}</h3>
                  <p className="font-mono text-xs text-slate-600">{page.url}</p>
                </div>
                {page.status === 'ok' ? (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                    {((page.bytes ?? 0) / 1024).toFixed(1)} KB · {page.accessfixMs} ms
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                    Fetch failed: {page.error}
                  </span>
                )}
              </div>

              {page.status === 'ok' && page.comparisons.length > 0 && (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-600">
                        <th scope="col" className="py-1.5 pr-3 font-semibold">AccessFix Rule</th>
                        <th scope="col" className="py-1.5 pr-3 font-semibold">Mapped axe-core Rule(s)</th>
                        <th scope="col" className="py-1.5 pr-3 font-semibold">AccessFix Count</th>
                        <th scope="col" className="py-1.5 pr-3 font-semibold">axe-core Count</th>
                        <th scope="col" className="py-1.5 font-semibold">Agreement</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {page.comparisons.map((cmp) => (
                        <tr key={cmp.accessfixRule}>
                          <td className="py-1.5 pr-3 font-mono font-semibold text-slate-900">
                            {cmp.accessfixRule}
                          </td>
                          <td className="py-1.5 pr-3 font-mono text-slate-700">
                            {cmp.axeRules.join(', ')}
                          </td>
                          <td className="py-1.5 pr-3 font-semibold text-slate-900">
                            {cmp.accessfixCount}
                          </td>
                          <td className="py-1.5 pr-3 font-semibold text-slate-900">
                            {cmp.axeCount}
                          </td>
                          <td className="py-1.5 font-semibold">
                            {cmp.exactCountAgrees ? (
                              <span className="text-emerald-800">Exact match</span>
                            ) : cmp.presenceAgrees ? (
                              <span className="text-blue-800">Presence match</span>
                            ) : (
                              <span className="text-amber-900">Differs</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Honest limitations */}
      <section
        aria-labelledby="limits-heading"
        className="rounded-2xl border border-slate-300 bg-slate-100 p-5"
      >
        <h2 id="limits-heading" className="text-base font-bold text-slate-900">
          Explicit Scope &amp; Limitations
        </h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-800">
          {results.limitations.map((limit, idx) => (
            <li key={idx}>{limit}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
