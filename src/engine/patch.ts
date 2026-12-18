/**
 * Minimal exact-offset source patcher with deterministic conflict resolution.
 *
 * Applies parse5-offset text edits from highest offset to lowest so every
 * unrelated line stays byte-identical. Cleanly merges compatible same-tag
 * attribute insertions and same-attribute inline style updates, while rejecting
 * irreconcilable overlaps explicitly as skippedEdits rather than corrupting HTML.
 */

import type { Patch, PlannedFix, SkippedEdit, TextEdit } from './types';

export interface ApplyPatchesResult {
  patch: Patch;
  appliedFixIds: Set<string>;
  skippedFixIds: Set<string>;
}

interface ConcreteEdit {
  startOffset: number;
  endOffset: number;
  replacement: string;
}

interface FixWithPriority {
  fix: PlannedFix;
  originalIndex: number;
  priority: number; // lower number = higher priority (SAFE before SUGGESTED)
}

function spansOverlap(a: { startOffset: number; endOffset: number }, b: { startOffset: number; endOffset: number }): boolean {
  // Zero-width insertions at identical offset are handled by merge logic, not treated as range overlap unless incompatible
  if (a.startOffset === a.endOffset && b.startOffset === b.endOffset) {
    return a.startOffset === b.startOffset;
  }
  if (a.startOffset === a.endOffset) {
    return a.startOffset > b.startOffset && a.startOffset < b.endOffset;
  }
  if (b.startOffset === b.endOffset) {
    return b.startOffset > a.startOffset && b.startOffset < a.endOffset;
  }
  return a.startOffset < b.endOffset && b.startOffset < a.endOffset;
}

function parseInlineDeclarations(styleAttrSlice: string): { quote: string; decls: Map<string, string> } {
  const eqIndex = styleAttrSlice.indexOf('=');
  const rawValue = eqIndex >= 0 ? styleAttrSlice.slice(eqIndex + 1).trim() : '';
  let quote = '"';
  let inner = rawValue;
  if (rawValue.startsWith('"') && rawValue.endsWith('"')) {
    quote = '"';
    inner = rawValue.slice(1, -1);
  } else if (rawValue.startsWith("'") && rawValue.endsWith("'")) {
    quote = "'";
    inner = rawValue.slice(1, -1);
  }

  const decls = new Map<string, string>();
  for (const part of inner.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(':');
    if (colon <= 0) continue;
    const prop = trimmed.slice(0, colon).trim().toLowerCase();
    const val = trimmed.slice(colon + 1).trim();
    if (prop && val) {
      decls.set(prop, val);
    }
  }
  return { quote, decls };
}

function serializeStyleAttr(quote: string, decls: Map<string, string>): string {
  const body = Array.from(decls.entries())
    .map(([k, v]) => `${k}: ${v}`)
    .join('; ');
  return `style=${quote}${body}${quote}`;
}

/**
 * Generates a clean, minimal line-level diff between originalHtml and patchedHtml.
 */
