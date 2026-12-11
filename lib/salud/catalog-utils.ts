import type { FoodCard, FoodNutritionRecord, NutrientProfile } from "./data";

export function normalizeCountryCode(value: unknown): string {
  if (typeof value !== "string") return "";
  const cleaned = value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2);
  return cleaned.length === 2 ? cleaned : "";
}

/**
 * Generic catalog foods carry no `countries` restriction: they apply everywhere
 * as generic references. A food only claims specific countries when its data
 * was actually sourced for them — never guessed.
 */
export function foodAppliesToCountry(food: FoodCard, country: string): boolean {
  const code = normalizeCountryCode(country);
  if (!code) return true;
  if (!food.countries || food.countries.length === 0) return true;
  return food.countries.map(normalizeCountryCode).includes(code);
}

export function filterFoodsByCountry<T extends FoodCard>(foods: readonly T[], country: string): T[] {
  return foods.filter((food) => foodAppliesToCountry(food, country));
}

export interface ProfileProvenance {
  status: NutrientProfile["status"];
  sourceName: string | null;
  sourceId: string | null;
  sourceUrl: string | null;
  accessedAt: string | null;
  /** True only when a named source with an identifier backs the profile. */
  verifiable: boolean;
}

export function profileProvenance(profile: NutrientProfile | null | undefined): ProfileProvenance {
  if (!profile) {
    return { status: "unavailable", sourceName: null, sourceId: null, sourceUrl: null, accessedAt: null, verifiable: false };
  }
  const verifiable =
    profile.status !== "unavailable" &&
    profile.sourceName !== null &&
    (profile.sourceId !== null || profile.sourceUrl !== null);
  return {
    status: profile.status,
    sourceName: profile.sourceName,
    sourceId: profile.sourceId,
    sourceUrl: profile.sourceUrl,
    accessedAt: profile.accessedAt,
    verifiable,
  };
}

export interface CatalogSummary {
  total: number;
  verifiable: number;
  unavailable: number;
}

export function catalogSummary(
  foods: readonly FoodCard[],
  records: Record<string, FoodNutritionRecord>,
  getProfile: (record: FoodNutritionRecord | undefined) => NutrientProfile | null,
): CatalogSummary {
  let verifiable = 0;
  for (const food of foods) {
    if (profileProvenance(getProfile(records[food.id])).verifiable) verifiable += 1;
  }
  return { total: foods.length, verifiable, unavailable: foods.length - verifiable };
}
