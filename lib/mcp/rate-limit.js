/* Fixed-window rate limiter keyed by an opaque string (the MCP token hash).
   Memory is bounded: expired windows are swept, and when maxKeys is reached the
   oldest key is evicted. State is per process, so serverless instances do not
   share counts. The clock is injectable for tests. */
export function createRateLimiter({limit = 30, windowMs = 60_000, maxKeys = 1000, now = Date.now} = {}) {
  const windows = new Map();

  function sweep(time) {
    for (const [key, entry] of windows) if (entry.resetAt <= time) windows.delete(key);
    while (windows.size >= maxKeys) windows.delete(windows.keys().next().value);
  }

  return {
    check(key) {
      const time = now();
      let entry = windows.get(key);
      if (!entry || entry.resetAt <= time) {
        if (!entry && windows.size >= maxKeys) sweep(time);
        entry = {count: 0, resetAt: time + windowMs};
        windows.delete(key);
        windows.set(key, entry);
      }
      entry.count += 1;
      if (entry.count > limit) return {allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - time) / 1000))};
      return {allowed: true, remaining: limit - entry.count, retryAfterSeconds: 0};
    },
    size: () => windows.size,
  };
}
