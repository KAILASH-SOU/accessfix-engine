import { describe, expect, it } from 'vitest';
import {
  compositeOver,
  parseColor,
  rgbToHex,
  rgbToHsl,
} from '@/engine/css/colors';
import {
  contrastRatio,
  findClosestPassingColor,
  relativeLuminance,
} from '@/engine/css/contrast';
import { buildCssIndex, resolveElementColors } from '@/engine/css/resolver';
import { parseHtmlDocument } from '@/engine/parse';

describe('CSS color parsing (hex, rgb/rgba, hsl/hsla, named)', () => {
  it('parses short hex, full hex, and hex with alpha', () => {
    expect(parseColor('#fff')).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseColor('#0f172a')).toEqual({ r: 15, g: 23, b: 42, a: 1 });
    const withAlpha = parseColor('#00000080');
    expect(withAlpha?.r).toBe(0);
    expect(withAlpha?.a).toBeCloseTo(128 / 255, 2);
  });

  it('parses rgb(), rgba(), hsl(), hsla(), and named colors', () => {
    expect(parseColor('rgb(10, 20, 30)')).toEqual({ r: 10, g: 20, b: 30, a: 1 });
    expect(parseColor('rgba(255, 0, 0, 0.5)')).toEqual({ r: 255, g: 0, b: 0, a: 0.5 });
    expect(parseColor('hsl(0, 100%, 50%)')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseColor('hsla(120, 100%, 25%, 0.5)')).toEqual({ r: 0, g: 128, b: 0, a: 0.5 });
    expect(parseColor('rebeccapurple')).toEqual({ r: 102, g: 51, b: 153, a: 1 });
    expect(parseColor('transparent')).toEqual({ r: 0, g: 0, b: 0, a: 0 });
  });

  it('returns null for unresolvable CSS expressions (never guesses)', () => {
    expect(parseColor('var(--muted-text)')).toBeNull();
    expect(parseColor('linear-gradient(90deg, #fff, #000)')).toBeNull();
    expect(parseColor('url(/bg.png)')).toBeNull();
  });

  it('alpha-composites semi-transparent colors cleanly over a backdrop', () => {
    const fg = { r: 0, g: 0, b: 0, a: 0.5 };
    const bg = { r: 255, g: 255, b: 255, a: 1 };
    const blended = compositeOver(fg, bg);
    expect(blended.r).toBe(128);
    expect(blended.g).toBe(128);
    expect(blended.b).toBe(128);
    expect(blended.a).toBe(1);
  });
});

describe('WCAG relative luminance, contrast ratio, and binary-search lightness fix', () => {
  it('computes textbook WCAG contrast ratios accurately', () => {
    const black = { r: 0, g: 0, b: 0, a: 1 };
    const white = { r: 255, g: 255, b: 255, a: 1 };
    expect(relativeLuminance(black)).toBeCloseTo(0, 4);
    expect(relativeLuminance(white)).toBeCloseTo(1, 4);
    expect(contrastRatio(black, white)).toBeCloseTo(21, 2);

    const gray76 = parseColor('#767676')!;
    expect(contrastRatio(gray76, white)).toBeGreaterThanOrEqual(4.5);

    const gray77 = parseColor('#777777')!;
    expect(contrastRatio(gray77, white)).toBeLessThan(4.5);
  });

  it('finds the closest passing color by adjusting lightness while preserving hue', () => {
    const mutedBlue = parseColor('#7ea6e0')!; // low contrast on white
    const white = parseColor('#ffffff')!;
    const beforeHsl = rgbToHsl(mutedBlue);

    const fixed = findClosestPassingColor(mutedBlue, white, 4.5);
    expect(fixed).not.toBeNull();
    expect(fixed!.ratio).toBeGreaterThanOrEqual(4.5);
    expect(fixed!.ratio).toBeLessThan(5.2); // minimal change, not jumping straight to #000000

    const afterHsl = rgbToHsl(fixed!.color);
    // Hue stays preserved within rounding tolerance
    expect(Math.abs(afterHsl.h - beforeHsl.h)).toBeLessThan(4);
    expect(rgbToHex(fixed!.color)).not.toBe('#000000');
  });

  it('lightens dark text on a dark background to reach 4.5:1 minimally', () => {
    const darkSlate = parseColor('#334155')!;
    const navyBg = parseColor('#0f172a')!;

    const fixed = findClosestPassingColor(darkSlate, navyBg, 4.5);
    expect(fixed).not.toBeNull();
    expect(fixed!.ratio).toBeGreaterThanOrEqual(4.5);
    expect(fixed!.ratio).toBeLessThan(5.5);
  });
});

describe('CSS resolver (<style> selectors, specificity, inline styles, inheritance)', () => {
  it('resolves tag, class, id specificity, inline override, and ancestor inheritance', () => {
    const html = `<!doctype html>
      <html>
        <head>
          <style>
            body { background-color: #0f172a; color: #e2e8f0; }
            p { color: #94a3b8; }
            .card { background: #ffffff; }
            .muted { color: #a1a1aa; }
            #hero-note { color: #cbd5e1; }
          </style>
        </head>
        <body>
          <div class="card">
            <p class="muted" id="hero-note">Specificity wins</p>
            <p class="muted" style="color: #111111">Inline wins</p>
          </div>
        </body>
      </html>`;

    const doc = parseHtmlDocument(html);
    const cssIndex = buildCssIndex(doc);
    const paragraphs = doc.elements.filter((e) => e.tagName === 'p');

    const first = resolveElementColors(paragraphs[0]!, cssIndex);
    expect(first.status).toBe('resolved');
    if (first.status === 'resolved') {
      expect(rgbToHex(first.foreground)).toBe('#cbd5e1');
      expect(rgbToHex(first.background)).toBe('#ffffff');
    }

    const second = resolveElementColors(paragraphs[1]!, cssIndex);
    expect(second.status).toBe('resolved');
    if (second.status === 'resolved') {
      expect(rgbToHex(second.foreground)).toBe('#111111');
      expect(rgbToHex(second.background)).toBe('#ffffff');
    }
  });

  it('returns unresolvable when background uses gradient, url(), or CSS variable', () => {
    const html = `<style>
      .grad { background: linear-gradient(90deg, #fff, #000); color: #777; }
      .var-text { color: var(--brand-muted); }
    </style>
    <p class="grad">Gradient text</p>
    <p class="var-text">CSS var text</p>`;

    const doc = parseHtmlDocument(html);
    const cssIndex = buildCssIndex(doc);
    const paragraphs = doc.elements.filter((e) => e.tagName === 'p');

    const grad = resolveElementColors(paragraphs[0]!, cssIndex);
    expect(grad.status).toBe('unresolvable');

    const varText = resolveElementColors(paragraphs[1]!, cssIndex);
    expect(varText.status).toBe('unresolvable');
  });
});
