/**
 * SSRF-safe HTML URL fetcher (SHOULD feature).
 *
 * Enforces strict network safety before and after every redirect:
 * - Allows only http: and https: schemes
 * - Blocks localhost, .local, .internal hostnames
 * - Resolves DNS and rejects private, loopback, link-local, CGNAT, multicast,
 *   and cloud metadata (169.254.169.254) IPv4 and IPv6 addresses
 * - Re-validates every redirect hop manually (capped at maxRedirects)
 * - Enforces request timeout and streaming response size cap
 */

import { lookup } from 'node:dns/promises';
import net from 'node:net';

export interface DnsResolver {
  lookupAll(hostname: string): Promise<Array<{ address: string; family: number }>>;
}

export const nodeDnsResolver: DnsResolver = {
  lookupAll: (hostname) => lookup(hostname, { all: true }),
};

export interface FetchUrlOptions {
  timeoutMs: number;
  maxBytes: number;
  maxRedirects: number;
  dnsResolver?: DnsResolver;
  fetchImpl?: typeof fetch;
}

export interface FetchUrlResult {
  html: string;
  finalUrl: string;
  bytes: number;
}

export class SsrfBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SsrfBlockedError';
  }
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const octet = Number.parseInt(part, 10);
    if (octet < 0 || octet > 255) return null;
    value = (value << 8) | octet;
  }
  return value >>> 0;
}

function inCidr4(ipInt: number, base: string, prefixLen: number): boolean {
  const baseInt = ipv4ToInt(base);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

/**
 * Returns true if an IPv4 or IPv6 address belongs to a blocked internal,
 * loopback, private, link-local, metadata, or reserved range.
 */
export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();

  // Strip IPv6 zone index if present (e.g. fe80::1%en0)
  const cleanIp = ip.includes('%') ? ip.split('%')[0]! : ip;

  const ipVersion = net.isIP(cleanIp);
  if (ipVersion === 0) {
    return true; // Fail closed on invalid IP literals
  }

  if (ipVersion === 4) {
    const ipInt = ipv4ToInt(cleanIp);
    if (ipInt === null) return true;
    const blockedRanges: Array<[string, number]> = [
      ['0.0.0.0', 8],       // "This" network
      ['10.0.0.0', 8],      // RFC1918 private
      ['100.64.0.0', 10],   // Carrier-grade NAT
      ['127.0.0.0', 8],     // Loopback
      ['169.254.0.0', 16],  // Link-local & AWS/GCP/Azure metadata (169.254.169.254)
      ['172.16.0.0', 12],   // RFC1918 private
      ['192.0.0.0', 24],    // IETF protocol assignments
      ['192.0.2.0', 24],    // TEST-NET-1
      ['192.168.0.0', 16],  // RFC1918 private
      ['198.18.0.0', 15],   // Benchmarking
      ['224.0.0.0', 4],     // Multicast
      ['240.0.0.0', 4],     // Reserved / Broadcast
    ];
    return blockedRanges.some(([base, prefix]) => inCidr4(ipInt, base, prefix));
  }

  // IPv6 checks
  if (cleanIp === '::' || cleanIp === '::1') {
    return true;
  }

  // IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1 or ::ffff:169.254.169.254
  const v4Mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(cleanIp);
  if (v4Mapped) {
    return isBlockedIpAddress(v4Mapped[1]!);
  }
  if (cleanIp.startsWith('::ffff:')) {
    // Hex-encoded IPv4-mapped IPv6 (e.g., ::ffff:7f00:1) — fail closed
    return true;
  }

  // Unique local addresses (fc00::/7 -> fc.. or fd..), link-local (fe80::/10), multicast (ff00::/8)
  if (
    cleanIp.startsWith('fc') ||
    cleanIp.startsWith('fd') ||
    cleanIp.startsWith('fe8') ||
    cleanIp.startsWith('fe9') ||
    cleanIp.startsWith('fea') ||
    cleanIp.startsWith('feb') ||
    cleanIp.startsWith('ff')
  ) {
    return true;
  }

  return false;
}

