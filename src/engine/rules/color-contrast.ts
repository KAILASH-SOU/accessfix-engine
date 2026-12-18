/**
 * MUST Rule #3: color-contrast
 *
 * Resolves effective text and background colors from inline styles, <style>
 * blocks (tag, class, id), and ancestor inheritance. Flags text below 4.5:1
 * (3.0:1 for large text) and generates a SAFE minimal lightness-adjusted color
 * fix. Reports "could not determine" whenever colors cannot be resolved statically.
 */

import { isAriaHidden } from '../accname';
import { rgbToHex } from '../css/colors';
import {
  contrastRatio,
  findClosestPassingColor,
  LARGE_TEXT_CONTRAST_MIN,
  NORMAL_TEXT_CONTRAST_MIN,
} from '../css/contrast';
import { resolveElementColors } from '../css/resolver';
import { getAttrInsertOffset, getElementSnippet, isTextNode, type ParsedElement } from '../parse';
import type { PlannedFix, TextEdit, Violation } from '../types';
import type { Rule, RuleContext, RuleResult } from './rule';

const SKIPPED_TEXT_CONTAINERS = new Set([
  'html',
  'head',
  'title',
  'style',
  'script',
  'noscript',
  'meta',
  'link',
  'option',
  'svg',
]);

function hasDirectVisibleText(el: ParsedElement): boolean {
  return el.node.childNodes.some((node) => isTextNode(node) && node.value.trim().length > 0);
}

export const colorContrastRule: Rule = {
  id: 'color-contrast',
  name: 'Text must have sufficient color contrast',

  run(ctx: RuleContext): RuleResult {
    const violations: Violation[] = [];
    const fixes: PlannedFix[] = [];

    for (const el of ctx.doc.elements) {
      if (!el.hasRealTag || SKIPPED_TEXT_CONTAINERS.has(el.tagName)) {
        continue;
      }
      if (isAriaHidden(el)) {
        continue;
      }
      if (!hasDirectVisibleText(el)) {
        continue;
      }

      const resolved = resolveElementColors(el, ctx.cssIndex);
      const violationId = `color-contrast:${el.nodePath}`;

      if (resolved.status === 'unresolvable') {
        violations.push({
          id: violationId,
          ruleId: 'color-contrast',
          severity: 'moderate',
          nodePath: el.nodePath,
          tagName: el.tagName,
          snippet: getElementSnippet(el, ctx.doc.rawHtml),
          location: el.location,
          title: 'Could not determine text contrast',
          explanation: `${resolved.reason} AccessFix never guesses contrast over gradients, images, or CSS variables — please check this element visually.`,
          status: 'unresolvable',
          metadata: {
            unresolvableReason: resolved.reason,
          },
        });
        continue;
      }

      const requiredRatio = resolved.isLargeText
        ? LARGE_TEXT_CONTRAST_MIN
        : NORMAL_TEXT_CONTRAST_MIN;
      const ratio = contrastRatio(resolved.foreground, resolved.background);

      if (ratio >= requiredRatio) {
        continue;
      }

      const beforeHex = rgbToHex(resolved.foreground);
      const bgHex = rgbToHex(resolved.background);

      violations.push({
        id: violationId,
        ruleId: 'color-contrast',
        severity: 'serious',
        nodePath: el.nodePath,
        tagName: el.tagName,
        snippet: getElementSnippet(el, ctx.doc.rawHtml),
        location: el.location,
        title: `Low text contrast (${ratio.toFixed(2)}:1, needs ${requiredRatio.toFixed(1)}:1)`,
        explanation: `Text color ${beforeHex} on background ${bgHex} has a contrast ratio of ${ratio.toFixed(2)}:1. People with low vision, color-vision differences, or glare on mobile screens struggle to read text below ${requiredRatio.toFixed(1)}:1.`,
        status: 'violation',
        metadata: {
          contrastRatio: Number(ratio.toFixed(2)),
          requiredRatio,
          foreground: beforeHex,
          background: bgHex,
          isLargeText: resolved.isLargeText,
        },
      });

      const closest = findClosestPassingColor(
        resolved.foreground,
        resolved.background,
        requiredRatio,
      );
      if (!closest) {
        continue;
      }

      const afterHex = rgbToHex(closest.color);
      const existingStyleSpan = el.attrLocations['style'];
      let edit: TextEdit | null = null;

      if (existingStyleSpan) {
        edit = {
          startOffset: existingStyleSpan.startOffset,
          endOffset: existingStyleSpan.endOffset,
          replacement: `style="color: ${afterHex}"`,
          kind: 'update-style',
          targetNodePath: el.nodePath,
          attrName: 'style',
          styleProperty: 'color',
          styleValue: afterHex,
        };
      } else {
        const insertOffset = getAttrInsertOffset(el, ctx.doc.rawHtml);
        if (insertOffset !== null) {
          edit = {
            startOffset: insertOffset,
            endOffset: insertOffset,
            replacement: ` style="color: ${afterHex}"`,
            kind: 'insert-attr',
            targetNodePath: el.nodePath,
            attrName: 'style',
            attrSnippet: `style="color: ${afterHex}"`,
          };
        }
      }

      if (!edit) {
        continue;
      }

      fixes.push({
        id: `fix:${violationId}`,
        violationId,
        ruleId: 'color-contrast',
        confidence: 'SAFE',
        description: `Adjust text color from ${beforeHex} to ${afterHex} (${ratio.toFixed(2)}:1 → ${closest.ratio.toFixed(2)}:1)`,
        rationale: `Binary-searched lightness while keeping the original hue to find the smallest change reaching ${requiredRatio.toFixed(1)}:1 against ${bgHex}.`,
        edits: [edit],
        metadata: {
          beforeRatio: Number(ratio.toFixed(2)),
          afterRatio: Number(closest.ratio.toFixed(2)),
          beforeColor: beforeHex,
          afterColor: afterHex,
          provider: 'mechanical',
        },
      });
    }

    return { violations, fixes };
  },
};
