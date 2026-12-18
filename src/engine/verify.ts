/**
 * Post-patch verification loop and idempotency checker.
 *
 * Re-parses patchedHtml, rebuilds the accessibility tree, and re-runs all rules.
 * A fix counts as VERIFIED only when its targeted violation is gone AND zero new
 * violations (regressions) were introduced. Unverified fixes are reported honestly.
 */

import { buildA11yTree, type A11yTree } from './a11y-tree';
import { buildCssIndex } from './css/resolver';
import { parseHtmlDocument, type ParsedDocument } from './parse';
import { applyPatches } from './patch';
import type { Rule, RuleContext } from './rules/rule';
import type { AltTextHint, Fix, PlannedFix, Violation } from './types';

export interface VerificationResult {
  verifiedFixes: Fix[];
  afterDoc: ParsedDocument;
  afterTree: A11yTree;
  remainingViolations: Violation[];
  regressions: Violation[];
  isIdempotent: boolean;
}

function normalizePathForStructuralShift(nodePath: string, landmarkMainApplied: boolean): string {
  if (!landmarkMainApplied) {
    return nodePath;
  }
  return nodePath.replace('>main>', '>');
}

function runRulesOnly(
  doc: ParsedDocument,
  tree: A11yTree,
  rules: Rule[],
  altTextHints: Map<string, AltTextHint>,
): { violations: Violation[]; plannedFixes: PlannedFix[] } {
  const ctx: RuleContext = {
    doc,
    a11yTree: tree,
    cssIndex: buildCssIndex(doc),
    altTextHints,
  };
  const violations: Violation[] = [];
  const plannedFixes: PlannedFix[] = [];

  for (const rule of rules) {
    const res = rule.run(ctx);
    violations.push(...res.violations);
    plannedFixes.push(...res.fixes);
  }

  return { violations, plannedFixes };
}

export function verifyPatch(params: {
  beforeViolations: Violation[];
  plannedFixes: PlannedFix[];
  appliedFixIds: Set<string>;
  skippedFixIds: Set<string>;
  patchedHtml: string;
  rules: Rule[];
  altTextHints: Map<string, AltTextHint>;
  applySuggested: boolean;
}): VerificationResult {
  const {
    beforeViolations,
    plannedFixes,
    appliedFixIds,
    skippedFixIds,
    patchedHtml,
    rules,
    altTextHints,
    applySuggested,
  } = params;

  const afterDoc = parseHtmlDocument(patchedHtml);
  const afterTree = buildA11yTree(afterDoc);
  const afterRun = runRulesOnly(afterDoc, afterTree, rules, altTextHints);

  const landmarkMainApplied = plannedFixes.some(
    (f) => f.ruleId === 'landmark-main' && appliedFixIds.has(f.id),
  );

  const beforeActive = beforeViolations.filter((v) => v.status === 'violation');
  const afterActive = afterRun.violations.filter((v) => v.status === 'violation');

  const beforeIdSet = new Set(beforeActive.map((v) => v.id));
  const afterIdSet = new Set(afterActive.map((v) => v.id));

  // Count before/after per rule to verify structural edits (heading-order, landmark-main)
  const beforeCountByRule = new Map<string, number>();
  for (const v of beforeActive) {
    beforeCountByRule.set(v.ruleId, (beforeCountByRule.get(v.ruleId) ?? 0) + 1);
  }
  const afterCountByRule = new Map<string, number>();
  for (const v of afterActive) {
    afterCountByRule.set(v.ruleId, (afterCountByRule.get(v.ruleId) ?? 0) + 1);
  }

  // Detect any brand-new violation introduced by our patch
  const regressions: Violation[] = [];
  for (const afterV of afterActive) {
    if (beforeIdSet.has(afterV.id)) {
      continue;
    }
    if (landmarkMainApplied) {
      const normalizedId = `${afterV.ruleId}:${normalizePathForStructuralShift(afterV.nodePath, true)}`;
      if (beforeIdSet.has(normalizedId)) {
        continue;
      }
    }
    regressions.push(afterV);
  }

  const hasRegressions = regressions.length > 0;

  const verifiedFixes: Fix[] = plannedFixes.map((fix) => {
    if (skippedFixIds.has(fix.id)) {
      return {
        ...fix,
        verificationStatus: 'SKIPPED_CONFLICT',
        verificationNote: 'Skipped because its edit conflicted with a higher-priority fix.',
      };
    }

    if (!appliedFixIds.has(fix.id)) {
      return {
        ...fix,
        verificationStatus: 'UNVERIFIED',
        verificationNote: 'Fix was not applied (suggested fixes disabled or no source offsets).',
      };
    }

    if (hasRegressions) {
      return {
        ...fix,
        verificationStatus: 'UNVERIFIED',
        verificationNote: `Patch introduced ${regressions.length} new violation(s); manual review required.`,
      };
    }

    const stillPresent = afterIdSet.has(fix.violationId);
    if (stillPresent) {
      return {
        ...fix,
        verificationStatus: 'UNVERIFIED',
        verificationNote: 'Violation remained present after re-parsing the patched HTML.',
      };
    }

    if (fix.ruleId === 'heading-order' || fix.ruleId === 'landmark-main') {
      const beforeCount = beforeCountByRule.get(fix.ruleId) ?? 0;
      const afterCount = afterCountByRule.get(fix.ruleId) ?? 0;
      if (afterCount >= beforeCount) {
        return {
          ...fix,
          verificationStatus: 'UNVERIFIED',
          verificationNote: `Structural ${fix.ruleId} violation count did not decrease after patching.`,
        };
      }
    }

    return {
      ...fix,
      verificationStatus: 'VERIFIED',
      verificationNote: 'Re-parsed patched HTML: violation eliminated with 0 regressions.',
    };
  });

  // Idempotency check: running the patcher again on patchedHtml must produce zero further edits
  const secondFixesToApply = applySuggested
    ? afterRun.plannedFixes
    : afterRun.plannedFixes.filter((f) => f.confidence === 'SAFE');
  const secondPatch = applyPatches(patchedHtml, secondFixesToApply);
  const isIdempotent =
    secondPatch.patch.appliedEdits.length === 0 && secondPatch.patch.patchedHtml === patchedHtml;

  return {
    verifiedFixes,
    afterDoc,
    afterTree,
    remainingViolations: afterRun.violations,
    regressions,
    isIdempotent,
  };
}
