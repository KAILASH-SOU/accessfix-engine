/**
 * MUST Rule #5a: html-lang
 *
 * Flags full HTML documents whose <html> element is missing a non-empty lang
 * attribute. Drafts lang="en" labeled SUGGESTED so the author confirms the
 * actual spoken language of their page.
 */

import { getAttrInsertOffset, getElementSnippet } from '../parse';
import type { PlannedFix, Violation } from '../types';
import type { Rule, RuleContext, RuleResult } from './rule';

export const htmlLangRule: Rule = {
  id: 'html-lang',
  name: 'HTML document must declare a language (lang)',

  run(ctx: RuleContext): RuleResult {
    const violations: Violation[] = [];
    const fixes: PlannedFix[] = [];

    if (!ctx.doc.isFullDocument) {
      return { violations, fixes };
    }

    const htmlEl = ctx.doc.byPath.get('html');
    if (!htmlEl || !htmlEl.hasRealTag) {
      return { violations, fixes };
    }

    const lang = htmlEl.attrs.get('lang')?.trim() ?? '';
    if (lang.length > 0) {
      return { violations, fixes };
    }

    const violationId = `html-lang:${htmlEl.nodePath}`;
    violations.push({
      id: violationId,
      ruleId: 'html-lang',
      severity: 'serious',
      nodePath: htmlEl.nodePath,
      tagName: 'html',
      snippet: getElementSnippet(htmlEl, ctx.doc.rawHtml),
      location: htmlEl.location,
      title: 'Page is missing a language attribute (<html lang="...">)',
      explanation:
        'Screen readers use the lang attribute to pick the right pronunciation voice. Without it, words can be mispronounced in the wrong accent or language.',
      status: 'violation',
    });

    const existingLangSpan = htmlEl.attrLocations['lang'];
    if (existingLangSpan) {
      fixes.push({
        id: `fix:${violationId}`,
        violationId,
        ruleId: 'html-lang',
        confidence: 'SUGGESTED',
        description: 'Set lang="en" on <html>',
        rationale:
          'Added default lang="en" so screen readers use the right voice (confirm or change the language code before publishing).',
        edits: [
          {
            startOffset: existingLangSpan.startOffset,
            endOffset: existingLangSpan.endOffset,
            replacement: 'lang="en"',
            kind: 'replace-attr',
            targetNodePath: htmlEl.nodePath,
            attrName: 'lang',
          },
        ],
        metadata: { suggestedText: 'en', provider: 'heuristic' },
      });
    } else {
      const insertOffset = getAttrInsertOffset(htmlEl, ctx.doc.rawHtml);
      if (insertOffset !== null) {
        fixes.push({
          id: `fix:${violationId}`,
          violationId,
          ruleId: 'html-lang',
          confidence: 'SUGGESTED',
          description: 'Add lang="en" to <html>',
          rationale:
            'Added default lang="en" so screen readers use the right voice (confirm or change the language code before publishing).',
          edits: [
            {
              startOffset: insertOffset,
              endOffset: insertOffset,
              replacement: ' lang="en"',
              kind: 'insert-attr',
              targetNodePath: htmlEl.nodePath,
              attrName: 'lang',
              attrSnippet: 'lang="en"',
            },
          ],
          metadata: { suggestedText: 'en', provider: 'heuristic' },
        });
      }
    }

    return { violations, fixes };
  },
};
