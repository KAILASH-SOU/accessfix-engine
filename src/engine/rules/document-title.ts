/**
 * MUST Rule #5b: document-title
 *
 * Flags full HTML documents that have no non-empty <title> inside <head>.
 * Derives a draft title from the page's first <h1> (or a placeholder) and
 * marks it SUGGESTED for human confirmation.
 */

import { getElementSnippet, getPlainTextContent } from '../parse';
import type { PlannedFix, Violation } from '../types';
import type { Rule, RuleContext, RuleResult } from './rule';

function escapeHtmlText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export const documentTitleRule: Rule = {
  id: 'document-title',
  name: 'HTML document must have a descriptive <title>',

  run(ctx: RuleContext): RuleResult {
    const violations: Violation[] = [];
    const fixes: PlannedFix[] = [];

    if (!ctx.doc.isFullDocument) {
      return { violations, fixes };
    }

    const headEl = ctx.doc.byPath.get('html>head');
    const titleEl = ctx.doc.elements.find((e) => e.tagName === 'title' && e.hasRealTag);
    const existingTitle = titleEl ? getPlainTextContent(titleEl) : '';

    if (existingTitle.length > 0) {
      return { violations, fixes };
    }

    const targetEl = titleEl ?? headEl ?? ctx.doc.byPath.get('html');
    if (!targetEl || !targetEl.hasRealTag) {
      return { violations, fixes };
    }

    const firstHeading = ctx.doc.elements.find(
      (e) => (e.tagName === 'h1' || e.tagName === 'h2') && e.hasRealTag,
    );
    const draftTitle = (firstHeading ? getPlainTextContent(firstHeading) : '') || 'Untitled Page';
    const safeTitle = escapeHtmlText(draftTitle.slice(0, 80));

    const violationId = `document-title:${targetEl.nodePath}`;
    violations.push({
      id: violationId,
      ruleId: 'document-title',
      severity: 'serious',
      nodePath: targetEl.nodePath,
      tagName: targetEl.tagName,
      snippet: getElementSnippet(targetEl, ctx.doc.rawHtml),
      location: targetEl.location,
      title: 'Page is missing a <title> in <head>',
      explanation:
        'A screen reader announces the page <title> first when someone opens a tab. Without one, visitors only hear the raw URL or filename.',
      status: 'violation',
    });

    if (titleEl && titleEl.startTagSpan && titleEl.endTagSpan) {
      fixes.push({
        id: `fix:${violationId}`,
        violationId,
        ruleId: 'document-title',
        confidence: 'SUGGESTED',
        description: `Fill <title> with "${draftTitle}"`,
        rationale: `Drafted page title from the page heading (review before publishing).`,
        edits: [
          {
            startOffset: titleEl.startTagSpan.endOffset,
            endOffset: titleEl.endTagSpan.startOffset,
            replacement: safeTitle,
            kind: 'insert-node',
            targetNodePath: titleEl.nodePath,
          },
        ],
        metadata: { suggestedText: draftTitle, provider: 'heuristic' },
      });
    } else if (headEl?.startTagSpan) {
      fixes.push({
        id: `fix:${violationId}`,
        violationId,
        ruleId: 'document-title',
        confidence: 'SUGGESTED',
        description: `Insert <title>${draftTitle}</title> into <head>`,
        rationale: `Drafted page title from the page heading and inserted it into <head> (review before publishing).`,
        edits: [
          {
            startOffset: headEl.startTagSpan.endOffset,
            endOffset: headEl.startTagSpan.endOffset,
            replacement: `\n    <title>${safeTitle}</title>`,
            kind: 'insert-node',
            targetNodePath: headEl.nodePath,
          },
        ],
        metadata: { suggestedText: draftTitle, provider: 'heuristic' },
      });
    }

    return { violations, fixes };
  },
};
