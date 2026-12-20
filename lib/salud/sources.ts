import type { FoodCard, FoodNutritionRecord, NutrientProfile } from "./data";
import type { NutrientField } from "./nutrition";

/**
 * Fase 20 — international food-source registry + nutrient traceability.
 *
 * A registry entry is a directory record, NOT a quality guarantee: inclusion
 * here never upgrades a value's status. Only entries actually wired to a
 * live service are marked `active-no-key` or `requires-server-key`; the
 * rest are `directory-only` (documented for future connection, no data is
 * fetched from them today). No credentials live in this file or the client.
 */
export type SourceConnection = "active-no-key" | "requires-server-key" | "directory-only";
export type SourceKind = "nutrient-database" | "product-label-database" | "establishment-locator" | "reference-directory";

export interface FoodSource {
  id: string;
  name: string;
  /** ISO country/region coverage; "GLOBAL" = international scope. */
  coverage: string;
  organization: string;
  kind: SourceKind;
  infoType: string;
  referenceUrl: string | null;
  /** Last known consultation/update date if documented; never guessed. */
  knownUpdatedAt: string | null;
  connection: SourceConnection;
  /** Documented confidence basis. Inclusion is not a quality guarantee. */
  qualityNote: string;
  termsNote: string;
}

export const FOOD_SOURCES: FoodSource[] = [
  {
    id: "usda-fdc",
    name: "USDA FoodData Central",
    coverage: "US / GLOBAL (generic & branded foods)",
    organization: "U.S. Department of Agriculture (ARS)",
    kind: "nutrient-database",
    infoType: "Nutrient profiles per 100 g / 100 ml / portion",
    referenceUrl: "https://fdc.nal.usda.gov/",
    knownUpdatedAt: null,
    connection: "requires-server-key",
    qualityNote: "Official U.S. source; verified profiles keep the FDC id, query date and basis. Priority over any estimate.",
    termsNote: "Free public API; requires a server-side key (USDA_FDC_API_KEY), never in the client.",
  },
  {
    id: "open-food-facts",
    name: "Open Food Facts",
    coverage: "GLOBAL (product labels by market)",
    organization: "Open Food Facts association (open data)",
    kind: "product-label-database",
    infoType: "Barcode products: brand, ingredients, allergens, label nutrition",
    referenceUrl: "https://world.openfoodfacts.org/",
    knownUpdatedAt: null,
    connection: "active-no-key",
    qualityNote: "Crowd-sourced label data: treated as commercial-label provenance, never as an official nutrient table.",
    termsNote: "Open Database License (ODbL); attribution required. No key needed.",
  },
  {
    id: "google-places",
    name: "Google Places API (New)",
    coverage: "GLOBAL (establishments by area)",
    organization: "Google",
    kind: "establishment-locator",
    infoType: "Nearby food establishments only — never nutrient data or stock claims",
    referenceUrl: "https://developers.google.com/maps/documentation/places/web-service/overview",
    knownUpdatedAt: null,
    connection: "requires-server-key",
    qualityNote: "Establishment existence/address only; availability of a specific product is never asserted without the merchant.",
    termsNote: "Google Maps Platform terms incl. FieldMask/storage limits; server key only (GOOGLE_MAPS_API_KEY).",
  },
  {
    id: "fao-infoods",
    name: "FAO/INFOODS food composition network",
    coverage: "GLOBAL (regional composition tables)",
    organization: "Food and Agriculture Organization of the United Nations",
    kind: "reference-directory",
    infoType: "Directory of national/regional food composition tables",
    referenceUrl: "https://www.fao.org/infoods/",
    knownUpdatedAt: null,
    connection: "directory-only",
    qualityNote: "Reference directory of official national tables; not yet connected as a live data feed in this app.",
    termsNote: "Per-table terms vary; consult the responsible national body before reuse.",
  },
];

export function getFoodSource(id: string): FoodSource | null {
  return FOOD_SOURCES.find((source) => source.id === id) ?? null;
}

