import type { FoodNutritionRecord, NutrientProfile } from "./data";

export type NutrientField =
  | "energyKcal"
  | "proteinG"
  | "carbohydratesG"
  | "sugarsG"
  | "fatG"
  | "saturatedFatG"
  | "fiberG"
  | "sodiumMg";

export interface NutrientFieldSpec {
  field: NutrientField;
  unit: string;
}

/** Display order and units only — never values. Values live in NutrientProfile. */
export const NUTRIENT_FIELDS: NutrientFieldSpec[] = [
  { field: "energyKcal", unit: "kcal" },
  { field: "proteinG", unit: "g" },
  { field: "carbohydratesG", unit: "g" },
  { field: "sugarsG", unit: "g" },
  { field: "fatG", unit: "g" },
  { field: "saturatedFatG", unit: "g" },
  { field: "fiberG", unit: "g" },
  { field: "sodiumMg", unit: "mg" },
];

export function getFoodNutrition(
  records: Record<string, FoodNutritionRecord>,
  foodId: string,
): FoodNutritionRecord | null {
  return records[foodId] ?? null;
}

export function getProfileByBasis(
  record: FoodNutritionRecord | null,
  basis: NutrientProfile["basis"],
): NutrientProfile | null {
  if (!record) return null;
  return record.profiles.find((profile) => profile.basis === basis) ?? null;
}

/** First (primary) profile of a record, or null when no record exists. */
export function getPrimaryProfile(record: FoodNutritionRecord | null): NutrientProfile | null {
  return record?.profiles[0] ?? null;
}

export function hasAnyNutrientValue(profile: NutrientProfile): boolean {
  return NUTRIENT_FIELDS.some(({ field }) => profile[field] !== null);
}

/** A numeric value is only trustworthy with a named, dated source. */
export function profileHasVerifiableSource(profile: NutrientProfile): boolean {
  return Boolean(profile.sourceName && profile.sourceId && profile.accessedAt);
}

export function formatNutrientValue(value: number | null, unit: string): string {
  return value === null ? "—" : `${value} ${unit}`;
}
