import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import {
  authorizePublicStorageKey,
  authorizeUserStorageKey,
  validateStorageKey,
} from "../server/_core/storageAccess";
import { registerStorageProxy } from "../server/_core/storageProxy";

let server: Server | null = null;

afterEach(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => server!.close((e) => (e ? reject(e) : resolve())));
    server = null;
  }
});

function fakeFetch() {
  return vi.fn(async (input: string | URL | Request) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    return new Response(JSON.stringify({ url: `https://cdn.example.test/signed?path=${encodeURIComponent(url)}` }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
}

async function startProxy() {
  const forgeFetch = fakeFetch();
  const app = express();
  registerStorageProxy(app, {
    authenticate: async (req) => {
      const header = req.headers["x-test-user"];
      const id = typeof header === "string" ? Number(header) : 0;
      return Number.isInteger(id) && id > 0 ? { id } : null;
    },
    forgeApiUrl: "https://forge.example.test/",
    forgeApiKey: "test-key",
    fetchImpl: forgeFetch as unknown as typeof fetch,
  });
  server = app.listen(0);
  await new Promise<void>((resolve) => server!.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("missing port");
  return { base: `http://127.0.0.1:${address.port}`, forgeFetch };
}

describe("storage key policy (S2)", () => {
  it("accepts public assets and the caller's own folder", () => {
    expect(authorizeUserStorageKey(7, "public/async-images/a.webp").ok).toBe(true);
    expect(authorizeUserStorageKey(7, "users/7/receipts/1.png").ok).toBe(true);
  });

  it("rejects other users, unknown prefixes and malformed keys", () => {
    expect(authorizeUserStorageKey(7, "users/8/receipts/1.png")).toMatchObject({ ok: false, status: 403 });
    expect(authorizeUserStorageKey(7, "generated/x.png")).toMatchObject({ ok: false, status: 403 });
    for (const bad of ["", "/users/7/a", "users/7//a", "users/7/../8/a", "users/7/./a", "users/7/a/", "users/7/%2e%2e/8/a", "users/7\\..\\8", "users/7/a b", "users/7/" + "a".repeat(600)]) {
      expect(validateStorageKey(bad).ok, bad).toBe(false);
    }
  });

  it("public route only allows the public prefix", () => {
    expect(authorizePublicStorageKey("public/async-images/a.webp").ok).toBe(true);
    expect(authorizePublicStorageKey("users/7/a.png")).toMatchObject({ ok: false, status: 403 });
    expect(authorizePublicStorageKey("public/../users/7/a.png")).toMatchObject({ ok: false, status: 400 });
  });
});

describe("storage proxy HTTP (S2)", () => {
  it.each([
    ["no session on private route", "/manus-storage/users/7/a.png", {}],
    ["no session on empty route", "/manus-storage", {}],
    ["no session on traversal", "/manus-storage/public/%2e%2e/users/7/a.png", {}],
  ])("%s -> 401 and never signs", async (_name, path, headers) => {
    const { base, forgeFetch } = await startProxy();
    const response = await fetch(`${base}${path}`, { redirect: "manual", headers });
    expect(response.status).toBe(401);
    expect(forgeFetch).not.toHaveBeenCalled();
  });

  it("rejects another user's key with 403 and never signs", async () => {
    const { base, forgeFetch } = await startProxy();
    const response = await fetch(`${base}/manus-storage/users/8/a.png`, {
      redirect: "manual",
      headers: { "x-test-user": "7" },
    });
    expect(response.status).toBe(403);
    expect(forgeFetch).not.toHaveBeenCalled();
  });

  it.each([
    "/manus-storage/users/7/%2e%2e/8/a.png",
    "/manus-storage/public/%2e%2e/users/8/a.png",
    "/manus-storage/users/7/a%20b.png",
    "/manus-storage/users/7/a%252fb.png",
  ])("rejects traversal or malformed key %s and never signs", async (path) => {
    const { base, forgeFetch } = await startProxy();
    const response = await fetch(`${base}${path}`, {
      redirect: "manual",
      headers: { "x-test-user": "7" },
    });
    // Express/URL normalisation may resolve the encoded dot segments before
    // routing; either way the key is refused (400 malformed or 403 foreign).
    expect([400, 403]).toContain(response.status);
    expect(forgeFetch).not.toHaveBeenCalled();
  });

  it("signs an authorized own key", async () => {
    const { base, forgeFetch } = await startProxy();
    const response = await fetch(`${base}/manus-storage/users/7/receipts/1.png`, {
      redirect: "manual",
      headers: { "x-test-user": "7" },
    });
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("https://cdn.example.test/signed");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(forgeFetch).toHaveBeenCalledTimes(1);
    const forgeUrl = String(forgeFetch.mock.calls[0]?.[0]);
    expect(new URL(forgeUrl).searchParams.get("path")).toBe("users/7/receipts/1.png");
  });

  it("serves public assets without a session but never private keys", async () => {
    const { base, forgeFetch } = await startProxy();
    const ok = await fetch(`${base}/public-storage/public/async-images/a.webp`, { redirect: "manual" });
    expect(ok.status).toBe(307);
    expect(forgeFetch).toHaveBeenCalledTimes(1);
    const denied = await fetch(`${base}/public-storage/users/7/a.png`, { redirect: "manual" });
    expect(denied.status).toBe(403);
    expect(forgeFetch).toHaveBeenCalledTimes(1);
    const traversal = await fetch(`${base}/public-storage/public/%2e%2e/users/7/a.png`, { redirect: "manual" });
    expect([400, 403]).toContain(traversal.status);
    expect(forgeFetch).toHaveBeenCalledTimes(1);
  });

  it("returns 400 for an authenticated empty key", async () => {
    const { base, forgeFetch } = await startProxy();
    const response = await fetch(`${base}/manus-storage`, { headers: { "x-test-user": "7" } });
    expect(response.status).toBe(400);
    expect(forgeFetch).not.toHaveBeenCalled();
  });
});

describe("storage proxy default authentication (S2)", () => {
  it("returns 401 with the real SDK authentication when no session cookie is sent", async () => {
    const forgeFetch = fakeFetch();
    const app = express();
    registerStorageProxy(app, {
      forgeApiUrl: "https://forge.example.test/",
      forgeApiKey: "test-key",
      fetchImpl: forgeFetch as unknown as typeof fetch,
    });
    server = app.listen(0);
    await new Promise<void>((resolve) => server!.once("listening", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("missing port");
    const response = await fetch(`http://127.0.0.1:${address.port}/manus-storage/users/7/a.png`, { redirect: "manual" });
    expect(response.status).toBe(401);
    expect(forgeFetch).not.toHaveBeenCalled();
  });
});
