/**
 * MUST Rule #6: positive-tabindex
 *
 * Flags elements with tabindex > 0, which hijack natural keyboard Tab order and
 * confuse keyboard-only and screen reader users. Safely removes tabindex on
 * natively focusable controls or sets tabindex="0" on custom focusable elements.
 */

import { isAriaHidden } from '../accname';
import { getElementSnippet, type ParsedElement } from '../parse';
import type { PlannedFix, Violation } from '../types';
import type { Rule, RuleContext, RuleResult } from './rule';

function isNativelyFocusable(el: ParsedElement): boolean {
  if (el.tagName === 'button' || el.tagName === 'select' || el.tagName === 'textarea') {
    return true;
  }
  if (el.tagName === 'a') {
    return el.attrs.has('href');
  }
  if (el.tagName === 'input') {
    return (el.attrs.get('type') ?? 'text').toLowerCase() !== 'hidden';
  }
  return false;
}

export const positiveTabindexRule: Rule = {
  id: 'positive-tabindex',
  name: 'Avoid positive tabindex values above 0',

  run(ctx: RuleContext): RuleResult {
    const violations: Violation[] = [];
    const fixes: PlannedFix[] = [];

    for (const el of ctx.doc.elements) {
      if (!el.hasRealTag || isAriaHidden(el)) {
        continue;
      }

      const raw = el.attrs.get('tabindex');
      if (raw === undefined) {
        continue;
      }

      const value = Number.parseInt(raw.trim(), 10);
      if (Number.isNaN(value) || value <= 0) {
        continue;
      }

      const violationId = `positive-tabindex:${el.nodePath}`;
      violations.push({
        id: violationId,
        ruleId: 'positive-tabindex',
        severity: 'serious',
        nodePath: el.nodePath,
        tagName: el.tagName,
        snippet: getElementSnippet(el, ctx.doc.rawHtml),
        location: el.location,
        title: `Positive tabindex="${value}" breaks keyboard tab order`,
        explanation:
          'Setting tabindex above 0 forces keyboard users to jump out of visual reading order. Use natural DOM order (or tabindex="0") instead.',
        status: 'violation',
        metadata: {
          currentTabIndex: value,
        },
      });

      const attrSpan = el.attrLocations['tabindex'];
      if (!attrSpan) {
        continue;
      }

      if (isNativelyFocusable(el)) {
        // Trim one leading space when removing the attribute so `<button tabindex="4">` becomes `<button>`
        const hasLeadingSpace =
          attrSpan.startOffset > 0 && ctx.doc.rawHtml[attrSpan.startOffset - 1] === ' ';
        fixes.push({
          id: `fix:${violationId}`,
          violationId,
          ruleId: 'positive-tabindex',
          confidence: 'SAFE',
          description: `Remove tabindex="${value}" from natively focusable <${el.tagName}>`,
          rationale: `<${el.tagName}> is already keyboard focusable in natural reading order; removing tabindex="${value}" restores predictable Tab navigation.`,
          edits: [
            {
              startOffset: hasLeadingSpace ? attrSpan.startOffset - 1 : attrSpan.startOffset,
              endOffset: attrSpan.endOffset,
              replacement: '',
              kind: 'remove-attr',
              targetNodePath: el.nodePath,
              attrName: 'tabindex',
            },
          ],
          metadata: { provider: 'mechanical' },
        });
      } else {
        fixes.push({
          id: `fix:${violationId}`,
          violationId,
          ruleId: 'positive-tabindex',
          confidence: 'SAFE',
          description: `Replace tabindex="${value}" with tabindex="0" on <${el.tagName}>`,
          rationale:
            'Keeps this custom element keyboard reachable while following natural document Tab order.',
          edits: [
            {
              startOffset: attrSpan.startOffset,
              endOffset: attrSpan.endOffset,
              replacement: 'tabindex="0"',
              kind: 'replace-attr',
              targetNodePath: el.nodePath,
              attrName: 'tabindex',
            },
          ],
          metadata: { provider: 'mechanical' },
        });
      }
    }

    return { violations, fixes };
  },
};
