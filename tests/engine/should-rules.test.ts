import { describe, expect, it } from 'vitest';
import { runEngine } from '@/engine/pipeline';
import { DEFAULT_RULES } from '@/engine/rules';

describe('SHOULD rules (landmark-main & generic-link-text)', () => {
  it('landmark-main wraps primary body content in <main> and verifies cleanly', () => {
    const html = `<!doctype html>
<html lang="en">
  <head><title>NGO Page</title></head>
  <body>
    <header><h1>Hope NGO</h1></header>
    <section><p>Community update.</p></section>
    <footer><p>Contact us</p></footer>
  </body>
</html>`;

    const report = runEngine(html, { rules: DEFAULT_RULES });
    expect(report.violations.some((v) => v.ruleId === 'landmark-main')).toBe(true);
    expect(report.patch.patchedHtml).toContain('<main>');
    expect(report.patch.patchedHtml).toContain('</main>');
    expect(report.summary.regressionsIntroduced).toBe(0);
    expect(report.summary.isIdempotent).toBe(true);
  });

  it('generic-link-text flags "click here" and adds a verified descriptive aria-label', () => {
    const html = '<main><p>Read our latest stats: <a href="/annual-report">click here</a>.</p></main>';
    const report = runEngine(html, { rules: DEFAULT_RULES });

    expect(report.violations.some((v) => v.ruleId === 'generic-link-text')).toBe(true);
    expect(report.patch.patchedHtml).toContain('aria-label="Read about Annual report"');
    expect(report.summary.fixesVerified).toBe(1);
    expect(report.summary.regressionsIntroduced).toBe(0);
    expect(report.summary.isIdempotent).toBe(true);
  });
});
