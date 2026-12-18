import { describe, expect, it } from 'vitest';
import { runEngine } from '@/engine/pipeline';
import { imgAltRule } from '@/engine/rules/img-alt';
import { controlNameRule } from '@/engine/rules/control-name';

describe('Verification loop & idempotency (vertical slice rules)', () => {
  it('marks fixes VERIFIED only when the violation disappears with zero regressions', () => {
    const brokenHtml = [
      '<!doctype html>',
      '<html lang="en">',
      '  <head><title>Community Clinic</title></head>',
      '  <body>',
      '    <main>',
      '      <h1>Community Clinic</h1>',
      '      <img src="/images/volunteers-planting-trees.jpg">',
      '      <button><svg aria-hidden="true"></svg></button>',
      '      <input type="email" placeholder="Email address">',
      '    </main>',
      '  </body>',
      '</html>',
    ].join('\n');

    const report = runEngine(brokenHtml, {
      rules: [imgAltRule, controlNameRule],
      altTextHints: [
        {
          nodePath: 'html>body>main>img[0]',
          suggestedAlt: 'Volunteers planting trees',
          provider: 'heuristic',
        },
      ],
    });

    expect(report.summary.violationsFound).toBe(3);
    expect(report.summary.fixesApplied).toBe(3);
    expect(report.summary.fixesVerified).toBe(3);
    expect(report.summary.regressionsIntroduced).toBe(0);
    expect(report.summary.isIdempotent).toBe(true);
    expect(report.remainingViolations).toHaveLength(0);
    expect(report.fixes.every((f) => f.verificationStatus === 'VERIFIED')).toBe(true);
    expect(report.patch.patchedHtml).toContain('alt="Volunteers planting trees"');
  });

  it('is strictly idempotent when run a second time on its own patched HTML', () => {
    const brokenHtml =
      '<div><img src="clinic-banner.png"><button></button><a href="/donate"><img src="heart.svg"></a></div>';

    const first = runEngine(brokenHtml, {
      rules: [imgAltRule, controlNameRule],
    });
    const second = runEngine(first.patch.patchedHtml, {
      rules: [imgAltRule, controlNameRule],
    });

    expect(first.summary.isIdempotent).toBe(true);
    expect(second.summary.violationsFound).toBe(0);
    expect(second.summary.fixesApplied).toBe(0);
    expect(second.patch.patchedHtml).toBe(first.patch.patchedHtml);
  });
});
