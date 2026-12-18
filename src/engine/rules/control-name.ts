/**
 * MUST Rule #2: control-name
 *
 * Flags interactive controls (buttons, links, inputs, selects, textareas, and
 * interactive ARIA roles) that have no accessible name according to accname.ts.
 * Explicitly flags inputs that rely only on placeholder text.
 */

import { computeAccessibleName, isAriaHidden } from '../accname';
import {
  escapeHtmlAttr,
  getAttrInsertOffset,
  getElementSnippet,
  type ParsedElement,
} from '../parse';
import type { PlannedFix, Violation } from '../types';
import type { Rule, RuleContext, RuleResult } from './rule';

const INTERACTIVE_ARIA_ROLES = new Set([
  'button',
  'link',
  'textbox',
  'searchbox',
  'combobox',
  'checkbox',
  'radio',
  'switch',
]);

function isInteractiveControl(el: ParsedElement): boolean {
  const tag = el.tagName;
  if (tag === 'button' || tag === 'select' || tag === 'textarea') {
    return true;
  }
  if (tag === 'a') {
    return el.attrs.has('href');
  }
  if (tag === 'input') {
    const type = (el.attrs.get('type') ?? 'text').toLowerCase();
    return type !== 'hidden';
  }
  const role = el.attrs.get('role')?.trim().toLowerCase() ?? '';
  return INTERACTIVE_ARIA_ROLES.has(role);
}

function humanizeToken(raw: string): string {
  const cleaned = raw
    .replace(/[-_]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) {
    return '';
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function suggestControlLabel(el: ParsedElement): string {
  const placeholder = el.attrs.get('placeholder')?.trim();
  if (placeholder) {
    return placeholder;
  }

  const nameAttr = el.attrs.get('name')?.trim();
  if (nameAttr) {
    const humanized = humanizeToken(nameAttr);
    if (humanized) return humanized;
  }

  const idAttr = el.attrs.get('id')?.trim();
  if (idAttr) {
    const humanized = humanizeToken(idAttr);
    if (humanized) return humanized;
  }

  if (el.tagName === 'a') {
    const href = el.attrs.get('href')?.trim() ?? '';
    if (href && href !== '#' && !href.startsWith('javascript:')) {
      const cleanPath = href.split('?')[0]?.split('#')[0] ?? '';
      const lastSegment = cleanPath.split('/').filter(Boolean).pop() ?? '';
      const humanized = humanizeToken(lastSegment.replace(/\.[a-z0-9]+$/i, ''));
      if (humanized) {
        return `Open ${humanized}`;
      }
    }
    return 'Open link';
  }

  if (el.tagName === 'button') {
    const className = el.attrs.get('class')?.toLowerCase() ?? '';
    if (className.includes('close')) return 'Close';
    if (className.includes('menu') || className.includes('hamburger')) return 'Open menu';
    if (className.includes('search')) return 'Search';
    if (className.includes('donate')) return 'Donate now';
    if (className.includes('submit')) return 'Submit form';
    return 'Action button';
  }

  if (el.tagName === 'input') {
    const type = (el.attrs.get('type') ?? 'text').toLowerCase();
    if (type === 'email') return 'Email address';
    if (type === 'search') return 'Search';
    if (type === 'tel') return 'Phone number';
    if (type === 'password') return 'Password';
    if (type === 'checkbox') return 'Select option';
    return 'Text input';
  }

  if (el.tagName === 'select') return 'Choose an option';
  if (el.tagName === 'textarea') return 'Message';

  return 'Interactive control';
}

function controlFriendlyName(el: ParsedElement): string {
  if (el.tagName === 'a') return 'Link';
  if (el.tagName === 'button') return 'Button';
  if (el.tagName === 'select') return 'Dropdown';
  if (el.tagName === 'textarea') return 'Text box';
  if (el.tagName === 'input') {
    const type = (el.attrs.get('type') ?? 'text').toLowerCase();
    return `${type} input`;
  }
  return el.attrs.get('role') ?? 'Control';
}

export const controlNameRule: Rule = {
  id: 'control-name',
  name: 'Interactive controls must have an accessible name',

  run(ctx: RuleContext): RuleResult {
    const violations: Violation[] = [];
    const fixes: PlannedFix[] = [];

    for (const el of ctx.doc.elements) {
      if (!el.hasRealTag || isAriaHidden(el)) {
        continue;
      }
      if (!isInteractiveControl(el)) {
        continue;
      }

      const accName = computeAccessibleName(el, ctx.doc);
      if (accName.name.trim() !== '') {
        continue;
      }

      const violationId = `control-name:${el.nodePath}`;
      const controlLabel = controlFriendlyName(el);
      const placeholder = el.attrs.get('placeholder')?.trim();

      const explanation = placeholder
        ? `This ${controlLabel} only has a placeholder ("${placeholder}"), which disappears when typing and is not a reliable accessible name for screen readers.`
        : `This ${controlLabel} has no accessible name. Screen reader and voice-control users hear "${controlLabel.toLowerCase()}, unlabeled" and cannot tell what activating it will do.`;

      violations.push({
        id: violationId,
        ruleId: 'control-name',
        severity: 'critical',
        nodePath: el.nodePath,
        tagName: el.tagName,
        snippet: getElementSnippet(el, ctx.doc.rawHtml),
        location: el.location,
        title: `${controlLabel} has no accessible name`,
        explanation,
        status: 'violation',
        metadata: {
          controlType: controlLabel,
          placeholderText: placeholder || undefined,
        },
      });

      const insertOffset = getAttrInsertOffset(el, ctx.doc.rawHtml);
      if (insertOffset === null) {
        continue;
      }

      const suggestedLabel = suggestControlLabel(el);
      const escaped = escapeHtmlAttr(suggestedLabel);

      fixes.push({
        id: `fix:${violationId}`,
        violationId,
        ruleId: 'control-name',
        confidence: 'SUGGESTED',
        description: `Add aria-label="${suggestedLabel}" to this ${controlLabel.toLowerCase()}`,
        rationale: placeholder
          ? `Promoted placeholder "${placeholder}" into aria-label so assistive tech always announces it (review before publishing, or add a visible <label>).`
          : `Added descriptive aria-label="${suggestedLabel}" derived from element attributes (review wording before publishing).`,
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
          suggestedText: suggestedLabel,
          provider: 'heuristic',
        },
      });
    }

    return { violations, fixes };
  },
};
