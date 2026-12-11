/**
 * Minimal in-memory sliding-window rate limiter for the read-only nutrition
 * and places proxies. State is per-process and ephemeral by design: it only
 * blunts accidental tight loops and repeated identical polling from one
 * client; it is not an abuse-proof boundary and nothing is persisted.
 */

const WINDOW_MS = 60_000;
const hits = new Map<string, number[]>();

/** Returns true when the request is allowed under `limit` per minute. */
export function allowRequest(namespace: string, identifier: string, limit: number, now: number = Date.now()): boolean {
  const key = `${namespace}:${identifier}`;
  const cutoff = now - WINDOW_MS;
  const recent = (hits.get(key) ?? []).filter((t) => t > cutoff);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  cleanup(cutoff);
  return true;
}

function cleanup(cutoff: number) {
  if (hits.size < 500) return;
  for (const [key, stamps] of hits) {
    if (stamps.every((t) => t <= cutoff)) hits.delete(key);
  }
}

/** Test helper: clears all limiter state. */
export function resetRateLimiter(): void {
  hits.clear();
}
