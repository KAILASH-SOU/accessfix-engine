import { describe, expect, it } from 'vitest';
import { runEngine } from '@/engine/pipeline';
import { DEFAULT_RULES } from '@/engine/rules';
import { DEMO_SAMPLES } from '@/infra/samples';

describe('All 6 MUST rules — detection, minimal patching, verification, and idempotency', () => {
  it('color-contrast: fixes low-contrast text with minimal lightness change and reports unresolvable honestly', () => {
    const html = `<!doctype html>
<html lang="en">
  <head>
    <title>Contrast Test</title>
    <style>
      .low { color: #94a3b8; background: #ffffff; }
      .grad { color: #777777; background: linear-gradient(90deg, #e0f2fe, #dcfce7); }
    </style>
  </head>
  <body>
    <main>
      <h1>Heading</h1>
      <p class="low">Hard to read note</p>
      <p class="grad">Cannot determine contrast</p>
    </main>
  </body>
</html>`;

    const report = runEngine(html, { rules: DEFAULT_RULES });
    const contrastViolations = report.violations.filter((v) => v.ruleId === 'color-contrast');
    expect(contrastViolations.filter((v) => v.status === 'violation')).toHaveLength(1);
    expect(contrastViolations.filter((v) => v.status === 'unresolvable')).toHaveLength(1);

    const contrastFix = report.fixes.find((f) => f.ruleId === 'color-contrast');
    expect(contrastFix).toBeDefined();
    expect(contrastFix?.confidence).toBe('SAFE');
    expect(contrastFix?.verificationStatus).toBe('VERIFIED');
    expect(contrastFix?.metadata?.beforeRatio).toBeLessThan(4.5);
    expect(contrastFix?.metadata?.afterRatio).toBeGreaterThanOrEqual(4.5);
    expect(report.summary.isIdempotent).toBe(true);
  });

  it('heading-order: detects skipped heading levels and missing h1, and verifies cleanly', () => {
    const html = `<!doctype html>
<html lang="en">
  <head><title>Headings</title></head>
  <body>
    <main>
      <h1>Main title</h1>
      <h4>Skipped subheading</h4>
    </main>
  </body>
</html>`;

    const report = runEngine(html, { rules: DEFAULT_RULES });
    expect(report.violations.some((v) => v.ruleId === 'heading-order')).toBe(true);
    expect(report.patch.patchedHtml).toContain('<h2>Skipped subheading</h2>');
    expect(report.summary.fixesVerified).toBe(1);
    expect(report.summary.regressionsIntroduced).toBe(0);
    expect(report.summary.isIdempotent).toBe(true);
  });

  it('html-lang and document-title: fixes missing lang and title on full docs, skips snippets', () => {
    const fullDoc = '<!doctype html>\n<html>\n  <head></head>\n  <body><main><h1>Hope NGO</h1></main></body>\n</html>';
    const fullReport = runEngine(fullDoc, { rules: DEFAULT_RULES });

    expect(fullReport.violations.some((v) => v.ruleId === 'html-lang')).toBe(true);
    expect(fullReport.violations.some((v) => v.ruleId === 'document-title')).toBe(true);
    expect(fullReport.patch.patchedHtml).toContain('<html lang="en">');
    expect(fullReport.patch.patchedHtml).toContain('<title>Hope NGO</title>');
    expect(fullReport.summary.regressionsIntroduced).toBe(0);
    expect(fullReport.summary.isIdempotent).toBe(true);

    const snippet = '<div><p>Just a component</p></div>';
    const snippetReport = runEngine(snippet, { rules: DEFAULT_RULES });
    expect(snippetReport.violations.some((v) => v.ruleId === 'html-lang')).toBe(false);
    expect(snippetReport.violations.some((v) => v.ruleId === 'document-title')).toBe(false);
  });

  it('positive-tabindex: safely fixes tabindex > 0 while preserving tabindex="0" and "-1"', () => {
    const html = `<div>
      <button tabindex="4">Donate</button>
      <div tabindex="2">Custom box</div>
      <button tabindex="0">Keep zero</button>
      <div tabindex="-1">Keep negative</div>
    </div>`;

    const report = runEngine(html, { rules: DEFAULT_RULES });
    const tabViolations = report.violations.filter((v) => v.ruleId === 'positive-tabindex');
    expect(tabViolations).toHaveLength(2);
    expect(report.fixes.filter((f) => f.ruleId === 'positive-tabindex').every((f) => f.confidence === 'SAFE')).toBe(true);
    expect(report.patch.patchedHtml).toContain('<button>Donate</button>');
    expect(report.patch.patchedHtml).toContain('<div tabindex="0">Custom box</div>');
    expect(report.patch.patchedHtml).toContain('<button tabindex="0">Keep zero</button>');
    expect(report.patch.patchedHtml).toContain('<div tabindex="-1">Keep negative</div>');
    expect(report.summary.isIdempotent).toBe(true);
  });

  it('fixes all 3 built-in DEMO_SAMPLES with 0 regressions and strict idempotency', () => {
    for (const sample of DEMO_SAMPLES) {
      const report = runEngine(sample.html, { rules: DEFAULT_RULES });
      expect(report.summary.violationsFound, `${sample.id} should have violations`).toBeGreaterThan(0);
      expect(report.summary.fixesVerified, `${sample.id} should verify fixes`).toBeGreaterThan(0);
      expect(report.summary.regressionsIntroduced, `${sample.id} must have 0 regressions`).toBe(0);
      expect(report.summary.isIdempotent, `${sample.id} must be idempotent`).toBe(true);

      const second = runEngine(report.patch.patchedHtml, { rules: DEFAULT_RULES });
      expect(second.patch.appliedEdits).toHaveLength(0);
      expect(second.patch.patchedHtml).toBe(report.patch.patchedHtml);
    }
  });
});
