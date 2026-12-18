/**
 * Pure end-to-end AccessFix engine pipeline.
 *
 * Orchestrates all six deterministic stages with zero I/O:
 *   parse -> accessibility tree -> rules -> fix planner -> patch applier -> verifier
 */

import { buildA11yTree } from './a11y-tree';
import { buildCssIndex } from './css/resolver';
import { parseHtmlDocument } from './parse';
import { applyPatches } from './patch';
import type { Rule, RuleContext } from './rules/rule';
import { sanitizeHtmlForPreview } from './sanitize';
import { buildScreenReaderPreview } from './screen-reader';
import type { AltTextHint, PlannedFix, Report, Violation } from './types';
import { verifyPatch } from './verify';

export const HONEST_DISCLAIMER =
  'AccessFix finds and fixes common, machine-detectable accessibility barriers in static HTML and inline/<style> CSS. Automated checks cover only part of accessibility and never replace manual keyboard and screen reader testing.';

export interface EngineOptions {
  rules: Rule[];
  altTextHints?: AltTextHint[];
  applySuggested?: boolean;
  now?: () => number;
}

export function runEngine(rawHtml: string, options: EngineOptions): Report {
  const now = options.now ?? (() => Date.now());
  const startedAt = now();
  const applySuggested = options.applySuggested ?? true;

  // Stage 1: Parse HTML with exact parse5 source offsets
  const beforeDoc = parseHtmlDocument(rawHtml);

  // Stage 2: Build CSS index + semantic Accessibility Tree (using W3C AccName subset)
  const beforeCssIndex = buildCssIndex(beforeDoc);
  const beforeTree = buildA11yTree(beforeDoc);

  // Stage 3 & 4: Execute rules and collect planned fixes
  const altHintMap = new Map<string, AltTextHint>();
  for (const hint of options.altTextHints ?? []) {
    altHintMap.set(hint.nodePath, hint);
  }

  const ruleCtx: RuleContext = {
    doc: beforeDoc,
    a11yTree: beforeTree,
    cssIndex: beforeCssIndex,
    altTextHints: altHintMap,
  };

  const violations: Violation[] = [];
  const plannedFixes: PlannedFix[] = [];

  for (const rule of options.rules) {
    const result = rule.run(ruleCtx);
    violations.push(...result.violations);
    plannedFixes.push(...result.fixes);
  }

  // Stage 5: Apply minimal source patches (optionally excluding SUGGESTED fixes)
  const fixesSelected = applySuggested
    ? plannedFixes
    : plannedFixes.filter((fix) => fix.confidence === 'SAFE');

  const patchResult = applyPatches(rawHtml, fixesSelected);

  // Stage 6: Re-parse patched HTML, verify every fix, and confirm idempotency
  const verification = verifyPatch({
    beforeViolations: violations,
    plannedFixes,
    appliedFixIds: patchResult.appliedFixIds,
    skippedFixIds: patchResult.skippedFixIds,
    patchedHtml: patchResult.patch.patchedHtml,
    rules: options.rules,
    altTextHints: altHintMap,
    applySuggested,
  });

  // Build Before/After "What a screen reader hears" previews
  const srBefore = buildScreenReaderPreview(beforeDoc, beforeTree, violations);
  const srAfter = buildScreenReaderPreview(
    verification.afterDoc,
    verification.afterTree,
    verification.remainingViolations,
    verification.verifiedFixes,
  );

  // Sanitize preview copies for <iframe sandbox="">
  const sanitizedBefore = sanitizeHtmlForPreview(rawHtml);
  const sanitizedAfter = sanitizeHtmlForPreview(patchResult.patch.patchedHtml);

  const activeViolations = violations.filter((v) => v.status === 'violation');
  const unresolvableViolations = violations.filter((v) => v.status === 'unresolvable');
  const verifiedCount = verification.verifiedFixes.filter(
    (f) => f.verificationStatus === 'VERIFIED',
  ).length;
  const unverifiedCount = verification.verifiedFixes.filter(
    (f) => f.verificationStatus !== 'VERIFIED',
  ).length;
  const safeCount = verification.verifiedFixes.filter((f) => f.confidence === 'SAFE').length;
  const suggestedCount = verification.verifiedFixes.filter(
    (f) => f.confidence === 'SUGGESTED',
  ).length;

  return {
    summary: {
      violationsFound: activeViolations.length,
      unresolvableCount: unresolvableViolations.length,
      fixesApplied: patchResult.appliedFixIds.size,
      fixesVerified: verifiedCount,
      fixesUnverified: unverifiedCount,
      safeFixesCount: safeCount,
      suggestedFixesCount: suggestedCount,
      regressionsIntroduced: verification.regressions.length,
      isIdempotent: verification.isIdempotent,
      durationMs: Math.max(0, now() - startedAt),
    },
    violations,
    fixes: verification.verifiedFixes,
    patch: patchResult.patch,
    screenReader: {
      before: srBefore,
      after: srAfter,
    },
    sanitizedPreview: {
      beforeHtml: sanitizedBefore,
      afterHtml: sanitizedAfter,
    },
    remainingViolations: verification.remainingViolations,
    regressions: verification.regressions,
    disclaimer: HONEST_DISCLAIMER,
  };
}
