/**
 * CSS color parser, sRGB <-> HSL converter, and alpha compositor.
 *
 * Parses hex (#rgb, #rgba, #rrggbb, #rrggbbaa), rgb()/rgba(), hsl()/hsla(),
 * and standard CSS named colors. Returns null for dynamic or unresolvable
 * expressions (var(), gradients, url()) so callers never guess.
 */

export interface RgbaColor {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
  a: number; // 0..1
}

export interface HslColor {
  h: number; // 0..360
  s: number; // 0..1
  l: number; // 0..1
}

const CSS_NAMED_COLORS: Record<string, string> = {
  aliceblue: '#f0f8ff',
  antiquewhite: '#faebd7',
  aqua: '#00ffff',
  aquamarine: '#7fffd4',
  azure: '#f0ffff',
  beige: '#f5f5dc',
  bisque: '#ffe4c4',
  black: '#000000',
  blanchedalmond: '#ffebcd',
  blue: '#0000ff',
  blueviolet: '#8a2be2',
  brown: '#a52a2a',
  burlywood: '#deb887',
  cadetblue: '#5f9ea0',
  chartreuse: '#7fff00',
  chocolate: '#d2691e',
  coral: '#ff7f50',
  cornflowerblue: '#6495ed',
  cornsilk: '#fff8dc',
  crimson: '#dc143c',
  cyan: '#00ffff',
  darkblue: '#00008b',
  darkcyan: '#008b8b',
  darkgoldenrod: '#b8860b',
  darkgray: '#a9a9a9',
  darkgreen: '#006400',
  darkgrey: '#a9a9a9',
  darkkhaki: '#bdb76b',
  darkmagenta: '#8b008b',
  darkolivegreen: '#556b2f',
  darkorange: '#ff8c00',
  darkorchid: '#9932cc',
  darkred: '#8b0000',
  darksalmon: '#e9967a',
  darkseagreen: '#8fbc8f',
  darkslateblue: '#483d8b',
  darkslategray: '#2f4f4f',
  darkslategrey: '#2f4f4f',
  darkturquoise: '#00ced1',
  darkviolet: '#9400d3',
  deeppink: '#ff1493',
  deepskyblue: '#00bfff',
  dimgray: '#696969',
  dimgrey: '#696969',
  dodgerblue: '#1e90ff',
  firebrick: '#b22222',
  floralwhite: '#fffaf0',
  forestgreen: '#228b22',
  fuchsia: '#ff00ff',
  gainsboro: '#dcdcdc',
  ghostwhite: '#f8f8ff',
  gold: '#ffd700',
  goldenrod: '#daa520',
  gray: '#808080',
  green: '#008000',
  greenyellow: '#adff2f',
  grey: '#808080',
  honeydew: '#f0fff0',
  hotpink: '#ff69b4',
  indianred: '#cd5c5c',
  indigo: '#4b0082',
  ivory: '#fffff0',
  khaki: '#f0e68c',
  lavender: '#e6e6fa',
  lavenderblush: '#fff0f5',
  lawngreen: '#7cfc00',
  lemonchiffon: '#fffacd',
  lightblue: '#add8e6',
  lightcoral: '#f08080',
  lightcyan: '#e0ffff',
  lightgoldenrodyellow: '#fafad2',
  lightgray: '#d3d3d3',
  lightgreen: '#90ee90',
  lightgrey: '#d3d3d3',
  lightpink: '#ffb6c1',
  lightsalmon: '#ffa07a',
  lightseagreen: '#20b2aa',
  lightskyblue: '#87cefa',
  lightslategray: '#778899',
  lightslategrey: '#778899',
  lightsteelblue: '#b0c4de',
  lightyellow: '#ffffe0',
  lime: '#00ff00',
  limegreen: '#32cd32',
  linen: '#faf0e6',
  magenta: '#ff00ff',
  maroon: '#800000',
  mediumaquamarine: '#66cdaa',
  mediumblue: '#0000cd',
  mediumorchid: '#ba55d3',
  mediumpurple: '#9370db',
  mediumseagreen: '#3cb371',
  mediumslateblue: '#7b68ee',
  mediumspringgreen: '#00fa9a',
  mediumturquoise: '#48d1cc',
  mediumvioletred: '#c71585',
  midnightblue: '#191970',
  mintcream: '#f5fffa',
  mistyrose: '#ffe4e1',
  moccasin: '#ffe4b5',
  navajowhite: '#ffdead',
  navy: '#000080',
  oldlace: '#fdf5e6',
  olive: '#808000',
  olivedrab: '#6b8e23',
  orange: '#ffa500',
  orangered: '#ff4500',
  orchid: '#da70d6',
  palegoldenrod: '#eee8aa',
  palegreen: '#98fb98',
  paleturquoise: '#afeeee',
  palevioletred: '#db7093',
  papayawhip: '#ffefd5',
  peachpuff: '#ffdab9',
  peru: '#cd853f',
  pink: '#ffc0cb',
  plum: '#dda0dd',
  powderblue: '#b0e0e6',
  purple: '#800080',
  rebeccapurple: '#663399',
  red: '#ff0000',
  rosybrown: '#bc8f8f',
  royalblue: '#4169e1',
  saddlebrown: '#8b4513',
  salmon: '#fa8072',
  sandybrown: '#f4a460',
  seagreen: '#2e8b57',
  seashell: '#fff5ee',
  sienna: '#a0522d',
  silver: '#c0c0c0',
  skyblue: '#87ceeb',
  slateblue: '#6a5acd',
  slategray: '#708090',
  slategrey: '#708090',
  snow: '#fffafa',
  springgreen: '#00ff7f',
  steelblue: '#4682b4',
  tan: '#d2b48c',
  teal: '#008080',
  thistle: '#d8bfd8',
  tomato: '#ff6347',
  turquoise: '#40e0d0',
  violet: '#ee82ee',
  wheat: '#f5deb3',
  white: '#ffffff',
  whitesmoke: '#f5f5f5',
  yellow: '#ffff00',
  yellowgreen: '#9acd32',
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function parseAlpha(token: string): number | null {
  const trimmed = token.trim();
  if (trimmed.endsWith('%')) {
    const num = Number.parseFloat(trimmed.slice(0, -1));
    if (Number.isNaN(num)) return null;
    return clamp(num / 100, 0, 1);
  }
  const num = Number.parseFloat(trimmed);
  if (Number.isNaN(num)) return null;
  return clamp(num, 0, 1);
}

function parseRgbChannel(token: string): number | null {
  const trimmed = token.trim();
  if (trimmed.endsWith('%')) {
    const num = Number.parseFloat(trimmed.slice(0, -1));
    if (Number.isNaN(num)) return null;
    return Math.round(clamp((num / 100) * 255, 0, 255));
  }
  const num = Number.parseFloat(trimmed);
  if (Number.isNaN(num)) return null;
  return Math.round(clamp(num, 0, 255));
}

function parseHex(raw: string): RgbaColor | null {
  const hex = raw.slice(1);
  if (hex.length === 3 || hex.length === 4) {
    const r = Number.parseInt(hex[0]! + hex[0]!, 16);
    const g = Number.parseInt(hex[1]! + hex[1]!, 16);
    const b = Number.parseInt(hex[2]! + hex[2]!, 16);
    const a = hex.length === 4 ? Number.parseInt(hex[3]! + hex[3]!, 16) / 255 : 1;
    if ([r, g, b, a].some((n) => Number.isNaN(n))) return null;
    return { r, g, b, a };
  }
  if (hex.length === 6 || hex.length === 8) {
    const r = Number.parseInt(hex.slice(0, 2), 16);
    const g = Number.parseInt(hex.slice(2, 4), 16);
    const b = Number.parseInt(hex.slice(4, 6), 16);
    const a = hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1;
    if ([r, g, b, a].some((n) => Number.isNaN(n))) return null;
    return { r, g, b, a };
  }
  return null;
}

function splitFuncArgs(inner: string): { parts: string[]; alphaToken?: string } {
  const slashParts = inner.split('/');
  const main = slashParts[0]?.trim() ?? '';
  const alphaFromSlash = slashParts[1]?.trim();

  const tokens = main.includes(',')
    ? main.split(',').map((t) => t.trim()).filter(Boolean)
    : main.split(/\s+/).filter(Boolean);

  if (alphaFromSlash !== undefined) {
    return { parts: tokens, alphaToken: alphaFromSlash };
  }
  if (tokens.length === 4) {
    return { parts: tokens.slice(0, 3), alphaToken: tokens[3] };
  }
  return { parts: tokens };
}

export function hslToRgb(hsl: HslColor, alpha = 1): RgbaColor {
  const h = ((hsl.h % 360) + 360) % 360;
  const s = clamp(hsl.s, 0, 1);
  const l = clamp(hsl.l, 0, 1);

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (h < 60) {
    rp = c;
    gp = x;
  } else if (h < 120) {
    rp = x;
    gp = c;
  } else if (h < 180) {
    gp = c;
    bp = x;
  } else if (h < 240) {
    gp = x;
    bp = c;
  } else if (h < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }

  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
    a: clamp(alpha, 0, 1),
  };
}

