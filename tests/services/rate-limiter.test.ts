import { describe, expect, it } from 'vitest';
import { SlidingWindowRateLimiter } from '@/infra/rate-limiter';

describe('SlidingWindowRateLimiter (with injectable Clock)', () => {
  it('enforces maxRequests within the sliding window and recovers after window elapses', () => {
    let nowMs = 1_000_000;
    const limiter = new SlidingWindowRateLimiter({
      maxRequests: 2,
      windowMs: 10_000,
      clock: { now: () => nowMs },
    });

    expect(limiter.check('ip-1').allowed).toBe(true);
    nowMs += 2_000;
    expect(limiter.check('ip-1').allowed).toBe(true);
    nowMs += 1_000;

    const blocked = limiter.check('ip-1');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(7);

    // Independent client key is not affected
    expect(limiter.check('ip-2').allowed).toBe(true);

    // Advance past first request expiry
    nowMs += 8_000;
    expect(limiter.check('ip-1').allowed).toBe(true);
  });
});
