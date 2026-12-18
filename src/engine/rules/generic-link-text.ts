/**
 * SHOULD Rule: generic-link-text
 *
 * Flags links whose accessible name is vague out of context ("click here",
 * "read more", "learn more", "here", "more") and drafts a descriptive aria-label
 * derived from the link destination URL, labeled SUGGESTED.
 */

import { computeAccessibleName, isAriaHidden } from '../accname';
import { escapeHtmlAttr, getAttrInsertOffset, getElementSnippet } from '../parse';
import type { PlannedFix, Violation } from '../types';
import type { Rule, RuleContext, RuleResult } from './rule';

const GENERIC_PHRASES = new Set([
  'click here',
  'click',
  'here',
  'read more',
  'learn more',
  'more',
  'more info',
  'details',
  'link',
  'this link',
]);

function deriveDescriptiveLinkLabel(href: string, visibleText: string): string {
  const clean = href.split('?')[0]?.split('#')[0] ?? '';
  const segment = clean.split('/').filter(Boolean).pop() ?? '';
  const words = segment
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (words.length >= 2) {
    const capitalized = words.charAt(0).toUpperCase() + words.slice(1);
    return `Read about ${capitalized}`;
  }

  return `${visibleText} (describe destination)`;
}

export const genericLinkTextRule: Rule = {
  id: 'generic-link-text',
  name: 'Links should have meaningful text instead of "click here"',

  run(ctx: RuleContext): RuleResult {
    const violations: Violation[] = [];
    const fixes: PlannedFix[] = [];

    for (const el of ctx.doc.elements) {
      if (el.tagName !== 'a' || !el.hasRealTag || !el.attrs.has('href')) {
        continue;
      }
      if (isAriaHidden(el)) {
        continue;
      }

      const accName = computeAccessibleName(el, ctx.doc);
      const normalized = accName.name.trim().toLowerCase().replace(/[.!?:]+$/, '');
      if (!normalized || !GENERIC_PHRASES.has(normalized)) {
        continue;
      }

      const violationId = `generic-link-text:${el.nodePath}`;
      violations.push({
        id: violationId,
        ruleId: 'generic-link-text',
        severity: 'moderate',
        nodePath: el.nodePath,
        tagName: 'a',
        snippet: getElementSnippet(el, ctx.doc.rawHtml),
        location: el.location,
        title: `Vague link text "${accName.name}"`,
        explanation:
          'Screen reader users often browse a list of all links on a page. Links that just say "click here" or "read more" give no clue where they lead.',
        status: 'violation',
        metadata: {
          linkText: accName.name,
        },
      });

      const insertOffset = getAttrInsertOffset(el, ctx.doc.rawHtml);
      if (insertOffset === null) {
        continue;
      }

      const href = el.attrs.get('href') ?? '';
      const suggested = deriveDescriptiveLinkLabel(href, accName.name);
      const escaped = escapeHtmlAttr(suggested);

      fixes.push({
        id: `fix:${violationId}`,
        violationId,
        ruleId: 'generic-link-text',
        confidence: 'SUGGESTED',
        description: `Add aria-label="${suggested}" to clarify this link`,
        rationale: `Derived destination label from href="${href}" so screen readers announce where the link goes (review before publishing, or rewrite the visible link text).`,
        edits: [
          {
            startOffset: insertOffset,
            endOffset: insertOffset,
            replacement: ` aria-label="${escaped}"`,
            kind: 'insert-attr',
            targetNodePath: el.nodePath,
            attrName: 'aria-label',
            attrSnippet: `aria-label="${escaped}"`,
          },
        ],
        metadata: {
          suggestedText: suggested,
          provider: 'heuristic',
        },
      });
    }

    return { violations, fixes };
  },
};