export function rgbToHsl(color: RgbaColor): HslColor {
  const r = color.r / 255;
  const g = color.g / 255;
  const b = color.b / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) / 2;

  if (delta === 0) {
    return { h: 0, s: 0, l };
  }

  const s = delta / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max === r) {
    h = 60 * (((g - b) / delta) % 6);
  } else if (max === g) {
    h = 60 * ((b - r) / delta + 2);
  } else {
    h = 60 * ((r - g) / delta + 4);
  }

  if (h < 0) h += 360;
  return { h, s, l };
}

export function parseColor(raw: string): RgbaColor | null {
  const cleaned = raw
    .replace(/\s*!important\s*$/i, '')
    .trim()
    .toLowerCase();

  if (!cleaned) {
    return null;
  }

  if (cleaned === 'transparent') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  if (cleaned.startsWith('#')) {
    return parseHex(cleaned);
  }

  const named = CSS_NAMED_COLORS[cleaned];
  if (named) {
    return parseHex(named);
  }

  const rgbMatch = /^rgba?\(([^)]+)\)$/.exec(cleaned);
  if (rgbMatch) {
    const { parts, alphaToken } = splitFuncArgs(rgbMatch[1]!);
    if (parts.length !== 3) return null;
    const r = parseRgbChannel(parts[0]!);
    const g = parseRgbChannel(parts[1]!);
    const b = parseRgbChannel(parts[2]!);
    const a = alphaToken !== undefined ? parseAlpha(alphaToken) : 1;
    if (r === null || g === null || b === null || a === null) return null;
    return { r, g, b, a };
  }

  const hslMatch = /^hsla?\(([^)]+)\)$/.exec(cleaned);
  if (hslMatch) {
    const { parts, alphaToken } = splitFuncArgs(hslMatch[1]!);
    if (parts.length !== 3) return null;

    const hRaw = parts[0]!.replace(/deg$/i, '');
    const h = Number.parseFloat(hRaw);
    if (Number.isNaN(h)) return null;

    if (!parts[1]!.endsWith('%') || !parts[2]!.endsWith('%')) return null;
    const s = Number.parseFloat(parts[1]!.slice(0, -1));
    const l = Number.parseFloat(parts[2]!.slice(0, -1));
    const a = alphaToken !== undefined ? parseAlpha(alphaToken) : 1;
    if (Number.isNaN(s) || Number.isNaN(l) || a === null) return null;

    return hslToRgb({ h, s: s / 100, l: l / 100 }, a);
  }

  return null;
}

/**
 * Porter-Duff source-over alpha compositing of foreground over opaque backdrop.
 */
export function compositeOver(fg: RgbaColor, bg: RgbaColor): RgbaColor {
  if (fg.a >= 1) {
    return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
  }
  const alpha = clamp(fg.a, 0, 1);
  const inv = 1 - alpha;
  return {
    r: Math.round(fg.r * alpha + bg.r * inv),
    g: Math.round(fg.g * alpha + bg.g * inv),
    b: Math.round(fg.b * alpha + bg.b * inv),
    a: 1,
  };
}

export function rgbToHex(color: RgbaColor): string {
  const hex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${hex(color.r)}${hex(color.g)}${hex(color.b)}`;
}
