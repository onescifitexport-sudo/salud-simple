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

export async function searchPlaces(
  input: PlacesSearchInput,
): Promise<{ available: boolean; places: PlaceResult[] }> {
  if (!ENV.googleMapsApiKey) return { available: false, places: [] };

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
    return { available: true, places };
  } catch {
    return { available: false, places: [] };
  } finally {
    clearTimeout(timer);
  }
}
