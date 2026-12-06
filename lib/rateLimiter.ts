export interface RateLimiter {
  /** Returns true if the call is allowed and records it; false if over the limit. */
  tryConsume(key: string, now?: number): boolean;
}

/**
 * Sliding-window limiter kept in memory. It resets per serverless instance,
 * which is acceptable as a cost guard but not a strict quota.
 */
export function createRateLimiter(maxCalls: number, windowMs: number): RateLimiter {
  const hits = new Map<string, number[]>();

  return {
    tryConsume(key, now = Date.now()) {
      const recent = (hits.get(key) ?? []).filter((time) => now - time < windowMs);

      if (recent.length >= maxCalls) {
        hits.set(key, recent);
        return false;
      }

      recent.push(now);
      hits.set(key, recent);

      // Drop idle keys so the map cannot grow without bound.
      if (hits.size > 5000) {
        for (const [storedKey, times] of hits) {
          if (times.every((time) => now - time >= windowMs)) hits.delete(storedKey);
        }
      }

      return true;
    },
  };
}
