import { describe, expect, it } from 'vitest';
import { applyPatches } from '@/engine/patch';
import type { PlannedFix } from '@/engine/types';

describe('applyPatches (minimal exact-offset source patching)', () => {
  it('keeps all unrelated lines byte-identical when inserting an attribute', () => {
    const html = [
      '<!doctype html>',
      '<html lang="en">',
      '  <body>',
      '    <!-- Preserve exact comments & indentation -->',
      '    <img src="/hero.jpg">',
      '    <p>Untouched   spacing   line.</p>',
      '  </body>',
      '</html>',
    ].join('\n');

    const imgEnd = html.indexOf('>', html.indexOf('<img'));
    const fixes: PlannedFix[] = [
      {
        id: 'fix-1',
        violationId: 'v-1',
        ruleId: 'img-alt',
        confidence: 'SUGGESTED',
        description: 'Add alt text',
        rationale: 'Derived from filename',
        edits: [
          {
            startOffset: imgEnd,
            endOffset: imgEnd,
            replacement: ' alt="Hero"',
            kind: 'insert-attr',
            targetNodePath: 'html>body>img[0]',
            attrName: 'alt',
            attrSnippet: 'alt="Hero"',
          },
        ],
      },
    ];

    const result = applyPatches(html, fixes);
    const origLines = html.split('\n');
    const patchedLines = result.patch.patchedHtml.split('\n');

    expect(patchedLines.length).toBe(origLines.length);
    expect(patchedLines[0]).toBe(origLines[0]);
    expect(patchedLines[1]).toBe(origLines[1]);
    expect(patchedLines[2]).toBe(origLines[2]);
    expect(patchedLines[3]).toBe(origLines[3]);
    expect(patchedLines[4]).toBe('    <img src="/hero.jpg" alt="Hero">');
    expect(patchedLines[5]).toBe(origLines[5]);
    expect(patchedLines[6]).toBe(origLines[6]);
    expect(patchedLines[7]).toBe(origLines[7]);
    expect(result.patch.changedLinesCount).toBe(1);
    expect(result.patch.unifiedDiff).toContain('-    <img src="/hero.jpg">');
    expect(result.patch.unifiedDiff).toContain('+    <img src="/hero.jpg" alt="Hero">');
  });

  it('merges multiple attribute insertions targeting the same tag offset cleanly', () => {
    const html = '<button><svg></svg></button>';
    const insertAt = html.indexOf('>');

    const fixes: PlannedFix[] = [
      {
        id: 'fix-a',
        violationId: 'v-a',
        ruleId: 'control-name',
        confidence: 'SUGGESTED',
        description: 'Add aria-label',
        rationale: 'Button needs label',
        edits: [
          {
            startOffset: insertAt,
            endOffset: insertAt,
            replacement: ' aria-label="Submit"',
            kind: 'insert-attr',
            targetNodePath: 'body>button[0]',
            attrName: 'aria-label',
            attrSnippet: 'aria-label="Submit"',
          },
        ],
      },
      {
        id: 'fix-b',
        violationId: 'v-b',
        ruleId: 'color-contrast',
        confidence: 'SAFE',
        description: 'Add inline style contrast fix',
        rationale: 'Increase contrast',
        edits: [
          {
            startOffset: insertAt,
            endOffset: insertAt,
            replacement: ' style="color: #111111"',
            kind: 'insert-attr',
            targetNodePath: 'body>button[0]',
            attrName: 'style',
            attrSnippet: 'style="color: #111111"',
          },
        ],
      },
    ];

    const result = applyPatches(html, fixes);
    expect(result.patch.skippedEdits).toHaveLength(0);
    expect(result.patch.patchedHtml).toBe(
      '<button style="color: #111111" aria-label="Submit"><svg></svg></button>',
    );
  });

  it('detects and reports irreconcilable overlapping edits instead of corrupting output', () => {
    const html = '<h4 class="sub">Title</h4>';
    const fixes: PlannedFix[] = [
      {
        id: 'fix-safe',
        violationId: 'v-1',
        ruleId: 'heading-order',
        confidence: 'SAFE',
        description: 'Replace opening tag',
        rationale: 'Fix heading level',
        edits: [
          {
            startOffset: 0,
            endOffset: 16,
            replacement: '<h2 class="sub">',
            kind: 'replace-tag',
            targetNodePath: 'body>h4[0]',
          },
        ],
      },
      {
        id: 'fix-conflict',
        violationId: 'v-2',
        ruleId: 'color-contrast',
        confidence: 'SUGGESTED',
        description: 'Overlapping edit on same span',
        rationale: 'Conflict test',
        edits: [
          {
            startOffset: 4,
            endOffset: 15,
            replacement: 'style="color:#000"',
            kind: 'replace-attr',
            targetNodePath: 'body>h4[0]',
          },
        ],
      },
    ];

    const result = applyPatches(html, fixes);
    expect(result.patch.patchedHtml).toBe('<h2 class="sub">Title</h4>');
    expect(result.skippedFixIds.has('fix-conflict')).toBe(true);
    expect(result.patch.skippedEdits).toHaveLength(1);
    expect(result.patch.skippedEdits[0]?.fixId).toBe('fix-conflict');
  });
});
