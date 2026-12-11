import { ENV } from "./env";
import { usdaFoodToProfiles, type UsdaFood } from "../../lib/salud/usda";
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
): Promise<{ available: boolean; profiles: NutrientProfile[] }> {
  if (!ENV.usdaApiKey) return { available: false, profiles: [] };

  const url = new URL(`${USDA_BASE}/foods/search`);
  url.searchParams.set("query", query);
  url.searchParams.set("pageSize", "1");
  url.searchParams.set("api_key", ENV.usdaApiKey);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return { available: false, profiles: [] };
    const data = (await response.json()) as UsdaSearchResponse;
    const topHit = data.foods?.[0];
    if (!topHit) return { available: true, profiles: [] };
    const accessedAt = new Date().toISOString().slice(0, 10);
    return { available: true, profiles: usdaFoodToProfiles(topHit, accessedAt) };
  } catch {
    return { available: false, profiles: [] };
  } finally {
    clearTimeout(timer);
  }
}
