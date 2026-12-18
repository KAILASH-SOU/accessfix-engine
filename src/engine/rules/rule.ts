/**
 * Rule interface and shared execution context (Open/Closed Principle).
 *
 * Every accessibility check implements Rule in its own small module under
 * src/engine/rules/ so adding or toggling rules never requires editing core logic.
 */

import type { A11yTree } from '../a11y-tree';
import type { CssIndex } from '../css/resolver';
import type { ParsedDocument } from '../parse';
import type { AltTextHint, PlannedFix, RuleId, Violation } from '../types';

export interface RuleContext {
  doc: ParsedDocument;
  a11yTree: A11yTree;
  cssIndex: CssIndex;
  altTextHints: Map<string, AltTextHint>;
}

export interface RuleResult {
  violations: Violation[];
  fixes: PlannedFix[];
}

export interface Rule {
  readonly id: RuleId;
  readonly name: string;
  run(ctx: RuleContext): RuleResult;
}
