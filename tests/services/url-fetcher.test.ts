import { describe, expect, it } from 'vitest';
import {
  assertSafeUrl,
  fetchHtmlSafely,
  isBlockedIpAddress,
  SsrfBlockedError,
  type DnsResolver,
} from '@/infra/url-fetcher';

describe('SSRF-safe URL fetcher guardrails', () => {
  it('blocks loopback, private, link-local, cloud metadata, and IPv6 internal IPs', () => {
    expect(isBlockedIpAddress('127.0.0.1')).toBe(true);
    expect(isBlockedIpAddress('10.0.0.5')).toBe(true);
    expect(isBlockedIpAddress('172.16.4.1')).toBe(true);
    expect(isBlockedIpAddress('192.168.1.10')).toBe(true);
    expect(isBlockedIpAddress('169.254.169.254')).toBe(true);
    expect(isBlockedIpAddress('::1')).toBe(true);
    expect(isBlockedIpAddress('fc00::1')).toBe(true);
    expect(isBlockedIpAddress('fe80::1')).toBe(true);
    expect(isBlockedIpAddress('::ffff:127.0.0.1')).toBe(true);

    // Public IPs are allowed
    expect(isBlockedIpAddress('93.184.216.34')).toBe(false);
    expect(isBlockedIpAddress('1.1.1.1')).toBe(false);
  });

  it('rejects non-http schemes, localhost, and DNS resolving to private IPs', async () => {
    const fakeDns: DnsResolver = {
      lookupAll: async (host) => {
        if (host === 'evil-rebind.example') {
          return [{ address: '169.254.169.254', family: 4 }];
        }
        return [{ address: '93.184.216.34', family: 4 }];
      },
    };

    await expect(assertSafeUrl('file:///etc/passwd', fakeDns)).rejects.toThrow(SsrfBlockedError);
    await expect(assertSafeUrl('http://localhost:3000/api/health', fakeDns)).rejects.toThrow(
      SsrfBlockedError,
    );
    await expect(assertSafeUrl('http://169.254.169.254/latest/meta-data', fakeDns)).rejects.toThrow(
      SsrfBlockedError,
    );
    await expect(assertSafeUrl('https://evil-rebind.example/page', fakeDns)).rejects.toThrow(
      SsrfBlockedError,
    );

    const safe = await assertSafeUrl('https://example.com', fakeDns);
    expect(safe.hostname).toBe('example.com');
  });

  it('re-checks redirect targets and blocks redirect to localhost/metadata IP', async () => {
    const fakeDns: DnsResolver = {
      lookupAll: async () => [{ address: '93.184.216.34', family: 4 }],
    };

    const fakeFetch: typeof fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: 'http://169.254.169.254/latest/meta-data/' },
      });

    await expect(
      fetchHtmlSafely('https://public.example/start', {
        timeoutMs: 2000,
        maxBytes: 10000,
        maxRedirects: 3,
        dnsResolver: fakeDns,
        fetchImpl: fakeFetch,
      }),
    ).rejects.toThrow(SsrfBlockedError);
  });

  it('enforces maxBytes limit and returns valid HTML on safe public pages', async () => {
    const fakeDns: DnsResolver = {
      lookupAll: async () => [{ address: '93.184.216.34', family: 4 }],
    };

    const okFetch: typeof fetch = async () =>
      new Response('<!doctype html><html lang="en"><body><h1>Hi</h1></body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });

    const result = await fetchHtmlSafely('https://example.com', {
      timeoutMs: 2000,
      maxBytes: 10_000,
      maxRedirects: 3,
      dnsResolver: fakeDns,
      fetchImpl: okFetch,
    });
    expect(result.html).toContain('<h1>Hi</h1>');

    const hugeFetch: typeof fetch = async () =>
      new Response('x'.repeat(2000), {
        status: 200,
        headers: { 'content-type': 'text/html', 'content-length': '2000' },
      });

    await expect(
      fetchHtmlSafely('https://example.com/big', {
        timeoutMs: 2000,
        maxBytes: 500,
        maxRedirects: 3,
        dnsResolver: fakeDns,
        fetchImpl: hugeFetch,
      }),
    ).rejects.toThrow(SsrfBlockedError);
  });
});
