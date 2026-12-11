import type { Language } from "./model";

/**
 * Pure helpers for the Smart Food Locator. Google Places data is only ever
 * fetched by the server proxy; this module maps responses, builds queries
 * and navigation links, and computes distances. A place listing NEVER proves
 * that a specific product is in stock there: inventory is unknowable from
 * Places, so the UI must always say so.
 */

export type PlaceCategoryKey =
  | "supermarket"
  | "localMarket"
  | "healthFood"
  | "butcher"
  | "fishMarket"
  | "fruitMarket"
  | "organic"
  | "specialty";

export interface PlaceCategory {
  key: PlaceCategoryKey;
  label: Record<Language, string>;
  /** Natural-language search terms sent to Places Text Search. */
  terms: Record<Language, string>;
}

export const PLACE_CATEGORIES: PlaceCategory[] = [
  { key: "supermarket", label: { es: "Supermercados", en: "Supermarkets" }, terms: { es: "supermercado", en: "supermarket" } },
  { key: "localMarket", label: { es: "Mercados locales", en: "Local markets" }, terms: { es: "mercado local de alimentos", en: "local food market" } },
  { key: "healthFood", label: { es: "Alimentos saludables", en: "Health food stores" }, terms: { es: "tienda de alimentos saludables", en: "health food store" } },
  { key: "butcher", label: { es: "Carnicerías", en: "Butchers" }, terms: { es: "carnicería", en: "butcher shop" } },
  { key: "fishMarket", label: { es: "Pescaderías", en: "Fish markets" }, terms: { es: "pescadería", en: "fish market" } },
  { key: "fruitMarket", label: { es: "Fruterías y verduras", en: "Fruit & vegetable markets" }, terms: { es: "frutería mercado de verduras", en: "fruit and vegetable market" } },
  { key: "organic", label: { es: "Orgánicos", en: "Organic stores" }, terms: { es: "tienda de productos orgánicos", en: "organic food store" } },
  { key: "specialty", label: { es: "Especialidades", en: "Specialty food" }, terms: { es: "tienda de alimentos especializados", en: "specialty food store" } },
];

export interface PlaceCoordinates { latitude: number; longitude: number }

export interface PlaceResult {
  id: string;
  name: string;
  address: string | null;
  /** e.g. "supermarket" — Google's primary type, when returned. */
  primaryType: string | null;
  latitude: number | null;
  longitude: number | null;
  rating: number | null;
  ratingCount: number | null;
  /** Only when Google returns current opening hours. */
  openNow: boolean | null;
  googleMapsUri: string | null;
}

/** Raw subset of a Places API (New) place object, as requested via FieldMask. */
export interface PlacesApiPlace {
  id?: string;
  displayName?: { text?: string; languageCode?: string };
  formattedAddress?: string;
  primaryType?: string;
  location?: { latitude?: number; longitude?: number };
  rating?: number;
  userRatingCount?: number;
  currentOpeningHours?: { openNow?: boolean };
  googleMapsUri?: string;
}

const SEARCH_BASE = "https://www.google.com/maps/search/?api=1&query=";
const DIRECTIONS_BASE = "https://www.google.com/maps/dir/?api=1&destination=";

/**
 * Builds the text query for Places Text Search: optionally a specific food
 * plus a category, and a free-text city/region the user typed manually.
 * Nothing here claims the food is stocked — it only searches nearby shops.
 */
export function buildPlaceQuery(
  input: { food?: string | null; category?: PlaceCategoryKey | null; area?: string | null },
  language: Language,
): string {
  const parts: string[] = [];
  const food = input.food?.trim();
  if (food) parts.push(food);
  if (input.category) {
    const category = PLACE_CATEGORIES.find((c) => c.key === input.category);
    if (category && (!food || category.key !== "specialty")) parts.push(category.terms[language]);
  }
  if (parts.length === 0) parts.push(PLACE_CATEGORIES[0].terms[language]);
  const area = input.area?.trim();
  if (area) parts.push(language === "es" ? `en ${area}` : `in ${area}`);
  return parts.join(" ");
}

/** External Google Maps search (no API key needed) — honest fallback. */
export function googleMapsSearchUrl(query: string): string {
  return `${SEARCH_BASE}${encodeURIComponent(query)}`;
}

/** Turn-by-turn directions in Google Maps to a place, by name/address or coordinates. */
export function googleMapsDirectionsUrl(place: { name: string; latitude?: number | null; longitude?: number | null; address?: string | null }): string {
  const destination =
    place.latitude != null && place.longitude != null
      ? `${place.latitude},${place.longitude}`
      : place.address ?? place.name;
  return `${DIRECTIONS_BASE}${encodeURIComponent(destination)}`;
}

/** Great-circle distance in km; null when either point is incomplete. */
export function distanceKm(a: PlaceCoordinates | null, b: PlaceCoordinates | null): number | null {
  if (!a || !b) return null;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function formatDistance(km: number | null, language: Language): string | null {
  if (km == null || !Number.isFinite(km)) return null;
  if (km < 1) return language === "es" ? `${Math.round(km * 1000)} m` : `${Math.round(km * 1000)} m`;
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

function finiteOrNull(value: number | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Maps a Places API place (FieldMask-limited) to a displayable result; unnamed rows are dropped. */
export function placeFromApi(raw: PlacesApiPlace): PlaceResult | null {
  const name = raw.displayName?.text?.trim();
  if (!name) return null;
  return {
    id: raw.id ?? name,
    name,
    address: raw.formattedAddress ?? null,
    primaryType: raw.primaryType ?? null,
    latitude: finiteOrNull(raw.location?.latitude),
    longitude: finiteOrNull(raw.location?.longitude),
    rating: finiteOrNull(raw.rating),
    ratingCount: finiteOrNull(raw.userRatingCount),
    openNow: raw.currentOpeningHours?.openNow ?? null,
    googleMapsUri: raw.googleMapsUri ?? null,
  };
}
