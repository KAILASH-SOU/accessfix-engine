/**
 * Read-only AuditService for inspecting an HTML page without applying patches.
 *
 * Depends on injected rules and clock (DIP) so callers can run targeted audits
 * or benchmark subsets cleanly.
 */

import { runEngine } from '@/engine/pipeline';
import { DEFAULT_RULES } from '@/engine/rules';
import type { Rule } from '@/engine/rules/rule';
import type { Violation } from '@/engine/types';
import { systemClock, type Clock } from '@/infra/rate-limiter';

export interface AuditResult {
  violations: Violation[];
  durationMs: number;
}

export class AuditService {
  private readonly rules: Rule[];
  private readonly clock: Clock;

  constructor(deps?: { rules?: Rule[]; clock?: Clock }) {
    this.rules = deps?.rules ?? DEFAULT_RULES;
    this.clock = deps?.clock ?? systemClock;
  }

  audit(html: string): AuditResult {
    const report = runEngine(html, {
      rules: this.rules,
      applySuggested: false,
      now: () => this.clock.now(),
    });

    return {
      violations: report.violations,
      durationMs: report.summary.durationMs,
    };
  }
}
