/**
 * WCAG 2.x relative luminance, contrast ratio, and minimal-change lightness fixer.
 *
 * Uses binary search over HSL lightness (keeping hue and saturation fixed) in
 * both darker and lighter directions to find the smallest perceptual shift that
 * satisfies the required contrast ratio (4.5:1 normal, 3.0:1 large text).
 */

import { compositeOver, hslToRgb, rgbToHsl, type RgbaColor } from './colors';

export const NORMAL_TEXT_CONTRAST_MIN = 4.5;
export const LARGE_TEXT_CONTRAST_MIN = 3.0;

function linearizeChannel(channel8Bit: number): number {
  const s = channel8Bit / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/**
 * Computes WCAG 2.x relative luminance in [0, 1].
 */
export function relativeLuminance(color: RgbaColor): number {
  const r = linearizeChannel(color.r);
  const g = linearizeChannel(color.g);
  const b = linearizeChannel(color.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Computes WCAG contrast ratio in [1, 21].
 */
export function contrastRatio(foreground: RgbaColor, background: RgbaColor): number {
  const effectiveFg = foreground.a < 1 ? compositeOver(foreground, background) : foreground;
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export interface ClosestColorResult {
  color: RgbaColor;
  ratio: number;
  deltaLightness: number;
}

/**
 * Binary-searches HSL lightness in both darker ([0, L]) and lighter ([L, 1])
 * directions while holding hue and saturation constant, returning whichever
 * passing quantized 8-bit sRGB color is closest to the original lightness.
 */
export function findClosestPassingColor(
  foreground: RgbaColor,
  background: RgbaColor,
  requiredRatio: number,
): ClosestColorResult | null {
  const opaqueFg = foreground.a < 1 ? compositeOver(foreground, background) : foreground;
  const currentRatio = contrastRatio(opaqueFg, background);
  if (currentRatio >= requiredRatio) {
    return { color: opaqueFg, ratio: currentRatio, deltaLightness: 0 };
  }

  const baseHsl = rgbToHsl(opaqueFg);
  const candidates: ClosestColorResult[] = [];
  const ITERATIONS = 22;

  // Direction 1: Search darker [0, baseHsl.l] for the HIGHEST L that passes
  const darkest = hslToRgb({ h: baseHsl.h, s: baseHsl.s, l: 0 }, 1);
  if (contrastRatio(darkest, background) >= requiredRatio) {
    let low = 0;
    let high = baseHsl.l;
    let bestColor = darkest;
    let bestRatio = contrastRatio(darkest, background);
    let bestL = 0;

    for (let i = 0; i < ITERATIONS; i++) {
      const mid = (low + high) / 2;
      const rgb = hslToRgb({ h: baseHsl.h, s: baseHsl.s, l: mid }, 1);
      const ratio = contrastRatio(rgb, background);
      if (ratio >= requiredRatio) {
        bestColor = rgb;
        bestRatio = ratio;
        bestL = mid;
        low = mid; // try moving closer to original L
      } else {
        high = mid; // must go darker
      }
    }

    candidates.push({
      color: bestColor,
      ratio: bestRatio,
      deltaLightness: Math.abs(baseHsl.l - bestL),
    });
  }

  // Direction 2: Search lighter [baseHsl.l, 1] for the LOWEST L that passes
  const lightest = hslToRgb({ h: baseHsl.h, s: baseHsl.s, l: 1 }, 1);
  if (contrastRatio(lightest, background) >= requiredRatio) {
    let low = baseHsl.l;
    let high = 1;
    let bestColor = lightest;
    let bestRatio = contrastRatio(lightest, background);
    let bestL = 1;

    for (let i = 0; i < ITERATIONS; i++) {
      const mid = (low + high) / 2;
      const rgb = hslToRgb({ h: baseHsl.h, s: baseHsl.s, l: mid }, 1);
      const ratio = contrastRatio(rgb, background);
      if (ratio >= requiredRatio) {
        bestColor = rgb;
        bestRatio = ratio;
        bestL = mid;
        high = mid; // try moving closer to original L
      } else {
        low = mid; // must go lighter
      }
    }

    candidates.push({
      color: bestColor,
      ratio: bestRatio,
      deltaLightness: Math.abs(bestL - baseHsl.l),
    });
  }

  if (candidates.length === 0) {
    // Fallback to pure black or white if hue/saturation extremes could not reach threshold
    const black: RgbaColor = { r: 0, g: 0, b: 0, a: 1 };
    const white: RgbaColor = { r: 255, g: 255, b: 255, a: 1 };
    const rBlack = contrastRatio(black, background);
    const rWhite = contrastRatio(white, background);
    if (rBlack >= requiredRatio) {
      return { color: black, ratio: rBlack, deltaLightness: baseHsl.l };
    }
    if (rWhite >= requiredRatio) {
      return { color: white, ratio: rWhite, deltaLightness: 1 - baseHsl.l };
    }
    return null;
  }

  candidates.sort((a, b) => a.deltaLightness - b.deltaLightness);
  return candidates[0]!;
}
