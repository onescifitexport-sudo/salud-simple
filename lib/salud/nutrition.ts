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
  return value === null ? "N/D" : `${value} ${unit}`;
}

function isUsableProfile(profile: NutrientProfile): boolean {
  return profileHasVerifiableSource(profile) && hasAnyNutrientValue(profile);
}

/**
 * Merge server-fetched profiles over local ones. A remote profile replaces the
 * local profile of the same basis only when it is usable (named/dated source
 * and at least one value); otherwise the local record is kept untouched, so an
 * offline or key-less deployment keeps showing the honest local state.
 */
export function mergeRemoteProfiles(
  local: FoodNutritionRecord | null,
  remote: NutrientProfile[],
  foodId: string,
): FoodNutritionRecord | null {
  const usable = remote.filter(isUsableProfile);
  if (!local) {
    return usable.length > 0 ? { foodId, profiles: usable } : null;
  }
  if (usable.length === 0) return local;
  const profiles = [...local.profiles];
  for (const remoteProfile of usable) {
    const index = profiles.findIndex((profile) => profile.basis === remoteProfile.basis);
    if (index >= 0) profiles[index] = remoteProfile;
    else profiles.push(remoteProfile);
  }
  return { ...local, profiles };
}

/** Prefer a usable sourced profile; fall back to the primary stored profile. */
export function selectDisplayProfile(record: FoodNutritionRecord | null): NutrientProfile | null {
  if (!record) return null;
  return record.profiles.find(isUsableProfile) ?? getPrimaryProfile(record);
}
