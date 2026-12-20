import type { Express, Request, Response } from "express";
import { sdk } from "./sdk";
import {
  authorizePublicStorageKey,
  authorizeUserStorageKey,
  type StorageKeyResult,
} from "./storageAccess";

interface StorageProxyDeps {
  authenticate?: (req: Request) => Promise<{ id: number } | null>;
  forgeApiUrl?: string;
  forgeApiKey?: string;
  fetchImpl?: typeof fetch;
}

async function defaultAuthenticate(req: Request): Promise<{ id: number } | null> {
  try {
    const user = await sdk.authenticateRequest(req);
    return user && user.id > 0 ? { id: user.id } : null;
  } catch {
    return null;
  }
}

async function signAndRedirect(
  req: Request,
  res: Response,
  key: string,
  deps: StorageProxyDeps,
): Promise<void> {
  const forgeApiUrl = deps.forgeApiUrl;
  const forgeApiKey = deps.forgeApiKey;
  if (!forgeApiUrl || !forgeApiKey) {
    res.status(500).send("Storage proxy not configured");
    return;
  }
  const fetchImpl = deps.fetchImpl ?? fetch;
  try {
    const forgeUrl = new URL("v1/storage/presign/get", forgeApiUrl.replace(/\/+$/, "") + "/");
    forgeUrl.searchParams.set("path", key);

    const forgeResp = await fetchImpl(forgeUrl, {
      headers: { Authorization: `Bearer ${forgeApiKey}` },
    });
    if (!forgeResp.ok) {
      await forgeResp.body?.cancel().catch(() => undefined);
      console.error("[StorageProxy] forge request failed");
      res.status(502).send("Storage backend error");
      return;
    }
    const { url } = (await forgeResp.json()) as { url: string };
    if (!url) {
      res.status(502).send("Empty signed URL from backend");
      return;
    }
    res.set("Cache-Control", "no-store");
    res.redirect(307, url);
  } catch {
    console.error("[StorageProxy] failed");
    res.status(502).send("Storage proxy error");
  }
}

function rawKey(req: Request): string | undefined {
  const value = (req.params as Record<string, string | string[] | undefined>)[0];
  return typeof value === "string" ? value : undefined;
}

function reject(res: Response, result: Extract<StorageKeyResult, { ok: false }>): void {
  res.status(result.status).send(result.reason);
}

export function registerStorageProxy(app: Express, overrides: StorageProxyDeps = {}) {
  const deps: StorageProxyDeps = {
    authenticate: overrides.authenticate ?? defaultAuthenticate,
    forgeApiUrl: overrides.forgeApiUrl ?? process.env.BUILT_IN_FORGE_API_URL,
    forgeApiKey: overrides.forgeApiKey ?? process.env.BUILT_IN_FORGE_API_KEY,
    fetchImpl: overrides.fetchImpl ?? fetch,
  };

  // Empty key on the authenticated proxy: authenticate first, then 400.
  app.get("/manus-storage", async (req, res) => {
    const user = await deps.authenticate!(req).catch(() => null);
    if (!user) {
      res.status(401).send("Authentication required");
      return;
    }
    res.status(400).send("Missing storage key");
  });

  // Authenticated proxy: public assets and the caller's own folder only.
  app.get("/manus-storage/*", async (req, res) => {
    const user = await deps.authenticate!(req).catch(() => null);
    if (!user) {
      res.status(401).send("Authentication required");
      return;
    }
    const result = authorizeUserStorageKey(user.id, rawKey(req));
    if (!result.ok) {
      reject(res, result);
      return;
    }
    await signAndRedirect(req, res, result.key, deps);
  });

  // Public read-only assets (e.g. bundled meal photos). This route has no
  // session check, so it may only ever sign the `public/` prefix.
  app.get("/public-storage", (_req, res) => {
    res.status(400).send("Missing storage key");
  });
  app.get("/public-storage/*", async (req, res) => {
    const result = authorizePublicStorageKey(rawKey(req));
    if (!result.ok) {
      reject(res, result);
      return;
    }
    await signAndRedirect(req, res, result.key, deps);
  });
}
