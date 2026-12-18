/**
 * HTML parser wrapper around parse5 with exact source character offsets.
 *
 * Exists to convert raw HTML into an indexed tree of ParsedElements carrying
 * deterministic nodePaths, fast ID lookups, and parse5 sourceCodeLocation spans
 * so every fix can produce minimal, byte-exact text edits.
 */

import { parse, type DefaultTreeAdapterMap } from 'parse5';
import type { SourceSpan } from './types';

export type Parse5Document = DefaultTreeAdapterMap['document'];
export type Parse5Node = DefaultTreeAdapterMap['node'];
export type Parse5Element = DefaultTreeAdapterMap['element'];
export type Parse5TextNode = DefaultTreeAdapterMap['textNode'];

export interface AttrLocation {
  startOffset: number;
  endOffset: number;
}

export interface ParsedElement {
  node: Parse5Element;
  tagName: string;
  nodePath: string;
  attrs: Map<string, string>;
  parent: ParsedElement | null;
  children: ParsedElement[];
  location: SourceSpan | null;
  startTagSpan: AttrLocation | null;
  endTagSpan: AttrLocation | null;
  attrLocations: Record<string, AttrLocation>;
  hasRealTag: boolean;
}

export interface ParsedDocument {
  rawHtml: string;
  ast: Parse5Document;
  elements: ParsedElement[];
  byPath: Map<string, ParsedElement>;
  byId: Map<string, ParsedElement>;
  labelsByFor: Map<string, ParsedElement[]>;
  isFullDocument: boolean;
}

const SINGLETON_PATH_TAGS = new Set(['html', 'head', 'body', 'main']);

export function isElementNode(node: Parse5Node): node is Parse5Element {
  return 'tagName' in node && typeof node.tagName === 'string';
}

export function isTextNode(node: Parse5Node): node is Parse5TextNode {
  return node.nodeName === '#text' && 'value' in node;
}

function toSourceSpan(loc: Parse5Element['sourceCodeLocation']): SourceSpan | null {
  if (!loc) {
    return null;
  }
  return {
    startOffset: loc.startOffset,
    endOffset: loc.endOffset,
    startLine: loc.startLine,
    startCol: loc.startCol,
    endLine: loc.endLine,
    endCol: loc.endCol,
  };
}

export function parseHtmlDocument(rawHtml: string): ParsedDocument {
  const ast = parse(rawHtml, { sourceCodeLocationInfo: true });
  const elements: ParsedElement[] = [];
  const byPath = new Map<string, ParsedElement>();
  const byId = new Map<string, ParsedElement>();
  const labelsByFor = new Map<string, ParsedElement[]>();

  function walk(node: Parse5Node, parent: ParsedElement | null, siblingTagCounts: Map<string, number>) {
    if (!isElementNode(node)) {
      if ('childNodes' in node && Array.isArray(node.childNodes)) {
        const counts = new Map<string, number>();
        for (const child of node.childNodes) {
          walk(child, parent, counts);
        }
      }
      return;
    }

    const tagName = node.tagName.toLowerCase();
    const index = siblingTagCounts.get(tagName) ?? 0;
    siblingTagCounts.set(tagName, index + 1);

    const segment =
      SINGLETON_PATH_TAGS.has(tagName) && index === 0 ? tagName : `${tagName}[${index}]`;
    const nodePath = parent ? `${parent.nodePath}>${segment}` : segment;

    const attrs = new Map<string, string>();
    for (const attr of node.attrs) {
      attrs.set(attr.name.toLowerCase(), attr.value);
    }

    const loc = node.sourceCodeLocation;
    const startTagSpan = loc?.startTag
      ? { startOffset: loc.startTag.startOffset, endOffset: loc.startTag.endOffset }
      : null;
    const endTagSpan = loc?.endTag
      ? { startOffset: loc.endTag.startOffset, endOffset: loc.endTag.endOffset }
      : null;

    const attrLocations: Record<string, AttrLocation> = {};
    if (loc?.attrs) {
      for (const [name, attrLoc] of Object.entries(loc.attrs)) {
        attrLocations[name.toLowerCase()] = {
          startOffset: attrLoc.startOffset,
          endOffset: attrLoc.endOffset,
        };
      }
    }

    const parsedEl: ParsedElement = {
      node,
      tagName,
      nodePath,
      attrs,
      parent,
      children: [],
      location: toSourceSpan(loc),
      startTagSpan,
      endTagSpan,
      attrLocations,
      hasRealTag: Boolean(startTagSpan),
    };

    if (parent) {
      parent.children.push(parsedEl);
    }
    elements.push(parsedEl);
    byPath.set(nodePath, parsedEl);

    const id = attrs.get('id')?.trim();
    if (id && !byId.has(id)) {
      byId.set(id, parsedEl);
    }

    if (tagName === 'label') {
      const forId = attrs.get('for')?.trim();
      if (forId) {
        const existing = labelsByFor.get(forId) ?? [];
        existing.push(parsedEl);
        labelsByFor.set(forId, existing);
      }
    }

    const childCounts = new Map<string, number>();
    for (const child of node.childNodes) {
      walk(child, parsedEl, childCounts);
    }
  }

  walk(ast, null, new Map<string, number>());

  const htmlEl = byPath.get('html');
  const isFullDocument =
    Boolean(htmlEl?.hasRealTag) || /<!doctype\s+html|<html[\s>]|<head[\s>]/i.test(rawHtml);

  return {
    rawHtml,
    ast,
    elements,
    byPath,
    byId,
    labelsByFor,
    isFullDocument,
  };
}

/**
 * Computes the exact character offset right before `>` or `/>` of an element's
 * opening tag so new attributes can be inserted cleanly without touching anything else.
 */
export function getAttrInsertOffset(el: ParsedElement, rawHtml: string): number | null {
  if (!el.startTagSpan) {
    return null;
  }
  const end = el.startTagSpan.endOffset;
  if (end >= 2 && rawHtml.slice(end - 2, end) === '/>') {
    let offset = end - 2;
    while (offset > el.startTagSpan.startOffset && rawHtml[offset - 1] === ' ') {
      offset -= 1;
    }
    return offset;
  }
  if (end >= 1 && rawHtml[end - 1] === '>') {
    return end - 1;
  }
  return null;
}

/**
 * Extracts a short, readable source snippet for reporting violations.
 */
export function getElementSnippet(el: ParsedElement, rawHtml: string, maxLength = 120): string {
  const span = el.startTagSpan ?? el.location;
  if (!span) {
    return `<${el.tagName}>`;
  }
  const slice = rawHtml.slice(span.startOffset, Math.min(span.endOffset, span.startOffset + maxLength));
  const compact = slice.replace(/\s+/g, ' ').trim();
  if (span.endOffset - span.startOffset > maxLength) {
    return `${compact}…`;
  }
  return compact;
}

/**
 * Safely escapes an HTML attribute value enclosed in double quotes.
 */
export function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Extracts raw normalized text content of an element (ignoring script/style).
 */
export function getPlainTextContent(el: ParsedElement): string {
  const parts: string[] = [];

  function collect(node: Parse5Node) {
    if (isTextNode(node)) {
      parts.push(node.value);
      return;
    }
    if (isElementNode(node)) {
      const tag = node.tagName.toLowerCase();
      if (tag === 'script' || tag === 'style' || tag === 'noscript') {
        return;
      }
      for (const child of node.childNodes) {
        collect(child);
      }
    }
  }

  collect(el.node);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}
