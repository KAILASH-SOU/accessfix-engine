/**
 * Deterministic static CSS resolver using css-tree.
 *
 * Parses <style> blocks and inline style attributes to resolve effective text
 * color, composited background color, and large-text status using tag, .class,
 * #id, and simple compound selectors plus DOM ancestor inheritance.
 *
 * Honesty contract: any CSS var(), gradient, url(), or unparseable value
 * returns status: "unresolvable" so AccessFix reports "could not determine"
 * rather than guessing.
 */

import * as csstree from 'css-tree';
import { getPlainTextContent, type ParsedDocument, type ParsedElement } from '../parse';
import { compositeOver, parseColor, type RgbaColor } from './colors';

interface SimpleSelector {
  tag?: string;
  id?: string;
  classes: string[];
  specificity: [number, number, number]; // [id, class, tag]
}

interface ParsedStyleRule {
  selector: SimpleSelector;
  order: number;
  declarations: Map<string, string>;
}

export interface CssIndex {
  rules: ParsedStyleRule[];
}

export type ResolvedColors =
  | {
      status: 'resolved';
      foreground: RgbaColor;
      background: RgbaColor;
      isLargeText: boolean;
    }
  | {
      status: 'unresolvable';
      reason: string;
    };

const DEFAULT_ROOT_BACKGROUND: RgbaColor = { r: 255, g: 255, b: 255, a: 1 };
const DEFAULT_ROOT_FOREGROUND: RgbaColor = { r: 0, g: 0, b: 0, a: 1 };