export async function assertSafeUrl(rawUrl: string, dnsResolver: DnsResolver = nodeDnsResolver): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new SsrfBlockedError('Please enter a valid http:// or https:// URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SsrfBlockedError('Only http:// and https:// URLs are allowed.');
  }

  if (parsed.username || parsed.password) {
    throw new SsrfBlockedError('URLs containing embedded credentials are not allowed.');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new SsrfBlockedError('Localhost and internal hostnames are blocked for security.');
  }

  if (net.isIP(hostname) !== 0) {
    if (isBlockedIpAddress(hostname)) {
      throw new SsrfBlockedError('Private, loopback, and metadata IP addresses are blocked.');
    }
    return parsed;
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await dnsResolver.lookupAll(hostname);
  } catch {
    throw new SsrfBlockedError(`Could not resolve hostname "${hostname}".`);
  }

  if (addresses.length === 0) {
    throw new SsrfBlockedError(`Hostname "${hostname}" returned no IP addresses.`);
  }

  for (const record of addresses) {
    if (isBlockedIpAddress(record.address)) {
      throw new SsrfBlockedError(
        'Resolved IP address belongs to a blocked private, loopback, or metadata range.',
      );
    }
  }

  return parsed;
}

async function readLimitedText(response: Response, maxBytes: number): Promise<{ html: string; bytes: number }> {
  const contentLength = response.headers.get('content-length');
  if (contentLength) {
    const declared = Number.parseInt(contentLength, 10);
    if (!Number.isNaN(declared) && declared > maxBytes) {
      throw new SsrfBlockedError(
        `Remote page exceeds the ${Math.round(maxBytes / 1024)} KB size limit.`,
      );
    }
  }

  if (!response.body) {
    const text = await response.text();
    const bytes = Buffer.byteLength(text, 'utf8');
    if (bytes > maxBytes) {
      throw new SsrfBlockedError(
        `Remote page exceeds the ${Math.round(maxBytes / 1024)} KB size limit.`,
      );
    }
    return { html: text, bytes };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      throw new SsrfBlockedError(
        `Remote page exceeds the ${Math.round(maxBytes / 1024)} KB size limit.`,
      );
    }
    chunks.push(value);
  }

  const merged = Buffer.concat(chunks);
  return { html: merged.toString('utf8'), bytes: totalBytes };
}

export async function fetchHtmlSafely(
  rawUrl: string,
  options: FetchUrlOptions,
): Promise<FetchUrlResult> {
  const dnsResolver = options.dnsResolver ?? nodeDnsResolver;
  const fetchImpl = options.fetchImpl ?? fetch;

  let currentUrl = await assertSafeUrl(rawUrl, dnsResolver);

  for (let hop = 0; hop <= options.maxRedirects; hop++) {
    const response = await fetchImpl(currentUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(options.timeoutMs),
      headers: {
        'User-Agent': 'AccessFix-Bot/1.0 (+https://accessfix.local; accessibility-checker)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new SsrfBlockedError('Redirect response missing Location header.');
      }
      if (hop === options.maxRedirects) {
        throw new SsrfBlockedError(`Exceeded maximum redirect limit (${options.maxRedirects}).`);
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = await assertSafeUrl(nextUrl, dnsResolver);
      continue;
    }

    if (!response.ok) {
      throw new Error(`Remote server returned HTTP ${response.status}.`);
    }

    const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
    if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      throw new SsrfBlockedError(`Expected an HTML page, but received "${contentType}".`);
    }

    const { html, bytes } = await readLimitedText(response, options.maxBytes);
    return {
      html,
      finalUrl: currentUrl.toString(),
      bytes,
    };
  }

  throw new SsrfBlockedError('Too many redirects.');
}
