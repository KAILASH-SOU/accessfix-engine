/**
 * Semantic Accessibility Tree builder.
 *
 * Maps parsed HTML elements to ARIA roles, accessible names (via accname.ts),
 * heading levels, focusability, and hidden state so both rules and the
 * "What a screen reader hears" panel share one consistent model.
 */

import { computeAccessibleName, isAriaHidden } from './accname';
import type { ParsedDocument, ParsedElement } from './parse';
import type { A11yNode } from './types';

function inferImplicitRole(el: ParsedElement): { role: string; headingLevel?: number } {
  const explicitRole = el.attrs.get('role')?.trim().toLowerCase();
  if (explicitRole) {
    const ariaLevel = Number(el.attrs.get('aria-level'));
    return {
      role: explicitRole,
      headingLevel:
        explicitRole === 'heading' && Number.isInteger(ariaLevel) && ariaLevel >= 1 && ariaLevel <= 6
          ? ariaLevel
          : undefined,
    };
  }

  const tag = el.tagName;
  switch (tag) {
    case 'img': {
      const alt = el.attrs.get('alt');
      if (alt !== undefined && alt.trim() === '') {
        return { role: 'presentation' };
      }
      return { role: 'image' };
    }
    case 'button':
      return { role: 'button' };
    case 'a':
      return el.attrs.has('href') ? { role: 'link' } : { role: 'generic' };
    case 'input': {
      const type = (el.attrs.get('type') ?? 'text').toLowerCase();
      if (type === 'hidden') return { role: 'none' };
      if (type === 'submit' || type === 'button' || type === 'reset' || type === 'image') {
        return { role: 'button' };
      }
      if (type === 'checkbox') return { role: 'checkbox' };
      if (type === 'radio') return { role: 'radio' };
      if (type === 'search') return { role: 'search input' };
      if (type === 'email') return { role: 'email input' };
      if (type === 'password') return { role: 'password input' };
      if (type === 'number') return { role: 'number input' };
      return { role: 'text input' };
    }
    case 'select':
      return { role: 'dropdown' };
    case 'textarea':
      return { role: 'text area' };
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      return { role: 'heading', headingLevel: Number(tag.slice(1)) };
    case 'main':
      return { role: 'main landmark' };
    case 'nav':
      return { role: 'navigation landmark' };
    case 'header':
      return { role: 'banner landmark' };
    case 'footer':
      return { role: 'contentinfo landmark' };
    case 'form':
      return { role: 'form' };
    default:
      return { role: 'generic' };
  }
}

function isElementFocusable(el: ParsedElement): boolean {
  if (el.attrs.has('disabled')) {
    return false;
  }
  const tabIndexRaw = el.attrs.get('tabindex');
  if (tabIndexRaw !== undefined && tabIndexRaw.trim() !== '') {
    const parsed = Number.parseInt(tabIndexRaw, 10);
    if (!Number.isNaN(parsed)) {
      return parsed >= 0;
    }
  }

  switch (el.tagName) {
    case 'button':
    case 'select':
    case 'textarea':
      return true;
    case 'a':
      return el.attrs.has('href');
    case 'input':
      return (el.attrs.get('type') ?? 'text').toLowerCase() !== 'hidden';
    default:
      return false;
  }
}

export interface A11yTree {
  nodes: A11yNode[];
  byPath: Map<string, A11yNode>;
}

export function buildA11yTree(doc: ParsedDocument): A11yTree {
  const nodes: A11yNode[] = [];
  const byPath = new Map<string, A11yNode>();

  for (const el of doc.elements) {
    if (!el.hasRealTag) {
      continue;
    }
    if (
      el.tagName === 'script' ||
      el.tagName === 'style' ||
      el.tagName === 'head' ||
      el.tagName === 'meta' ||
      el.tagName === 'link' ||
      el.tagName === 'title'
    ) {
      continue;
    }

    const hidden = isAriaHidden(el);
    const { role, headingLevel } = inferImplicitRole(el);
    const accName = computeAccessibleName(el, doc);

    const a11yNode: A11yNode = {
      nodePath: el.nodePath,
      tagName: el.tagName,
      role,
      name: accName.name,
      nameSource: accName.source,
      headingLevel,
      isFocusable: isElementFocusable(el),
      isHidden: hidden,
      location: el.location,
    };

    nodes.push(a11yNode);
    byPath.set(el.nodePath, a11yNode);
  }

  return { nodes, byPath };
}
