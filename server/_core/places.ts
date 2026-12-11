import { ENV } from "./env";
import { placeFromApi, type PlaceResult, type PlacesApiPlace } from "../../lib/salud/places";

/**
 * Server-only Google Places API (New) Text Search proxy.
 *
 * The API key lives exclusively in the server environment
 * (GOOGLE_MAPS_API_KEY) and never reaches the client. FieldMask restricts
 * the response to the few fields the locator displays, which also keeps
 * billed data minimal. Without a key the endpoint reports
 * `available: false` and the app falls back to external Google Maps links —
 * never to invented establishments.
 */

const PLACES_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";
const TIMEOUT_MS = 8_000;

// Only what the locator shows. Keep this list tight: every extra field is
// extra cost and extra personal-data surface.
const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.primaryType",
  "places.rating",
  "places.userRatingCount",
  "places.currentOpeningHours",
  "places.googleMapsUri",
].join(",");

export function isPlacesConfigured(): boolean {
  return Boolean(ENV.googleMapsApiKey);
}

export interface PlacesSearchInput {
  query: string;
  languageCode: "es" | "en";
  /** Optional bias supplied only after explicit in-app consent; never persisted server-side. */
  bias?: { latitude: number; longitude: number } | null;
}

type PlacesSearchResult = { available: boolean; places: PlaceResult[] };

// Ephemeral in-memory cache (5 min), memory only — never persisted to disk or
// a database. Repeated identical searches (remounts, retries, two family
// members looking up the same thing) reuse the result instead of re-billing
// Google. Entries expire on their own; nothing is retained beyond the TTL,
// which keeps this well inside Google Maps Platform caching restrictions.
const CACHE_TTL_MS = 5 * 60_000;
const CACHE_MAX = 100;
const cache = new Map<string, { value: PlacesSearchResult; expiresAt: number }>();

function placesCacheKey(input: PlacesSearchInput): string {
  const bias = input.bias
    ? `${input.bias.latitude.toFixed(2)},${input.bias.longitude.toFixed(2)}`
    : "none";
  return `${input.query.trim().toLowerCase()}|${input.languageCode}|${bias}`;
}

function cacheGet(key: string): PlacesSearchResult | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function cacheSet(key: string, value: PlacesSearchResult): void {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

export async function searchPlaces(input: PlacesSearchInput): Promise<PlacesSearchResult> {
  if (!ENV.googleMapsApiKey) return { available: false, places: [] };

  const cacheKey = placesCacheKey(input);
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  const body: Record<string, unknown> = {
    textQuery: input.query,
    languageCode: input.languageCode,
    maxResultCount: 10,
  };
  if (input.bias) {
    body.locationBias = {
      circle: {
        center: { latitude: input.bias.latitude, longitude: input.bias.longitude },
        radius: 5000,
      },
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(PLACES_SEARCH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": ENV.googleMapsApiKey,
        "X-Goog-FieldMask": FIELD_MASK,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) return { available: false, places: [] };
    const data = (await response.json()) as { places?: PlacesApiPlace[] };
    const places = (data.places ?? [])
      .map(placeFromApi)
      .filter((p): p is PlaceResult => p !== null);
    const result: PlacesSearchResult = { available: true, places };
    cacheSet(cacheKey, result);
    return result;
  } catch {
    return { available: false, places: [] };
  } finally {
    clearTimeout(timer);
  }
}
