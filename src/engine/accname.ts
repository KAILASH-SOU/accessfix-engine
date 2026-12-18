/**
 * Documented subset of the W3C Accessible Name and Description Computation (AccName 1.2).
 *
 * Exists so control-name rules and the "What a screen reader hears" panel determine
 * accessible names using real browser/assistive-tech precedence instead of ad-hoc checks.
 *
 * Precedence implemented:
 * 1. aria-labelledby (resolves space-separated IDs, guards cycles, includes aria-hidden targets)
 * 2. aria-label
 * 3. Native <label for="id"> (for labelable form controls)
 * 4. Wrapping ancestor <label> (excluding the control's own value text)
 * 5. alt attribute (for <img> and <input type="image">)
 * 6. value attribute (for <input type="submit"|"button"|"reset">)
 * 7. Name from content (for buttons, links, headings, labels, etc., skipping aria-hidden children)
 * 8. title attribute fallback
 *
 * Deliberately NOT treated as a name: `placeholder` (per W3C AccName & WCAG guidance).
 */

import {
  isElementNode,
  isTextNode,
  type Parse5Node,
  type ParsedDocument,
  type ParsedElement,
} from './parse';
import type { A11yNode } from './types';

export interface AccNameResult {
  name: string;
  source: A11yNode['nameSource'];
}

const LABELABLE_TAGS = new Set(['input', 'select', 'textarea', 'button', 'meter', 'output', 'progress']);

const NAME_FROM_CONTENT_TAGS = new Set([
  'a',
  'button',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'label',
  'legend',
  'summary',
  'option',
  'th',
  'td',
  'caption',
  'li',
  'span',
  'div',
  'p',
]);

const NAME_FROM_CONTENT_ROLES = new Set([
  'button',
  'link',
  'heading',
  'checkbox',
  'radio',
  'menuitem',
  'tab',
  'option',
  'switch',
  'treeitem',
]);

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function isAriaHidden(el: ParsedElement): boolean {
  let cursor: ParsedElement | null = el;
  while (cursor) {
    if (cursor.attrs.get('aria-hidden')?.trim().toLowerCase() === 'true') {
      return true;
    }
    if (cursor.attrs.has('hidden')) {
      return true;
    }
    const style = cursor.attrs.get('style') ?? '';
    if (/(?:^|;)\s*display\s*:\s*none\b/i.test(style)) {
      return true;
    }
    if (/(?:^|;)\s*visibility\s*:\s*hidden\b/i.test(style)) {
      return true;
    }
    cursor = cursor.parent;
  }
  return false;
}

function collectTextFromSubtree(
  el: ParsedElement,
  doc: ParsedDocument,
  options: {
    ignoreAriaHidden: boolean;
    skipElement?: ParsedElement;
    visited: Set<string>;
  },
): string {
  if (options.visited.has(el.nodePath)) {
    return '';
  }
  options.visited.add(el.nodePath);

  const parts: string[] = [];

  // Map parse5 child nodes back to ParsedElement by matching node reference
  const childByNode = new Map<Parse5Node, ParsedElement>();
  for (const child of el.children) {
    childByNode.set(child.node, child);
  }

  for (const childNode of el.node.childNodes) {
    if (isTextNode(childNode)) {
      const cleaned = normalizeWhitespace(childNode.value);
      if (cleaned) {
        parts.push(cleaned);
      }
      continue;
    }

    if (!isElementNode(childNode)) {
      continue;
    }

    const childEl = childByNode.get(childNode);
    if (!childEl) {
      continue;
    }
    if (options.skipElement && childEl === options.skipElement) {
      continue;
    }

    const tag = childEl.tagName;
    if (tag === 'script' || tag === 'style' || tag === 'noscript') {
      continue;
    }

    // Skip hidden nodes unless we are explicitly traversing inside an aria-labelledby target
    if (
      !options.ignoreAriaHidden &&
      (childEl.attrs.get('aria-hidden')?.trim().toLowerCase() === 'true' || childEl.attrs.has('hidden'))
    ) {
      continue;
    }

    // Embedded <img> contributes its alt text
    if (tag === 'img') {
      const alt = normalizeWhitespace(childEl.attrs.get('alt') ?? '');
      if (alt) {
        parts.push(alt);
      }
      continue;
    }

    // Embedded <svg> may provide an aria-label or <title> child
    if (tag === 'svg') {
      const svgAriaLabel = normalizeWhitespace(childEl.attrs.get('aria-label') ?? '');
      if (svgAriaLabel) {
        parts.push(svgAriaLabel);
        continue;
      }
      const titleChild = childEl.children.find((c) => c.tagName === 'title');
      if (titleChild) {
        const titleText = collectTextFromSubtree(titleChild, doc, {
          ignoreAriaHidden: options.ignoreAriaHidden,
          visited: options.visited,
        });
        if (titleText) {
          parts.push(titleText);
        }
      }
      continue;
    }

    // Do not fold nested form controls' option text into a wrapping label
    if (tag === 'input' || tag === 'select' || tag === 'textarea') {
      continue;
    }

    const childAriaLabel = normalizeWhitespace(childEl.attrs.get('aria-label') ?? '');
    if (childAriaLabel) {
      parts.push(childAriaLabel);
      continue;
    }

    const nested = collectTextFromSubtree(childEl, doc, {
      ignoreAriaHidden: options.ignoreAriaHidden,
      skipElement: options.skipElement,
      visited: options.visited,
    });
    if (nested) {
      parts.push(nested);
    }
  }

  return normalizeWhitespace(parts.join(' '));
}

