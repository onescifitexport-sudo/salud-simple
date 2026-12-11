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

export async function searchUsdaProfiles(
  query: string,
): Promise<{ available: boolean; profiles: NutrientProfile[]; matchedDescription: string | null }> {
  if (!ENV.usdaApiKey) return { available: false, profiles: [], matchedDescription: null };

  const url = new URL(`${USDA_BASE}/foods/search`);
  url.searchParams.set("query", query);
  url.searchParams.set("pageSize", "5");
  url.searchParams.set("api_key", ENV.usdaApiKey);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return { available: false, profiles: [], matchedDescription: null };
    const data = (await response.json()) as UsdaSearchResponse;
    const hit = pickUsdaHit(data.foods ?? []);
    if (!hit) return { available: true, profiles: [], matchedDescription: null };
    const accessedAt = new Date().toISOString().slice(0, 10);
    return { available: true, profiles: usdaFoodToProfiles(hit, accessedAt), matchedDescription: hit.description ?? null };
  } catch {
    return { available: false, profiles: [], matchedDescription: null };
  } finally {
    clearTimeout(timer);
  }
}
