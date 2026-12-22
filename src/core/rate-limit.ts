export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSec: number;
}

interface Bucket {
  count: number;
  resetAtMs: number;
}

// shortcut: in-memory single-process rate limiter, upgrade to Redis/Upstash when scaling past 1 instance
export class InMemoryRateLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private lastPruneMs = 0;

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
    private readonly maxEntries = 5_000,
  ) {}

  consume(key: string, nowMs: number = Date.now()): RateLimitDecision {
    if (
      nowMs - this.lastPruneMs > this.windowMs ||
      this.buckets.size > this.maxEntries
    ) {
      this.prune(nowMs);
    }

    const existing = this.buckets.get(key);
    if (!existing || existing.resetAtMs <= nowMs) {
      const resetAtMs = nowMs + this.windowMs;
      this.buckets.set(key, { count: 1, resetAtMs });
      return {
        allowed: true,
        limit: this.maxRequests,
        remaining: Math.max(0, this.maxRequests - 1),
        resetAtMs,
        retryAfterSec: 0,
      };
    }

    if (existing.count >= this.maxRequests) {
      return {
        allowed: false,
        limit: this.maxRequests,
        remaining: 0,
        resetAtMs: existing.resetAtMs,
        retryAfterSec: Math.max(
          1,
          Math.ceil((existing.resetAtMs - nowMs) / 1000),
        ),
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - existing.count),
      resetAtMs: existing.resetAtMs,
      retryAfterSec: 0,
    };
  }

  prune(nowMs: number = Date.now()): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAtMs <= nowMs) {
        this.buckets.delete(key);
      }
    }
    this.lastPruneMs = nowMs;
  }

  clear(): void {
    this.buckets.clear();
  }
}

export const bookingRateLimiter = new InMemoryRateLimiter(30, 60_000);

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "127.0.0.1";
}