export function buildUnifiedDiff(originalHtml: string, patchedHtml: string): {
  unifiedDiff: string;
  changedLinesCount: number;
} {
  if (originalHtml === patchedHtml) {
    return { unifiedDiff: '', changedLinesCount: 0 };
  }

  const oldLines = originalHtml.split('\n');
  const newLines = patchedHtml.split('\n');

  // Simple LCS-based diff for clean hunks without external dependencies
  const m = oldLines.length;
  const n = newLines.length;

  // Guard memory for very large files by falling back to line-aligned diff above 1500 lines
  if (m * n > 2_250_000) {
    const out: string[] = ['--- before.html', '+++ after.html'];
    let changed = 0;
    const maxLen = Math.max(m, n);
    for (let i = 0; i < maxLen; i++) {
      const a = oldLines[i];
      const b = newLines[i];
      if (a === b) continue;
      changed += 1;
      out.push(`@@ -${i + 1},1 +${i + 1},1 @@`);
      if (a !== undefined) out.push(`-${a}`);
      if (b !== undefined) out.push(`+${b}`);
    }
    return { unifiedDiff: out.join('\n'), changedLinesCount: changed };
  }

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i]!;
    const nextRow = dp[i + 1]!;
    for (let j = n - 1; j >= 0; j--) {
      if (oldLines[i] === newLines[j]) {
        row[j] = (nextRow[j + 1] ?? 0) + 1;
      } else {
        row[j] = Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0);
      }
    }
  }

  type DiffOp = { type: 'equal' | 'del' | 'add'; line: string; oldLineNum: number; newLineNum: number };
  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (oldLines[i] === newLines[j]) {
      ops.push({ type: 'equal', line: oldLines[i]!, oldLineNum: i + 1, newLineNum: j + 1 });
      i += 1;
      j += 1;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      ops.push({ type: 'del', line: oldLines[i]!, oldLineNum: i + 1, newLineNum: j + 1 });
      i += 1;
    } else {
      ops.push({ type: 'add', line: newLines[j]!, oldLineNum: i + 1, newLineNum: j + 1 });
      j += 1;
    }
  }
  while (i < m) {
    ops.push({ type: 'del', line: oldLines[i]!, oldLineNum: i + 1, newLineNum: j + 1 });
    i += 1;
  }
  while (j < n) {
    ops.push({ type: 'add', line: newLines[j]!, oldLineNum: i + 1, newLineNum: j + 1 });
    j += 1;
  }

  const changedIndices = new Set<number>();
  let changedLinesCount = 0;
  for (let idx = 0; idx < ops.length; idx++) {
    if (ops[idx]!.type !== 'equal') {
      changedIndices.add(idx);
      if (ops[idx]!.type === 'add') {
        changedLinesCount += 1;
      }
    }
  }
  // If changes were pure deletions (e.g. removing tabindex), count those too
  if (changedLinesCount === 0 && changedIndices.size > 0) {
    changedLinesCount = changedIndices.size;
  }

  const CONTEXT = 2;
  const output: string[] = ['--- before.html', '+++ after.html'];

  let cursor = 0;
  while (cursor < ops.length) {
    if (!changedIndices.has(cursor)) {
      cursor += 1;
      continue;
    }
    const start = Math.max(0, cursor - CONTEXT);
    let end = cursor;
    while (end < ops.length) {
      let nextChange = -1;
      for (let look = end + 1; look <= Math.min(ops.length - 1, end + CONTEXT * 2); look++) {
        if (changedIndices.has(look)) {
          nextChange = look;
          break;
        }
      }
      if (nextChange !== -1) {
        end = nextChange;
      } else {
        end = Math.min(ops.length - 1, end + CONTEXT);
        break;
      }
    }

    const slice = ops.slice(start, end + 1);
    const oldStart = slice[0]?.oldLineNum ?? 1;
    const newStart = slice[0]?.newLineNum ?? 1;
    const oldCount = slice.filter((op) => op.type !== 'add').length;
    const newCount = slice.filter((op) => op.type !== 'del').length;

    output.push(`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`);
    for (const op of slice) {
      if (op.type === 'equal') output.push(` ${op.line}`);
      else if (op.type === 'del') output.push(`-${op.line}`);
      else output.push(`+${op.line}`);
    }

    cursor = end + 1;
  }

  return { unifiedDiff: output.join('\n'), changedLinesCount };
}

