import { describe, expect, it } from 'vitest';
import { parseColor } from '@/engine/css/colors';
import { contrastRatio, NORMAL_TEXT_CONTRAST_MIN } from '@/engine/css/contrast';
import { runEngine } from '@/engine/pipeline';
import { DEFAULT_RULES } from '@/engine/rules';

const UI_COLOR_PAIRS: Array<{ label: string; fg: string; bg: string }> = [
  { label: 'Primary body text on white', fg: '#0f172a', bg: '#ffffff' },
  { label: 'Secondary body text on white', fg: '#334155', bg: '#ffffff' },
  { label: 'Muted metadata text on slate-50', fg: '#475569', bg: '#f8fafc' },
  { label: 'Primary CTA button text on blue-700', fg: '#ffffff', bg: '#1d4ed8' },
  { label: 'Verified badge text on emerald-50', fg: '#064e3b', bg: '#ecfdf5' },
  { label: 'Verified icon/label on white', fg: '#065f46', bg: '#ffffff' },
  { label: 'Suggested badge text on amber-50', fg: '#451a03', bg: '#fffbeb' },
  { label: 'Error alert text on red-50', fg: '#7f1d1d', bg: '#fef2f2' },
  { label: 'Diff viewer text on slate-950', fg: '#f1f5f9', bg: '#020617' },
];

describe('Own-app accessibility guardrails (dogfooding)', () => {
  it('verifies every UI foreground/background palette pair meets >= 4.5:1 contrast', () => {
    for (const pair of UI_COLOR_PAIRS) {
      const fg = parseColor(pair.fg)!;
      const bg = parseColor(pair.bg)!;
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `${pair.label} (${pair.fg} on ${pair.bg})`).toBeGreaterThanOrEqual(
        NORMAL_TEXT_CONTRAST_MIN,
      );
    }
  });

  it('AccessFix shell markup passes AccessFix own engine with 0 violations', () => {
    const shellHtml = `<!doctype html>
<html lang="en">
  <head>
    <title>AccessFix — Verified Accessibility Patcher</title>
    <style>
      body { background: #f8fafc; color: #0f172a; }
      .btn { background: #1d4ed8; color: #ffffff; }
    </style>
  </head>
  <body>
    <a href="#main-content">Skip to main content</a>
    <header>
      <nav aria-label="Primary navigation">
        <a href="/">Patcher</a>
        <a href="/benchmark">Benchmark</a>
      </nav>
    </header>
    <main id="main-content">
      <h1>Find and verify accessibility fixes</h1>
      <h2>Page HTML</h2>
      <label for="html-input">Page HTML</label>
      <textarea id="html-input"></textarea>
      <button class="btn" type="button">Analyze and Fix HTML</button>
    </main>
  </body>
</html>`;

    const report = runEngine(shellHtml, { rules: DEFAULT_RULES });
    expect(report.summary.violationsFound).toBe(0);
    expect(report.summary.isIdempotent).toBe(true);
  });
});
