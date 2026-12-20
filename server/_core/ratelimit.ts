import { createHash } from "node:crypto";

/**
 * Per-operation request limits. One process keeps a sliding window in memory;
 * multi-instance deployments can point RATE_LIMIT_REDIS_REST_URL and
 * RATE_LIMIT_REDIS_REST_TOKEN at an Upstash-compatible Redis REST endpoint so
 * every instance shares the same counters (fixed window). In the shared store
 * a refused request may already have charged the window that still had room
 * (it counters both atomically per key in one pipeline); it never allows a
 * request over the limit. If the shared store is unreachable the request is
 * refused (fail closed), never silently allowed.
 */

const WINDOW_MS = 60_000;
const SHARED_PREFIX = "salud-simple:ratelimit:v1:";
const UPSTASH_INCR_SCRIPT =
  "local c=redis.call('INCR',KEYS[1]); if c==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return c";

export interface RateLimitCheck {
  namespace: string;
  identifier: string;
  limit: number;
}

export interface RateLimitBackend {
  consume(checks: RateLimitCheck[], now?: number): Promise<boolean>;
}

function rawKey(check: RateLimitCheck): string {
  return `${check.namespace}:${check.identifier}`;
}

class MemoryRateLimitBackend implements RateLimitBackend {
  private hits = new Map<string, number[]>();

  async consume(checks: RateLimitCheck[], now: number = Date.now()): Promise<boolean> {
    const cutoff = now - WINDOW_MS;
    const windows = checks.map((check) => {
      const key = rawKey(check);
      return { key, limit: check.limit, recent: (this.hits.get(key) ?? []).filter((t) => t > cutoff) };
    });
    if (windows.some(({ limit, recent }) => recent.length >= limit)) {
      for (const { key, recent } of windows) this.hits.set(key, recent);
      this.cleanup(cutoff);
      return false;
    }
    for (const { key, recent } of windows) {
      recent.push(now);
      this.hits.set(key, recent);
    }
    this.cleanup(cutoff);
    return true;
  }

  reset(): void {
    this.hits.clear();
  }

  private cleanup(cutoff: number) {
    if (this.hits.size < 500) return;
    for (const [key, stamps] of this.hits) {
      if (stamps.every((t) => t <= cutoff)) this.hits.delete(key);
    }
  }
}

/**
 * Shared store over the Redis REST API (no extra dependency). Every check is
 * hashed so IP addresses and user ids are not written to Redis in clear text.
 */
export function createUpstashRateLimitBackend(
  url: string,
  token: string,
  fetchImpl: typeof fetch = fetch,
): RateLimitBackend {
  const base = url.replace(/\/+$/, "");
  return {
    async consume(checks: RateLimitCheck[]): Promise<boolean> {
      const seconds = String(Math.ceil(WINDOW_MS / 1000));
      const commands = checks.map((check) => {
        const key = SHARED_PREFIX + createHash("sha256").update(rawKey(check)).digest("hex");
        return ["EVAL", UPSTASH_INCR_SCRIPT, "1", key, seconds];
      });
      const response = await fetchImpl(`${base}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(commands),
      });
      if (!response.ok) throw new Error(`rate-limit store returned ${response.status}`);
      const results = (await response.json()) as Array<{ result?: unknown; error?: string }>;
      if (!Array.isArray(results) || results.length !== checks.length) {
        throw new Error("rate-limit store returned an unexpected payload");
      }
      return checks.every((check, index) => {
        const result = results[index];
        if (result?.error || typeof result?.result !== "number") {
          throw new Error("rate-limit store rejected a counter update");
        }
        return result.result <= check.limit;
      });
    },
  };
}

let memoryBackend = new MemoryRateLimitBackend();
let configuredBackend: RateLimitBackend | null = null;

/** Dependency injection for tests or a custom shared store. */
export function configureRateLimitBackend(backend: RateLimitBackend | null): void {
  configuredBackend = backend;
}

function activeBackend(): RateLimitBackend {
  if (configuredBackend) return configuredBackend;
  const url = process.env.RATE_LIMIT_REDIS_REST_URL;
  const token = process.env.RATE_LIMIT_REDIS_REST_TOKEN;
  if (url && token) return createUpstashRateLimitBackend(url, token);
  return memoryBackend;
}

/**
 * Consumes all checks together: in memory either every user/IP window has
 * room or none is charged; a shared store checks each counter in one
 * pipeline. Limits are per operation namespace and per minute.
 */
export async function allowRequests(checks: RateLimitCheck[], now: number = Date.now()): Promise<boolean> {
  if (checks.length === 0) return true;
  try {
    return await activeBackend().consume(checks, now);
  } catch {
    console.error("[RateLimit] shared store unavailable; refusing request");
    return false;
  }
}

/** Single-window convenience wrapper. */
export async function allowRequest(namespace: string, identifier: string, limit: number, now: number = Date.now()): Promise<boolean> {
  return allowRequests([{ namespace, identifier, limit }], now);
}

/** Test helper: clears in-memory state and any injected backend. */
export function resetRateLimiter(): void {
  memoryBackend = new MemoryRateLimitBackend();
  configuredBackend = null;
}
