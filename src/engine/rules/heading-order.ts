/**
 * MUST Rule #4: heading-order
 *
 * Detects skipped heading levels (e.g., h1 -> h4) and pages missing an <h1>.
 * Fixes headings minimally by replacing only the 2-character tag name (e.g., h4 -> h2)
 * in the opening and closing tags, preserving every attribute, class, and inline style.
 */

import { isAriaHidden } from '../accname';
import { getElementSnippet, type ParsedElement } from '../parse';
import type { PlannedFix, TextEdit, Violation } from '../types';
import type { Rule, RuleContext, RuleResult } from './rule';

const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

function buildHeadingTagEdits(
  el: ParsedElement,
  newTag: string,
  rawHtml: string,
): TextEdit[] | null {
  if (!el.startTagSpan || !el.endTagSpan) {
    return null;
  }

  const openNameStart = el.startTagSpan.startOffset + 1; // right after '<'
  const openNameEnd = openNameStart + el.tagName.length;
  const closeNameStart = el.endTagSpan.startOffset + 2; // right after '</'
  const closeNameEnd = closeNameStart + el.tagName.length;

  if (
    rawHtml.slice(openNameStart, openNameEnd).toLowerCase() !== el.tagName ||
    rawHtml.slice(closeNameStart, closeNameEnd).toLowerCase() !== el.tagName
  ) {
    return null;
  }

  return [
    {
      startOffset: openNameStart,
      endOffset: openNameEnd,
      replacement: newTag,
      kind: 'replace-tag',
      targetNodePath: el.nodePath,
    },
    {
      startOffset: closeNameStart,
      endOffset: closeNameEnd,
      replacement: newTag,
      kind: 'replace-tag',
      targetNodePath: el.nodePath,
    },
  ];
}

export const headingOrderRule: Rule = {
  id: 'heading-order',
  name: 'Heading levels must follow a logical order without skipping',

  run(ctx: RuleContext): RuleResult {
    const violations: Violation[] = [];
    const fixes: PlannedFix[] = [];

    const headings = ctx.doc.elements.filter(
      (el) => el.hasRealTag && HEADING_TAGS.has(el.tagName) && !isAriaHidden(el),
    );

    if (headings.length === 0) {
      return { violations, fixes };
    }

    const hasH1 = headings.some((h) => h.tagName === 'h1');
    let previousEffectiveLevel = 0;

    for (let i = 0; i < headings.length; i++) {
      const el = headings[i]!;
      const level = Number.parseInt(el.tagName.slice(1), 10);

      // Case 1: Full page has headings but no <h1> — promote the first heading to <h1>
      if (i === 0 && !hasH1 && ctx.doc.isFullDocument && level > 1) {
        const violationId = `heading-order:${el.nodePath}`;
        violations.push({
          id: violationId,
          ruleId: 'heading-order',
          severity: 'serious',
          nodePath: el.nodePath,
          tagName: el.tagName,
          snippet: getElementSnippet(el, ctx.doc.rawHtml),
          location: el.location,
          title: `Page is missing a main <h1> heading (starts at <${el.tagName}>)`,
          explanation:
            'Screen reader users jump straight to the <h1> heading to understand what a page is about. Starting at a lower heading level breaks page navigation.',
          status: 'violation',
          metadata: {
            currentHeadingLevel: level,
            expectedHeadingLevel: 1,
          },
        });

        const edits = buildHeadingTagEdits(el, 'h1', ctx.doc.rawHtml);
        if (edits) {
          fixes.push({
            id: `fix:${violationId}`,
            violationId,
            ruleId: 'heading-order',
            confidence: 'SUGGESTED',
            description: `Change first heading from <${el.tagName}> to <h1>`,
            rationale:
              'Promoted the page’s first heading to <h1> so assistive technologies find a clear top-level title (review visual styling before publishing).',
            edits,
            metadata: { provider: 'mechanical' },
          });
        }

        previousEffectiveLevel = 1;
        continue;
      }

      // Case 2: Skipped heading level (e.g., h1 -> h4)
      if (previousEffectiveLevel > 0 && level > previousEffectiveLevel + 1) {
        const expectedLevel = previousEffectiveLevel + 1;
        const newTag = `h${expectedLevel}`;
        const violationId = `heading-order:${el.nodePath}`;

        violations.push({
          id: violationId,
          ruleId: 'heading-order',
          severity: 'moderate',
          nodePath: el.nodePath,
          tagName: el.tagName,
          snippet: getElementSnippet(el, ctx.doc.rawHtml),
          location: el.location,
          title: `Skipped heading level (<h${previousEffectiveLevel}> jumped to <${el.tagName}>)`,
          explanation: `Headings form a table of contents for blind visitors. Jumping from <h${previousEffectiveLevel}> straight to <${el.tagName}> makes it sound like sections are missing.`,
          status: 'violation',
          metadata: {
            currentHeadingLevel: level,
            expectedHeadingLevel: expectedLevel,
          },
        });

        const edits = buildHeadingTagEdits(el, newTag, ctx.doc.rawHtml);
        if (edits) {
          fixes.push({
            id: `fix:${violationId}`,
            violationId,
            ruleId: 'heading-order',
            confidence: 'SAFE',
            description: `Change <${el.tagName}> to <${newTag}> to remove the skipped level`,
            rationale: `Adjusted heading level from <${el.tagName}> to <${newTag}> while keeping all existing classes and attributes intact.`,
            edits,
            metadata: { provider: 'mechanical' },
          });
        }

        previousEffectiveLevel = expectedLevel;
        continue;
      }

      previousEffectiveLevel = level;
    }

    return { violations, fixes };
  },
};
