/**
 * MUST Rule #1: img-alt
 *
 * Flags <img> elements that are missing an alt attribute altogether.
 * Decorative images with an explicit empty alt="" are intentionally allowed
 * so screen readers can skip them cleanly.
 */

import {
  escapeHtmlAttr,
  getAttrInsertOffset,
  getElementSnippet,
  type ParsedElement,
} from '../parse';
import { isAriaHidden } from '../accname';
import type { PlannedFix, Violation } from '../types';
import type { Rule, RuleContext, RuleResult } from './rule';

function deriveFallbackAlt(el: ParsedElement): string {
  const src = el.attrs.get('src')?.trim() ?? '';
  if (src && !src.startsWith('data:')) {
    const cleanPath = src.split('?')[0]?.split('#')[0] ?? '';
    const filename = cleanPath.split('/').pop() ?? '';
    const stem = filename.replace(/\.[a-z0-9]+$/i, '');
    const words = stem
      .replace(/[-_]+/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/\b\d{3,}\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (words.length >= 2 && !/^(img|image|photo|pic|dsc|screenshot)$/i.test(words)) {
      return words.charAt(0).toUpperCase() + words.slice(1);
    }
  }

  const title = el.attrs.get('title')?.trim();
  if (title) {
    return title;
  }

  return 'Describe this image';
}

export const imgAltRule: Rule = {
  id: 'img-alt',
  name: 'Images must have alt text',

  run(ctx: RuleContext): RuleResult {
    const violations: Violation[] = [];
    const fixes: PlannedFix[] = [];

    for (const el of ctx.doc.elements) {
      if (el.tagName !== 'img' || !el.hasRealTag) {
        continue;
      }
      if (isAriaHidden(el)) {
        continue;
      }
      const role = el.attrs.get('role')?.trim().toLowerCase();
      if (role === 'presentation' || role === 'none') {
        continue;
      }
      if (el.attrs.has('alt')) {
        continue;
      }

      const violationId = `img-alt:${el.nodePath}`;
      const src = el.attrs.get('src') ?? '';
      violations.push({
        id: violationId,
        ruleId: 'img-alt',
        severity: 'critical',
        nodePath: el.nodePath,
        tagName: 'img',
        snippet: getElementSnippet(el, ctx.doc.rawHtml),
        location: el.location,
        title: 'Image is missing a text description (alt)',
        explanation:
          'Screen readers announce this image as "unlabeled" or read its raw filename, leaving blind and low-vision visitors unable to understand what it shows.',
        status: 'violation',
        metadata: {
          imageSrc: src || undefined,
        },
      });

      const insertOffset = getAttrInsertOffset(el, ctx.doc.rawHtml);
      if (insertOffset === null) {
        continue;
      }

      const hint = ctx.altTextHints.get(el.nodePath);
      const suggestedAlt = hint?.suggestedAlt ?? deriveFallbackAlt(el);
      const provider = hint?.provider ?? 'heuristic';
      const escaped = escapeHtmlAttr(suggestedAlt);

      fixes.push({
        id: `fix:${violationId}`,
        violationId,
        ruleId: 'img-alt',
        confidence: 'SUGGESTED',
        description: `Add alt="${suggestedAlt}" to this image`,
        rationale:
          provider === 'cached-demo'
            ? `Drafted description "${suggestedAlt}" from cached demo context (review before publishing).`
            : `Drafted description "${suggestedAlt}" from image filename/context (review before publishing, or set alt="" if purely decorative).`,
        edits: [
          {
            startOffset: insertOffset,
            endOffset: insertOffset,
            replacement: ` alt="${escaped}"`,
            kind: 'insert-attr',
            targetNodePath: el.nodePath,
            attrName: 'alt',
            attrSnippet: `alt="${escaped}"`,
          },
        ],
        metadata: {
          suggestedText: suggestedAlt,
          provider,
        },
      });
    }

    return { violations, fixes };
  },
};
