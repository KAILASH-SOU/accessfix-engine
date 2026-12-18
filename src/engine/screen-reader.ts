/**
 * "What a screen reader hears" speech preview generator.
 *
 * Converts the semantic Accessibility Tree into concise, authentic screen-reader
 * announcements (e.g., "image, unlabeled" -> "image, Volunteers planting trees")
 * so non-technical site maintainers immediately feel the impact of each fix.
 */

import type { A11yTree } from './a11y-tree';
import type { ParsedDocument } from './parse';
import type { Fix, ScreenReaderItem, Violation } from './types';

const ANNOUNCED_ROLES = new Set([
  'image',
  'button',
  'link',
  'text input',
  'email input',
  'search input',
  'password input',
  'number input',
  'dropdown',
  'text area',
  'checkbox',
  'radio',
  'textbox',
  'combobox',
  'searchbox',
  'switch',
  'heading',
  'main landmark',
  'navigation landmark',
]);

const GENERIC_LINK_TEXTS = new Set([
  'click here',
  'here',
  'read more',
  'learn more',
  'more',
  'link',
  'this link',
]);

export function buildScreenReaderPreview(
  doc: ParsedDocument,
  tree: A11yTree,
  violations: Violation[],
  fixes: Fix[] = [],
): ScreenReaderItem[] {
  const items: ScreenReaderItem[] = [];

  const violationPaths = new Set(
    violations.filter((v) => v.status === 'violation').map((v) => v.nodePath),
  );
  const fixByPath = new Map<string, Fix>();
  for (const fix of fixes) {
    for (const edit of fix.edits) {
      if (!fixByPath.has(edit.targetNodePath)) {
        fixByPath.set(edit.targetNodePath, fix);
      }
    }
  }

  // Document-level announcement for full HTML documents (title + language)
  if (doc.isFullDocument) {
    const htmlEl = doc.byPath.get('html');
    const lang = htmlEl?.attrs.get('lang')?.trim() ?? '';
    const titleEl = doc.elements.find((e) => e.tagName === 'title' && e.hasRealTag);
    const titleText = titleEl
      ? doc.rawHtml
          .slice(titleEl.startTagSpan?.endOffset ?? 0, titleEl.endTagSpan?.startOffset ?? 0)
          .replace(/\s+/g, ' ')
          .trim()
      : '';

    const docFix = fixByPath.get('html') ?? fixByPath.get('html>head');
    const titleMissing = !titleText;
    const langMissing = !lang;
    items.push({
      nodePath: 'html',
      role: 'document',
      announcement: `document, ${titleMissing ? 'untitled page' : `"${titleText}"`}, ${
        langMissing ? 'language unknown' : `language ${lang}`
      }`,
      isBarrier: titleMissing || langMissing,
      relatedFixId: docFix?.id,
      verified: docFix ? docFix.verificationStatus === 'VERIFIED' : undefined,
    });
  }

  for (const node of tree.nodes) {
    if (node.isHidden) {
      continue;
    }
    if (!ANNOUNCED_ROLES.has(node.role)) {
      continue;
    }

    const relatedFix = fixByPath.get(node.nodePath);
    const hasViolation = violationPaths.has(node.nodePath);

    if (node.role === 'heading') {
      const level = node.headingLevel ?? 1;
      const spokenName = node.name || 'empty heading';
      items.push({
        nodePath: node.nodePath,
        role: `heading level ${level}`,
        announcement: `heading level ${level}, ${spokenName}`,
        isBarrier: !node.name || hasViolation,
        relatedFixId: relatedFix?.id,
        verified: relatedFix ? relatedFix.verificationStatus === 'VERIFIED' : undefined,
      });
      continue;
    }

    if (node.role === 'main landmark' || node.role === 'navigation landmark') {
      items.push({
        nodePath: node.nodePath,
        role: node.role,
        announcement: node.name ? `${node.role}, ${node.name}` : node.role,
        isBarrier: false,
        relatedFixId: relatedFix?.id,
        verified: relatedFix ? relatedFix.verificationStatus === 'VERIFIED' : undefined,
      });
      continue;
    }

    const isUnlabeled = node.name.trim() === '';
    const isGenericLink =
      node.role === 'link' && GENERIC_LINK_TEXTS.has(node.name.trim().toLowerCase());

    const announcement = isUnlabeled
      ? `${node.role}, unlabeled`
      : isGenericLink
        ? `${node.role}, "${node.name}" (vague destination)`
        : `${node.role}, ${node.name}`;

    items.push({
      nodePath: node.nodePath,
      role: node.role,
      announcement,
      isBarrier: isUnlabeled || isGenericLink || hasViolation,
      relatedFixId: relatedFix?.id,
      verified: relatedFix ? relatedFix.verificationStatus === 'VERIFIED' : undefined,
    });
  }

  return items;
}
