/**
 * SHOULD Rule: landmark-main
 *
 * Flags full HTML documents that have no <main> (or role="main") landmark,
 * preventing keyboard and screen reader users from skipping straight past
 * repeated navigation to the page's primary content.
 */

import { getElementSnippet } from '../parse';
import type { PlannedFix, Violation } from '../types';
import type { Rule, RuleContext, RuleResult } from './rule';

const CHROME_BEFORE_MAIN = new Set(['header', 'nav', 'script', 'style']);
const CHROME_AFTER_MAIN = new Set(['footer', 'script', 'style']);

export const landmarkMainRule: Rule = {
  id: 'landmark-main',
  name: 'Document should have a <main> landmark',

  run(ctx: RuleContext): RuleResult {
    const violations: Violation[] = [];
    const fixes: PlannedFix[] = [];

    if (!ctx.doc.isFullDocument) {
      return { violations, fixes };
    }

    const hasMain = ctx.doc.elements.some(
      (el) =>
        el.hasRealTag &&
        (el.tagName === 'main' || el.attrs.get('role')?.trim().toLowerCase() === 'main'),
    );
    if (hasMain) {
      return { violations, fixes };
    }

    const bodyEl = ctx.doc.byPath.get('html>body');
    if (!bodyEl || !bodyEl.hasRealTag || !bodyEl.startTagSpan || !bodyEl.endTagSpan) {
      return { violations, fixes };
    }

    const realChildren = bodyEl.children.filter((c) => c.hasRealTag && c.location);
    if (realChildren.length === 0) {
      return { violations, fixes };
    }

    const violationId = `landmark-main:${bodyEl.nodePath}`;
    violations.push({
      id: violationId,
      ruleId: 'landmark-main',
      severity: 'moderate',
      nodePath: bodyEl.nodePath,
      tagName: 'body',
      snippet: getElementSnippet(bodyEl, ctx.doc.rawHtml),
      location: bodyEl.location,
      title: 'Page is missing a <main> landmark',
      explanation:
        'Screen reader users press a shortcut key to jump straight to <main> content and skip headers or navigation. Without <main>, they have to tab through every top link first.',
      status: 'violation',
    });

    // Determine minimal start/end offsets around the primary body children (skipping leading header/nav and trailing footer)
    let firstMainIdx = 0;
    while (
      firstMainIdx < realChildren.length &&
      CHROME_BEFORE_MAIN.has(realChildren[firstMainIdx]!.tagName)
    ) {
      firstMainIdx += 1;
    }

    let lastMainIdx = realChildren.length - 1;
    while (
      lastMainIdx >= firstMainIdx &&
      CHROME_AFTER_MAIN.has(realChildren[lastMainIdx]!.tagName)
    ) {
      lastMainIdx -= 1;
    }

    const startOffset =
      firstMainIdx <= lastMainIdx && realChildren[firstMainIdx]?.location
        ? realChildren[firstMainIdx]!.location!.startOffset
        : bodyEl.startTagSpan.endOffset;
    const endOffset =
      firstMainIdx <= lastMainIdx && realChildren[lastMainIdx]?.location
        ? realChildren[lastMainIdx]!.location!.endOffset
        : bodyEl.endTagSpan.startOffset;

    if (endOffset > startOffset) {
      fixes.push({
        id: `fix:${violationId}`,
        violationId,
        ruleId: 'landmark-main',
        confidence: 'SUGGESTED',
        description: 'Wrap primary page content in a <main> landmark',
        rationale:
          'Added <main>...</main> around the primary body sections so assistive technologies can jump directly to main content (review layout before publishing).',
        edits: [
          {
            startOffset,
            endOffset: startOffset,
            replacement: '<main>\n    ',
            kind: 'insert-node',
            targetNodePath: bodyEl.nodePath,
          },
          {
            startOffset: endOffset,
            endOffset,
            replacement: '\n    </main>',
            kind: 'insert-node',
            targetNodePath: bodyEl.nodePath,
          },
        ],
        metadata: { provider: 'mechanical' },
      });
    }

    return { violations, fixes };
  },
};