export function applyPatches(originalHtml: string, plannedFixes: PlannedFix[]): ApplyPatchesResult {
  const ordered: FixWithPriority[] = plannedFixes
    .map((fix, originalIndex) => ({
      fix,
      originalIndex,
      priority: fix.confidence === 'SAFE' ? 0 : 1,
    }))
    .sort((a, b) => a.priority - b.priority || a.originalIndex - b.originalIndex);

  const appliedFixIds = new Set<string>();
  const skippedFixIds = new Set<string>();
  const skippedEdits: SkippedEdit[] = [];
  const appliedEdits: TextEdit[] = [];

  // Accepted non-merged edits (range edits & non-attr insertions)
  const acceptedSpans: Array<{ edit: TextEdit; fixId: string }> = [];
  // Mergeable attribute insertions keyed by `${startOffset}:${targetNodePath}`
  const mergedAttrInsertions = new Map<
    string,
    { offset: number; attrs: Map<string, { snippet: string; fixId: string }> }
  >();
  // Mergeable inline style updates keyed by `${startOffset}:${endOffset}`
  const mergedStyleUpdates = new Map<
    string,
    { startOffset: number; endOffset: number; props: Map<string, { value: string; fixId: string }> }
  >();

  for (const item of ordered) {
    const { fix } = item;
    if (fix.edits.length === 0) {
      continue;
    }

    let conflictReason: string | null = null;

    // Validate every edit in the fix atomically before committing any of them
    for (const edit of fix.edits) {
      if (
        edit.startOffset < 0 ||
        edit.endOffset < edit.startOffset ||
        edit.endOffset > originalHtml.length
      ) {
        conflictReason = 'Edit offsets are out of bounds for source HTML';
        break;
      }

      if (edit.kind === 'insert-attr' && edit.startOffset === edit.endOffset && edit.attrName) {
        // Check against existing range edits
        const hitRange = acceptedSpans.find((acc) => spansOverlap(edit, acc.edit));
        if (hitRange) {
          conflictReason = `Overlaps with higher-priority fix ${hitRange.fixId}`;
          break;
        }
        const key = `${edit.startOffset}:${edit.targetNodePath}`;
        const existingGroup = mergedAttrInsertions.get(key);
        const existingAttr = existingGroup?.attrs.get(edit.attrName.toLowerCase());
        if (existingAttr) {
          conflictReason = `Duplicate attribute "${edit.attrName}" already set by ${existingAttr.fixId}`;
          break;
        }
        continue;
      }

      if (edit.kind === 'update-style' && edit.styleProperty && edit.styleValue) {
        const key = `${edit.startOffset}:${edit.endOffset}`;
        const hitDifferentSpan = acceptedSpans.find(
          (acc) =>
            spansOverlap(edit, acc.edit) &&
            !(acc.edit.startOffset === edit.startOffset && acc.edit.endOffset === edit.endOffset),
        );
        if (hitDifferentSpan) {
          conflictReason = `Overlaps with higher-priority fix ${hitDifferentSpan.fixId}`;
          break;
        }
        const existingStyle = mergedStyleUpdates.get(key);
        const existingProp = existingStyle?.props.get(edit.styleProperty.toLowerCase());
        if (existingProp) {
          conflictReason = `Style property "${edit.styleProperty}" already updated by ${existingProp.fixId}`;
          break;
        }
        continue;
      }

      // General edit: check against accepted spans, merged insertions, and merged styles
      const hitSpan = acceptedSpans.find((acc) => spansOverlap(edit, acc.edit));
      if (hitSpan) {
        conflictReason = `Overlaps with higher-priority fix ${hitSpan.fixId}`;
        break;
      }
      for (const group of mergedAttrInsertions.values()) {
        if (spansOverlap(edit, { startOffset: group.offset, endOffset: group.offset })) {
          conflictReason = 'Overlaps with an accepted attribute insertion on the same tag';
          break;
        }
      }
      if (conflictReason) break;

      for (const styleGroup of mergedStyleUpdates.values()) {
        if (spansOverlap(edit, styleGroup)) {
          conflictReason = 'Overlaps with an accepted style update';
          break;
        }
      }
      if (conflictReason) break;
    }

    if (conflictReason) {
      skippedFixIds.add(fix.id);
      skippedEdits.push({ fixId: fix.id, reason: conflictReason });
      continue;
    }

    // Commit all edits of this fix
    appliedFixIds.add(fix.id);
    for (const edit of fix.edits) {
      appliedEdits.push(edit);

      if (edit.kind === 'insert-attr' && edit.startOffset === edit.endOffset && edit.attrName) {
        const key = `${edit.startOffset}:${edit.targetNodePath}`;
        let group = mergedAttrInsertions.get(key);
        if (!group) {
          group = { offset: edit.startOffset, attrs: new Map() };
          mergedAttrInsertions.set(key, group);
        }
        const snippet = (edit.attrSnippet ?? edit.replacement).trim();
        group.attrs.set(edit.attrName.toLowerCase(), { snippet, fixId: fix.id });
        continue;
      }

      if (edit.kind === 'update-style' && edit.styleProperty && edit.styleValue) {
        const key = `${edit.startOffset}:${edit.endOffset}`;
        let group = mergedStyleUpdates.get(key);
        if (!group) {
          group = { startOffset: edit.startOffset, endOffset: edit.endOffset, props: new Map() };
          mergedStyleUpdates.set(key, group);
        }
        group.props.set(edit.styleProperty.toLowerCase(), {
          value: edit.styleValue,
          fixId: fix.id,
        });
        continue;
      }

      acceptedSpans.push({ edit, fixId: fix.id });
    }
  }

  // Materialize final concrete edits
  const concreteEdits: ConcreteEdit[] = [];

  for (const acc of acceptedSpans) {
    concreteEdits.push({
      startOffset: acc.edit.startOffset,
      endOffset: acc.edit.endOffset,
      replacement: acc.edit.replacement,
    });
  }

  for (const group of mergedAttrInsertions.values()) {
    const combined = Array.from(group.attrs.values())
      .map((entry) => entry.snippet)
      .join(' ');
    concreteEdits.push({
      startOffset: group.offset,
      endOffset: group.offset,
      replacement: ` ${combined}`,
    });
  }

  for (const group of mergedStyleUpdates.values()) {
    const existingSlice = originalHtml.slice(group.startOffset, group.endOffset);
    const { quote, decls } = parseInlineDeclarations(existingSlice);
    for (const [prop, entry] of group.props.entries()) {
      decls.set(prop, entry.value);
    }
    concreteEdits.push({
      startOffset: group.startOffset,
      endOffset: group.endOffset,
      replacement: serializeStyleAttr(quote, decls),
    });
  }

  // Apply strictly from highest offset to lowest so earlier offsets remain exact
  concreteEdits.sort((a, b) => b.startOffset - a.startOffset || b.endOffset - a.endOffset);

  let patchedHtml = originalHtml;
  for (const edit of concreteEdits) {
    patchedHtml =
      patchedHtml.slice(0, edit.startOffset) + edit.replacement + patchedHtml.slice(edit.endOffset);
  }

  const { unifiedDiff, changedLinesCount } = buildUnifiedDiff(originalHtml, patchedHtml);

  return {
    patch: {
      originalHtml,
      patchedHtml,
      appliedEdits,
      skippedEdits,
      unifiedDiff,
      changedLinesCount,
    },
    appliedFixIds,
    skippedFixIds,
  };
}
