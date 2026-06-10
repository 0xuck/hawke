/**
 * Simple in-memory sliding-window rate limiter. No external dependencies.
 * Suitable for single-process self-hosted deployments.
 */

const windows = new Map<string, number[]>();

// Evict stale entries every 5 minutes to prevent memory leak.
const EVICT_INTERVAL_MS = 5 * 60_000;
let lastEvict = Date.now();

function evictStale(windowMs: number) {
  const now = Date.now();
  if (now - lastEvict < EVICT_INTERVAL_MS) return;
  lastEvict = now;
  for (const [key, timestamps] of windows) {
    const recent = timestamps.filter((t) => now - t < windowMs);
    if (recent.length === 0) windows.delete(key);
    else windows.set(key, recent);
  }
}

export function isRateLimited(
  key: string,
  maxRequests: number,
  windowMs: number,
): boolean {
  evictStale(windowMs);
  const now = Date.now();
  const timestamps = (windows.get(key) ?? []).filter((t) => now - t < windowMs);

  if (timestamps.length >= maxRequests) {
    windows.set(key, timestamps);
    return true;
  }

  timestamps.push(now);
  windows.set(key, timestamps);
  return false;
}
