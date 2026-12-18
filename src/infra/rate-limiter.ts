/**
 * In-memory sliding-window rate limiter with injectable Clock interface.
 *
 * Protects expensive analyze/fetch endpoints from abuse without needing an
 * external Redis database; injectable clock makes unit testing deterministic.
 */

export interface Clock {
  now(): number;
}

export const systemClock: Clock = {
  now: () => Date.now(),
};

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly clock: Clock;

  constructor(options: { maxRequests: number; windowMs: number; clock?: Clock }) {
    this.maxRequests = options.maxRequests;
    this.windowMs = options.windowMs;
    this.clock = options.clock ?? systemClock;
  }

  check(key: string): RateLimitDecision {
    const now = this.clock.now();
    const windowStart = now - this.windowMs;

    const timestamps = (this.hits.get(key) ?? []).filter((ts) => ts > windowStart);

    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0] ?? now;
      const retryAfterMs = Math.max(1000, oldest + this.windowMs - now);
      this.hits.set(key, timestamps);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    timestamps.push(now);
    this.hits.set(key, timestamps);

    // Prevent unbounded memory growth from stale keys
    if (this.hits.size > 1000) {
      for (const [k, list] of this.hits.entries()) {
        if (list.every((ts) => ts <= windowStart)) {
          this.hits.delete(k);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - timestamps.length),
      retryAfterSeconds: 0,
    };
  }

  reset(): void {
    this.hits.clear();
  }
}
