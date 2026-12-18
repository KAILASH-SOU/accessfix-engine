/**
 * POST /api/fetch-url — SSRF-guarded HTML fetcher with rate limiting.
 *
 * Allows users to load a public http(s) page directly into the editor while
 * blocking localhost, private networks, link-local, and cloud metadata IPs.
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getConfig } from '@/infra/config';
import { createLogger } from '@/infra/logger';
import { SlidingWindowRateLimiter } from '@/infra/rate-limiter';
import { fetchHtmlSafely, SsrfBlockedError } from '@/infra/url-fetcher';

const FetchUrlSchema = z.object({
  url: z.string().trim().min(4, 'Please enter a valid URL.').max(2048),
});

let sharedLimiter: SlidingWindowRateLimiter | null = null;

function getLimiter(): SlidingWindowRateLimiter {
  if (!sharedLimiter) {
    const cfg = getConfig();
    sharedLimiter = new SlidingWindowRateLimiter({
      maxRequests: Math.min(15, cfg.RATE_LIMIT_MAX_REQUESTS),
      windowMs: cfg.RATE_LIMIT_WINDOW_MS,
    });
  }
  return sharedLimiter;
}

export async function POST(request: NextRequest) {
  const cfg = getConfig();
  const logger = createLogger(cfg.LOG_LEVEL);

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    request.headers.get('x-real-ip') ??
    'local';
  const limit = getLimiter().check(clientIp);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Rate limit reached. Try again in ${limit.retryAfterSeconds}s.` },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = FetchUrlSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please provide a valid URL.' }, { status: 400 });
  }

  try {
    const result = await fetchHtmlSafely(parsed.data.url, {
      timeoutMs: cfg.URL_FETCH_TIMEOUT_MS,
      maxBytes: cfg.URL_FETCH_MAX_BYTES,
      maxRedirects: cfg.URL_FETCH_MAX_REDIRECTS,
    });

    logger.info('fetch_url.succeeded', { bytes: result.bytes });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof SsrfBlockedError) {
      logger.warn('fetch_url.blocked', { reason: err.message });
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    const message = err instanceof Error ? err.message : 'Unable to fetch remote page.';
    logger.warn('fetch_url.failed', { reason: message });
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
