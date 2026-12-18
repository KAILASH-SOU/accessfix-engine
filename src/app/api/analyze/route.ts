/**
 * POST /api/analyze — Validates submitted HTML, enforces size and rate limits,
 * runs FixService, and returns the verified Report without storing or logging user HTML.
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { CachedDemoAltTextProvider } from '@/infra/cached-demo-alt-text';
import { getConfig } from '@/infra/config';
import { HeuristicAltTextProvider } from '@/infra/heuristic-alt-text';
import { createLogger } from '@/infra/logger';
import { SlidingWindowRateLimiter } from '@/infra/rate-limiter';
import { FixService } from '@/services/fix-service';

const AnalyzeRequestSchema = z.object({
  html: z.string().min(1, 'Please paste some HTML to analyze.'),
  applySuggested: z.boolean().optional().default(true),
});

let sharedRateLimiter: SlidingWindowRateLimiter | null = null;

function getRateLimiter(): SlidingWindowRateLimiter {
  if (!sharedRateLimiter) {
    const cfg = getConfig();
    sharedRateLimiter = new SlidingWindowRateLimiter({
      maxRequests: cfg.RATE_LIMIT_MAX_REQUESTS,
      windowMs: cfg.RATE_LIMIT_WINDOW_MS,
    });
  }
  return sharedRateLimiter;
}

function getClientKey(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown';
  }
  return request.headers.get('x-real-ip') ?? 'local';
}

export async function POST(request: NextRequest) {
  const config = getConfig();
  const logger = createLogger(config.LOG_LEVEL);

  const clientKey = getClientKey(request);
  const limit = getRateLimiter().check(clientKey);
  if (!limit.allowed) {
    logger.warn('analyze.rate_limited', { retryAfterSeconds: limit.retryAfterSeconds });
    return NextResponse.json(
      {
        error: `Too many requests. Please try again in ${limit.retryAfterSeconds} seconds.`,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(limit.retryAfterSeconds) },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = AnalyzeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Validation failed.',
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const byteLength = Buffer.byteLength(parsed.data.html, 'utf8');
  if (byteLength > config.MAX_HTML_BYTES) {
    logger.warn('analyze.payload_too_large', {
      byteLength,
      maxBytes: config.MAX_HTML_BYTES,
    });
    return NextResponse.json(
      {
        error: `HTML input exceeds the ${Math.round(config.MAX_HTML_BYTES / 1024)} KB limit.`,
      },
      { status: 413 },
    );
  }

  const altTextProvider = config.DEMO_MODE
    ? new CachedDemoAltTextProvider()
    : new HeuristicAltTextProvider();

  const fixService = new FixService({ altTextProvider });

  try {
    const report = await fixService.analyzeAndFix(parsed.data.html, {
      applySuggested: parsed.data.applySuggested,
    });

    // Privacy guarantee: log only aggregate counts & timing, NEVER user HTML
    logger.info('analyze.completed', {
      inputBytes: byteLength,
      violationsFound: report.summary.violationsFound,
      fixesVerified: report.summary.fixesVerified,
      regressions: report.summary.regressionsIntroduced,
      durationMs: report.summary.durationMs,
    });

    return NextResponse.json(report, { status: 200 });
  } catch (err) {
    logger.error('analyze.failed', {
      errorName: err instanceof Error ? err.name : 'UnknownError',
    });
    return NextResponse.json(
      { error: 'Unable to analyze this HTML document. Please verify the input and try again.' },
      { status: 500 },
    );
  }
}
