import type { Express } from "express";

export const MAX_TRUST_PROXY_HOPS = 10;

/**
 * `TRUST_PROXY_HOPS` is the exact number of reverse proxies in front of the
 * API (0 or unset = none). We deliberately accept only an integer hop count:
 * `true` or a wildcard would trust a client-supplied X-Forwarded-For chain.
 */
export function parseTrustProxyHops(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") return 0;
  if (!/^\d+$/.test(raw.trim())) return 0;
  const hops = Number(raw.trim());
  return Number.isInteger(hops) && hops >= 0 && hops <= MAX_TRUST_PROXY_HOPS ? hops : 0;
}

/** Applies the explicit trust-proxy setting and returns the hop count used. */
export function configureTrustProxy(app: Express, raw: string | undefined = process.env.TRUST_PROXY_HOPS): number {
  const hops = parseTrustProxyHops(raw);
  app.set("trust proxy", hops > 0 ? hops : false);
  return hops;
}
