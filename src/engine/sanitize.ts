/**
 * Preview HTML sanitizer for untrusted user input.
 *
 * Strips executable elements (<script>, <iframe>, <object>, <embed>, <base>,
 * <meta http-equiv="refresh">), inline on* event handlers, and javascript:/vbscript:
 * URLs from the preview copy rendered inside <iframe sandbox="">.
 * Never mutates the actual source patch returned to the user.
 */

const DANGEROUS_TAG_BLOCK_REGEX =
  /<\s*(script|iframe|object|embed|applet|noscript)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;

const DANGEROUS_SELF_CLOSING_REGEX =
  /<\s*(script|iframe|object|embed|applet|base)\b[^>]*\/?>/gi;

const META_REFRESH_REGEX = /<\s*meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi;

// Removes inline event handlers such as onclick="...", onload='...', onerror=alert(1)
const INLINE_EVENT_HANDLER_REGEX =
  /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

// Neutralizes javascript:, vbscript:, and data:text/html URLs in href/src/action/formaction
const DANGEROUS_URL_ATTR_REGEX =
  /\b(href|src|action|formaction|xlink:href)\s*=\s*(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html):[^"']*\2/gi;

const DANGEROUS_UNQUOTED_URL_ATTR_REGEX =
  /\b(href|src|action|formaction)\s*=\s*(?:javascript|vbscript):[^\s>]+/gi;

export function sanitizeHtmlForPreview(rawHtml: string): string {
  let clean = rawHtml;
  clean = clean.replace(DANGEROUS_TAG_BLOCK_REGEX, '');
  clean = clean.replace(DANGEROUS_SELF_CLOSING_REGEX, '');
  clean = clean.replace(META_REFRESH_REGEX, '');
  clean = clean.replace(INLINE_EVENT_HANDLER_REGEX, '');
  clean = clean.replace(DANGEROUS_URL_ATTR_REGEX, '$1=$2#$2');
  clean = clean.replace(DANGEROUS_UNQUOTED_URL_ATTR_REGEX, '$1="#"');
  return clean;
}