/** Where a nutrient value came from — shown distinctly in the UI (§6). */
export type NutrientOrigin =
  | "official-source"
  | "commercial-label"
  | "user-entered"
  | "estimated-conversion"
  | "unavailable";

export type { NutrientOrigin as NutrientOriginType };

/** Fase 21.3.1: how a single nutrient value was obtained. */
export type NutrientEvidenceMethod =
  | "measured"
  | "derived"
  | "converted"
  | "transcribed"
  | "estimated"
  | "user-entered";

export type NutrientEvidenceStatus = "verified" | "estimated" | "unavailable";

/** Fase 21.3.1: individual traceability for one nutrient value. Optional per
 *  nutrient; a field without evidence inherits the profile-level source. */
export interface NutrientEvidence {
  /** FoodSource.id (usda-fdc, open-food-facts, user…). */
  sourceId: string;
  /** Original record identifier (fdcId, barcode). */
  recordId?: string | null;
  /** Nutrient id/code in that source (e.g. USDA 1092). */
  nutrientCode?: string | null;
  sourceName?: string | null;
  origin: NutrientOrigin;
  method: NutrientEvidenceMethod;
  /** ISO date the value was consulted. */
  accessedAt?: string | null;
  sourceUpdatedAt?: string | null;
  status: NutrientEvidenceStatus;
  note?: string | null;
}

export const NUTRIENT_FIELD_KEYS = [
  "energyKcal", "proteinG", "carbohydratesG", "sugarsG", "fatG", "saturatedFatG",
  "fiberG", "sodiumMg", "potassiumMg", "magnesiumMg", "calciumMg",
] as const satisfies readonly NutrientField[];

const NUTRIENT_FIELDS = NUTRIENT_FIELD_KEYS;

export function profileHasAnyValue(profile: NutrientProfile | null | undefined): boolean {
  if (!profile) return false;
  return NUTRIENT_FIELDS.some((field) => typeof profile[field] === "number");
}

/**
 * Classifies a profile's origin. An explicit `origin` on the profile wins;
 * otherwise it is derived from status + source name. A profile with no
 * values is always "unavailable" — never dressed up as a source.
 */
export function classifyNutrientOrigin(profile: NutrientProfile | null | undefined): NutrientOrigin {
  if (!profile || !profileHasAnyValue(profile)) return "unavailable";
  if (profile.origin) return profile.origin;
  const source = (profile.sourceName ?? "").toLowerCase();
  if (/usuario|user-entered|ingresado/.test(source)) return "user-entered";
  if (/open food facts|etiqueta|label/.test(source)) return "commercial-label";
  if (profile.status === "estimated") return "estimated-conversion";
  if (profile.status === "verified" && profile.sourceName) return "official-source";
  return "unavailable";
}

export interface CatalogSourceStats {
  totalFoods: number;
  foodsWithoutVerifiableSource: number;
  profilesUnavailable: number;
  countriesCovered: string[];
}

/** Observability over the local catalog (§10): foods/profiles still awaiting a verifiable source. */
export function catalogSourceStats(foods: readonly FoodCard[], records: Record<string, FoodNutritionRecord>): CatalogSourceStats {
  const countries = new Set<string>();
  let withoutSource = 0;
  let unavailable = 0;
  for (const food of foods) {
    for (const country of food.countries ?? []) countries.add(country);
    const profiles = records[food.id]?.profiles ?? [];
    const verifiable = profiles.some((p) => p.status !== "unavailable" && p.sourceName && profileHasAnyValue(p));
    if (!verifiable) withoutSource += 1;
    if (profiles.length === 0 || profiles.every((p) => !profileHasAnyValue(p))) unavailable += 1;
  }
  return { totalFoods: foods.length, foodsWithoutVerifiableSource: withoutSource, profilesUnavailable: unavailable, countriesCovered: [...countries].sort() };
}
