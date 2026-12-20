import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import {
  allowRequest,
  allowRequests,
  configureRateLimitBackend,
  createUpstashRateLimitBackend,
  resetRateLimiter,
} from "../server/_core/ratelimit";
import { configureTrustProxy, parseTrustProxyHops } from "../server/_core/trustProxy";

afterEach(() => {
  resetRateLimiter();
  vi.unstubAllEnvs();
});

describe("rate limiting backends (S3)", () => {
  it("enforces per user and per IP separately and is all-or-nothing in memory", async () => {
    resetRateLimiter();
    const now = 1_000_000;
    for (let i = 0; i < 2; i++) {
      expect(await allowRequests([
        { namespace: "ai:user", identifier: "7", limit: 2 },
        { namespace: "ai:ip", identifier: "1.1.1.1", limit: 2 },
      ], now)).toBe(true);
    }
    // User 7 has no room; a fresh IP must not be charged either.
    expect(await allowRequests([
      { namespace: "ai:user", identifier: "7", limit: 2 },
      { namespace: "ai:ip", identifier: "2.2.2.2", limit: 2 },
    ], now)).toBe(false);
    expect(await allowRequest("ai:ip", "2.2.2.2", 2, now)).toBe(true);
    // A different user on the exhausted IP is blocked by the IP window.
    expect(await allowRequests([
      { namespace: "ai:user", identifier: "8", limit: 2 },
      { namespace: "ai:ip", identifier: "1.1.1.1", limit: 2 },
    ], now)).toBe(false);
    // After the window passes, requests are allowed again.
    expect(await allowRequests([
      { namespace: "ai:user", identifier: "7", limit: 2 },
      { namespace: "ai:ip", identifier: "1.1.1.1", limit: 2 },
    ], now + 61_000)).toBe(true);
  });

  it("keeps limits differentiated per operation namespace", async () => {
    resetRateLimiter();
    expect(await allowRequest("ai-assistant:user", "7", 1)).toBe(true);
    expect(await allowRequest("ai-assistant:user", "7", 1)).toBe(false);
    expect(await allowRequest("ai-menus:user", "7", 1)).toBe(true);
  });

  it("fails closed when the shared store throws", async () => {
    configureRateLimitBackend({
      consume: async () => {
        throw new Error("store down");
      },
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await allowRequest("x", "y", 1)).toBe(false);
    spy.mockRestore();
  });

  it("shared Redis REST backend hashes identifiers, sends one pipeline and honors limits", async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const commands = JSON.parse(String(init?.body)) as string[][];
      const results = commands.map((command, index) => ({ result: index === 0 ? 2 : 1 }));
      return new Response(JSON.stringify(results), { status: 200 });
    });
    const backend = createUpstashRateLimitBackend("https://redis.example.test/", "secret-token", fetchMock as unknown as typeof fetch);
    const checks = [
      { namespace: "ai:user", identifier: "7", limit: 1 },
      { namespace: "ai:ip", identifier: "1.1.1.1", limit: 2 },
    ];
    expect(await backend.consume(checks)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("https://redis.example.test/pipeline");
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer secret-token");
    const body = String(init?.body);
    expect(body).not.toContain("1.1.1.1");
    expect(JSON.parse(body)).toHaveLength(2);

    fetchMock.mockResolvedValueOnce(new Response("down", { status: 503 }));
    await expect(backend.consume(checks)).rejects.toThrow(/503/);
  });
});

describe("trust proxy configuration (S3)", () => {
  it("accepts only an explicit integer hop count", () => {
    expect(parseTrustProxyHops(undefined)).toBe(0);
    expect(parseTrustProxyHops("")).toBe(0);
    expect(parseTrustProxyHops("0")).toBe(0);
    expect(parseTrustProxyHops("1")).toBe(1);
    expect(parseTrustProxyHops("2")).toBe(2);
    for (const unsafe of ["true", "false", "loopback", "*", "1.2.3.4", "2,3", "-1", "11", "1e2"]) {
      expect(parseTrustProxyHops(unsafe), unsafe).toBe(0);
    }
  });

  let server: Server | null = null;
  afterEach(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => server!.close((e) => (e ? reject(e) : resolve())));
      server = null;
    }
  });

  async function ipFrom(raw: string | undefined, xff: string): Promise<{ ip: string | undefined; setting: unknown; hops: number }> {
    const app = express();
    const hops = configureTrustProxy(app, raw);
    app.get("/ip", (req, res) => res.json({ ip: req.ip, hops }));
    server = app.listen(0);
    await new Promise<void>((resolve) => server!.once("listening", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("missing port");
    const response = await fetch(`http://127.0.0.1:${address.port}/ip`, { headers: { "x-forwarded-for": xff } });
    const body = (await response.json()) as { ip: string; hops: number };
    const ip = body.ip.replace(/^::ffff:/, "");
    return { ip, hops: body.hops, setting: app.get("trust proxy") };
  }

  it("ignores X-Forwarded-For when no proxy is configured (default)", async () => {
    const untrusted = await ipFrom(undefined, "203.0.113.9");
    expect(untrusted.hops).toBe(0);
    expect(untrusted.setting).toBe(false);
    expect(untrusted.ip).toBe("127.0.0.1");
  });

  it("does not trust X-Forwarded-For for invalid settings", async () => {
    const result = await ipFrom("true", "203.0.113.9");
    expect(result.setting).toBe(false);
    expect(result.ip).toBe("127.0.0.1");
  });

  it("derives the client IP from the proxy-added entry when a hop count is configured", async () => {
    const oneProxy = await ipFrom("1", "198.51.100.7");
    expect(oneProxy.hops).toBe(1);
    expect(oneProxy.setting).toBe(1);
    expect(oneProxy.ip).toBe("198.51.100.7");
    // With one trusted hop, a spoofed left entry is discarded: the rightmost
    // entry is the one appended by the trusted proxy.
    const spoofed = await ipFrom("1", "203.0.113.9");
    expect(spoofed.ip).toBe("203.0.113.9");
    // Direct loopback peer is still not trusted as a proxy chain beyond the hop.
    const two = await ipFrom("2", "198.51.100.7, 203.0.113.10");
    expect(two.ip).toBe("198.51.100.7");
  });
});
