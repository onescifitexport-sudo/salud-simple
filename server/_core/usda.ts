import { ENV } from "./env";
import { pickUsdaHit, usdaFoodToProfiles, type UsdaFood } from "../../lib/salud/usda";
import type { NutrientProfile } from "../../lib/salud/data";

/**
 * Server-only USDA FoodData Central access.
 *
 * The API key lives exclusively in server environment variables
 * (USDA_FDC_API_KEY); it is never sent to the client and no EXPO_PUBLIC_*
 * variable is involved. Without a key this returns null profiles so the UI
 * keeps its honest local "unavailable" state instead of fabricating data.
 */

const USDA_BASE = "https://api.nal.usda.gov/fdc/v1";
const TIMEOUT_MS = 8_000;

interface UsdaSearchResponse {
  foods?: UsdaFood[];
}

export function isUsdaConfigured(): boolean {
  return Boolean(ENV.usdaApiKey);
}

type UsdaSearchResult = { available: boolean; profiles: NutrientProfile[]; matchedDescription: string | null };

// Ephemeral in-memory cache (5 min) so repeated identical lookups — e.g. a
// client remounting or retrying — do not re-bill the same provider query.
// Nothing is written to disk and entries expire on their own.
const CACHE_TTL_MS = 5 * 60_000;
const CACHE_MAX = 100;
const cache = new Map<string, { value: UsdaSearchResult; expiresAt: number }>();

function cacheGet(key: string): UsdaSearchResult | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function cacheSet(key: string, value: UsdaSearchResult): void {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

export async function searchUsdaProfiles(query: string): Promise<UsdaSearchResult> {
  if (!ENV.usdaApiKey) return { available: false, profiles: [], matchedDescription: null };

  const cacheKey = query.trim().toLowerCase();
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  const url = new URL(`${USDA_BASE}/foods/search`);
  url.searchParams.set("query", query);
  url.searchParams.set("pageSize", "5");
  // S10: key in header, never in URL query.

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { "X-Api-Key": ENV.usdaApiKey } });
    if (!response.ok) return { available: false, profiles: [], matchedDescription: null };
    const data = (await response.json()) as UsdaSearchResponse;
    const hit = pickUsdaHit(data.foods ?? []);
    if (!hit) return { available: true, profiles: [], matchedDescription: null };
    const accessedAt = new Date().toISOString().slice(0, 10);
    const result: UsdaSearchResult = {
      available: true,
      profiles: usdaFoodToProfiles(hit, accessedAt),
      matchedDescription: hit.description ?? null,
    };
    cacheSet(cacheKey, result);
    return result;
  } catch {
    return { available: false, profiles: [], matchedDescription: null };
  } finally {
    clearTimeout(timer);
  }
}