const UNRESOLVABLE_BG_PATTERN = /(gradient\s*\(|url\s*\(|var\s*\(|image-set\s*\()/i;
const UNRESOLVABLE_COLOR_PATTERN = /(var\s*\(|calc\s*\(|color-mix\s*\(|currentcolor)/i;

function parseSimpleSelector(selectorNode: csstree.CssNode): SimpleSelector | null {
  if (selectorNode.type !== 'Selector') {
    return null;
  }

  let tag: string | undefined;
  let id: string | undefined;
  const classes: string[] = [];

  for (const child of selectorNode.children) {
    if (child.type === 'TypeSelector') {
      if (child.name === '*') {
        continue;
      }
      tag = child.name.toLowerCase();
    } else if (child.type === 'IdSelector') {
      id = child.name;
    } else if (child.type === 'ClassSelector') {
      classes.push(child.name);
    } else {
      // Combinators, pseudo-classes (:hover), attribute selectors are intentionally outside simple selector scope
      return null;
    }
  }

  if (!tag && !id && classes.length === 0) {
    return null;
  }

  return {
    tag,
    id,
    classes,
    specificity: [id ? 1 : 0, classes.length, tag ? 1 : 0],
  };
}

function compareSpecificity(a: [number, number, number], b: [number, number, number]): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  if (a[1] !== b[1]) return a[1] - b[1];
  return a[2] - b[2];
}

function matchesSelector(el: ParsedElement, selector: SimpleSelector): boolean {
  if (selector.tag && el.tagName !== selector.tag) {
    return false;
  }
  if (selector.id && el.attrs.get('id')?.trim() !== selector.id) {
    return false;
  }
  if (selector.classes.length > 0) {
    const elClasses = new Set((el.attrs.get('class') ?? '').split(/\s+/).filter(Boolean));
    for (const cls of selector.classes) {
      if (!elClasses.has(cls)) {
        return false;
      }
    }
  }
  return true;
}

function extractDeclarations(block: csstree.Block): Map<string, string> {
  const decls = new Map<string, string>();
  for (const child of block.children) {
    if (child.type !== 'Declaration') continue;
    const prop = child.property.toLowerCase();
    if (
      prop === 'color' ||
      prop === 'background-color' ||
      prop === 'background' ||
      prop === 'background-image' ||
      prop === 'font-size' ||
      prop === 'font-weight'
    ) {
      const value = csstree.generate(child.value).trim();
      decls.set(prop, value);
    }
  }
  return decls;
}

export function buildCssIndex(doc: ParsedDocument): CssIndex {
  const rules: ParsedStyleRule[] = [];
  let order = 0;

  for (const el of doc.elements) {
    if (el.tagName !== 'style' || !el.hasRealTag) {
      continue;
    }
    const cssText = getPlainTextContent(el);
    // Note: getPlainTextContent skips <style> tags; extract raw child text directly
    const rawCss = el.node.childNodes
      .map((n) => ('value' in n && typeof n.value === 'string' ? n.value : ''))
      .join('\n');
    const source = rawCss || cssText;
    if (!source.trim()) continue;

    let ast: csstree.CssNode;
    try {
      ast = csstree.parse(source, { parseAtrulePrelude: false, parseCustomProperty: true });
    } catch {
      continue;
    }

    csstree.walk(ast, {
      visit: 'Rule',
      enter(node) {
        if (node.prelude.type !== 'SelectorList') return;
        const declarations = extractDeclarations(node.block);
        if (declarations.size === 0) return;

        for (const selectorNode of node.prelude.children) {
          const parsed = parseSimpleSelector(selectorNode);
          if (!parsed) continue;
          order += 1;
          rules.push({
            selector: parsed,
            order,
            declarations,
          });
        }
      },
    });
  }

  return { rules };
}

function parseInlineStyle(styleValue: string | undefined): Map<string, string> {
  const decls = new Map<string, string>();
  if (!styleValue || !styleValue.trim()) {
    return decls;
  }
  try {
    const ast = csstree.parse(styleValue, { context: 'declarationList' });
    csstree.walk(ast, {
      visit: 'Declaration',
      enter(node) {
        const prop = node.property.toLowerCase();
        if (
          prop === 'color' ||
          prop === 'background-color' ||
          prop === 'background' ||
          prop === 'background-image' ||
          prop === 'font-size' ||
          prop === 'font-weight'
        ) {
          decls.set(prop, csstree.generate(node.value).trim());
        }
      },
    });
  } catch {
    // Fallback simple split for malformed inline style strings
    for (const part of styleValue.split(';')) {
      const idx = part.indexOf(':');
      if (idx <= 0) continue;
      const prop = part.slice(0, idx).trim().toLowerCase();
      const val = part.slice(idx + 1).trim();
      if (prop && val) decls.set(prop, val);
    }
  }
  return decls;
}

function getOwnDeclarations(el: ParsedElement, cssIndex: CssIndex): Map<string, string> {
  const matched = cssIndex.rules
    .filter((rule) => matchesSelector(el, rule.selector))
    .sort((a, b) => compareSpecificity(a.selector.specificity, b.selector.specificity) || a.order - b.order);

  const combined = new Map<string, string>();
  for (const rule of matched) {
    for (const [k, v] of rule.declarations.entries()) {
      combined.set(k, v);
    }
  }

  const inline = parseInlineStyle(el.attrs.get('style'));
  for (const [k, v] of inline.entries()) {
    combined.set(k, v);
  }

  return combined;
}

type BackgroundResolution =
  | { status: 'none' }
  | { status: 'color'; color: RgbaColor }
  | { status: 'unresolvable'; reason: string };

function extractOwnBackground(decls: Map<string, string>): BackgroundResolution {
  const bgImage = decls.get('background-image');
  if (bgImage && bgImage.toLowerCase() !== 'none') {
    return {
      status: 'unresolvable',
      reason: `Element uses background-image (${bgImage.slice(0, 40)}).`,
    };
  }

  const bgColor = decls.get('background-color');
  if (bgColor) {
    if (UNRESOLVABLE_BG_PATTERN.test(bgColor) || UNRESOLVABLE_COLOR_PATTERN.test(bgColor)) {
      return {
        status: 'unresolvable',
        reason: `Background color "${bgColor}" uses a dynamic CSS value.`,
      };
    }
    const parsed = parseColor(bgColor);
    if (!parsed) {
      return {
        status: 'unresolvable',
        reason: `Could not parse background-color "${bgColor}".`,
      };
    }
    return { status: 'color', color: parsed };
  }

  const bgShorthand = decls.get('background');
  if (bgShorthand) {
    if (UNRESOLVABLE_BG_PATTERN.test(bgShorthand)) {
      return {
        status: 'unresolvable',
        reason: `Background "${bgShorthand.slice(0, 40)}" uses a gradient, image, or CSS variable.`,
      };
    }
    if (bgShorthand.toLowerCase() === 'none') {
      return { status: 'none' };
    }
    // Try direct parse first, then inspect individual tokens in shorthand (e.g. "#fff no-repeat")
    const direct = parseColor(bgShorthand);
    if (direct) {
      return { status: 'color', color: direct };
    }
    for (const token of bgShorthand.split(/\s+/)) {
      const candidate = parseColor(token);
      if (candidate) {
        return { status: 'color', color: candidate };
      }
    }
    return {
      status: 'unresolvable',
      reason: `Could not statically resolve background shorthand "${bgShorthand}".`,
    };
  }

  return { status: 'none' };
}

function parseFontSizePx(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.endsWith('px')) {
    const n = Number.parseFloat(trimmed.slice(0, -2));
    return Number.isNaN(n) ? null : n;
  }
  if (trimmed.endsWith('pt')) {
    const n = Number.parseFloat(trimmed.slice(0, -2));
    return Number.isNaN(n) ? null : n * (96 / 72);
  }
  if (trimmed.endsWith('rem') || trimmed.endsWith('em')) {
    const n = Number.parseFloat(trimmed.replace(/r?em$/, ''));
    return Number.isNaN(n) ? null : n * 16;
  }
  return null;
}

function parseIsBold(raw: string | undefined, tagName: string): boolean {
  if (raw) {
    const cleaned = raw.trim().toLowerCase();
    if (cleaned === 'bold' || cleaned === 'bolder') return true;
    const numeric = Number.parseInt(cleaned, 10);
    if (!Number.isNaN(numeric)) return numeric >= 700;
    return false;
  }
  return (
    tagName === 'h1' ||
    tagName === 'h2' ||
    tagName === 'h3' ||
    tagName === 'strong' ||
    tagName === 'b'
  );
}

function resolveFontMetrics(el: ParsedElement, cssIndex: CssIndex): { fontSizePx: number; isBold: boolean } {
  let fontSizePx: number | null = null;
  let fontWeightRaw: string | undefined;

  let cursor: ParsedElement | null = el;
  while (cursor) {
    const decls = getOwnDeclarations(cursor, cssIndex);
    if (fontSizePx === null && decls.has('font-size')) {
      fontSizePx = parseFontSizePx(decls.get('font-size'));
    }
    if (fontWeightRaw === undefined && decls.has('font-weight')) {
      fontWeightRaw = decls.get('font-weight');
    }
    cursor = cursor.parent;
  }

  if (fontSizePx === null) {
    if (el.tagName === 'h1') fontSizePx = 32;
    else if (el.tagName === 'h2') fontSizePx = 24;
    else if (el.tagName === 'h3') fontSizePx = 18.72;
    else fontSizePx = 16;
  }

  const isBold = parseIsBold(fontWeightRaw, el.tagName);
  return { fontSizePx, isBold };
}

export function resolveElementColors(el: ParsedElement, cssIndex: CssIndex): ResolvedColors {
  // 1. Resolve inherited foreground text color
  let foreground: RgbaColor | null = null;
  let fgCursor: ParsedElement | null = el;
  while (fgCursor) {
    const decls = getOwnDeclarations(fgCursor, cssIndex);
    const colorRaw = decls.get('color');
    if (colorRaw) {
      if (UNRESOLVABLE_COLOR_PATTERN.test(colorRaw)) {
        return {
          status: 'unresolvable',
          reason: `Text color "${colorRaw}" uses a dynamic CSS value.`,
        };
      }
      const parsed = parseColor(colorRaw);
      if (!parsed) {
        return {
          status: 'unresolvable',
          reason: `Could not parse text color "${colorRaw}".`,
        };
      }
      foreground = parsed;
      break;
    }
    fgCursor = fgCursor.parent;
  }
  const effectiveFg = foreground ?? DEFAULT_ROOT_FOREGROUND;

  // 2. Resolve composited background color walking ancestors up to first opaque backdrop
  const layers: RgbaColor[] = [];
  let bgCursor: ParsedElement | null = el;
  let foundOpaque = false;

  while (bgCursor) {
    const decls = getOwnDeclarations(bgCursor, cssIndex);
    const bgRes = extractOwnBackground(decls);
    if (bgRes.status === 'unresolvable') {
      return { status: 'unresolvable', reason: bgRes.reason };
    }
    if (bgRes.status === 'color') {
      layers.push(bgRes.color);
      if (bgRes.color.a >= 1) {
        foundOpaque = true;
        break;
      }
    }
    bgCursor = bgCursor.parent;
  }

  let effectiveBg = foundOpaque ? layers.pop()! : DEFAULT_ROOT_BACKGROUND;
  while (layers.length > 0) {
    const top = layers.pop()!;
    effectiveBg = compositeOver(top, effectiveBg);
  }

  // Composite semi-transparent foreground onto the resolved opaque background
  const finalFg = effectiveFg.a < 1 ? compositeOver(effectiveFg, effectiveBg) : effectiveFg;

  const { fontSizePx, isBold } = resolveFontMetrics(el, cssIndex);
  const isLargeText = fontSizePx >= 24 || (isBold && fontSizePx >= 18.66);

  return {
    status: 'resolved',
    foreground: finalFg,
    background: effectiveBg,
    isLargeText,
  };
}