function resolveLabelledBy(
  el: ParsedElement,
  doc: ParsedDocument,
  visited: Set<string>,
): string {
  const raw = el.attrs.get('aria-labelledby')?.trim();
  if (!raw) {
    return '';
  }

  const ids = raw.split(/\s+/).filter(Boolean);
  const parts: string[] = [];

  for (const id of ids) {
    const ref = doc.byId.get(id);
    if (!ref) {
      continue;
    }

    if (ref === el) {
      // Self-reference guard: fall back to element's own aria-label or subtree text without re-entering aria-labelledby
      const ownAriaLabel = normalizeWhitespace(el.attrs.get('aria-label') ?? '');
      if (ownAriaLabel) {
        parts.push(ownAriaLabel);
      } else {
        const ownText = collectTextFromSubtree(el, doc, {
          ignoreAriaHidden: true,
          visited: new Set(visited),
        });
        if (ownText) {
          parts.push(ownText);
        }
      }
      continue;
    }

    if (visited.has(ref.nodePath)) {
      continue;
    }

    const refAriaLabel = normalizeWhitespace(ref.attrs.get('aria-label') ?? '');
    if (refAriaLabel) {
      parts.push(refAriaLabel);
      continue;
    }

    const text = collectTextFromSubtree(ref, doc, {
      ignoreAriaHidden: true,
      visited: new Set([...visited, el.nodePath]),
    });
    if (text) {
      parts.push(text);
    }
  }

  return normalizeWhitespace(parts.join(' '));
}

function findWrappingLabel(el: ParsedElement): ParsedElement | null {
  let cursor = el.parent;
  while (cursor) {
    if (cursor.tagName === 'label') {
      return cursor;
    }
    cursor = cursor.parent;
  }
  return null;
}

export function computeAccessibleName(el: ParsedElement, doc: ParsedDocument): AccNameResult {
  const visited = new Set<string>();

  // 1. aria-labelledby (highest priority)
  if (el.attrs.has('aria-labelledby')) {
    const labelledBy = resolveLabelledBy(el, doc, visited);
    if (labelledBy) {
      return { name: labelledBy, source: 'aria-labelledby' };
    }
  }

  // 2. aria-label
  const ariaLabel = normalizeWhitespace(el.attrs.get('aria-label') ?? '');
  if (ariaLabel) {
    return { name: ariaLabel, source: 'aria-label' };
  }

  const tag = el.tagName;
  const inputType = tag === 'input' ? (el.attrs.get('type') ?? 'text').toLowerCase() : '';
  const isLabelable = LABELABLE_TAGS.has(tag) && !(tag === 'input' && inputType === 'hidden');

  // 3. Native <label for="id">
  if (isLabelable) {
    const id = el.attrs.get('id')?.trim();
    if (id) {
      const labels = doc.labelsByFor.get(id);
      if (labels && labels.length > 0) {
        const combined = normalizeWhitespace(
          labels
            .map((labelEl) =>
              collectTextFromSubtree(labelEl, doc, {
                ignoreAriaHidden: false,
                skipElement: el,
                visited: new Set<string>(),
              }),
            )
            .filter(Boolean)
            .join(' '),
        );
        if (combined) {
          return { name: combined, source: 'label-for' };
        }
      }
    }

    // 4. Wrapping ancestor <label>
    const wrappingLabel = findWrappingLabel(el);
    if (wrappingLabel) {
      const text = collectTextFromSubtree(wrappingLabel, doc, {
        ignoreAriaHidden: false,
        skipElement: el,
        visited: new Set<string>(),
      });
      if (text) {
        return { name: text, source: 'label-wrap' };
      }
    }
  }

  // 5. alt attribute (for <img> and <input type="image">)
  if (tag === 'img' || (tag === 'input' && inputType === 'image')) {
    const alt = normalizeWhitespace(el.attrs.get('alt') ?? '');
    if (alt) {
      return { name: alt, source: 'alt' };
    }
  }

  // 6. value attribute (for submit, button, reset inputs)
  if (tag === 'input' && (inputType === 'submit' || inputType === 'button' || inputType === 'reset')) {
    const value = normalizeWhitespace(el.attrs.get('value') ?? '');
    if (value) {
      return { name: value, source: 'value' };
    }
    if (inputType === 'submit') {
      return { name: 'Submit', source: 'value' };
    }
    if (inputType === 'reset') {
      return { name: 'Reset', source: 'value' };
    }
  }

  // 7. Name from content (buttons, links, headings, etc.)
  const explicitRole = el.attrs.get('role')?.trim().toLowerCase() ?? '';
  if (NAME_FROM_CONTENT_TAGS.has(tag) || NAME_FROM_CONTENT_ROLES.has(explicitRole)) {
    const content = collectTextFromSubtree(el, doc, {
      ignoreAriaHidden: false,
      visited: new Set<string>(),
    });
    if (content) {
      return { name: content, source: 'content' };
    }
  }

  // 8. title attribute fallback (placeholder is deliberately NEVER used as an accessible name)
  const title = normalizeWhitespace(el.attrs.get('title') ?? '');
  if (title) {
    return { name: title, source: 'title' };
  }

  return { name: '', source: 'none' };
}
