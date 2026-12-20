import type { FoodNutritionRecord, NutrientProfile } from "./data";
import type { NutrientEvidence, NutrientOrigin } from "./sources";

export type NutrientField =
  | "energyKcal"
  | "proteinG"
  | "carbohydratesG"
  | "sugarsG"
  | "fatG"
  | "saturatedFatG"
  | "fiberG"
  | "sodiumMg"
  | "potassiumMg"
  | "magnesiumMg"
  | "calciumMg";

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
  { field: "potassiumMg", unit: "mg" },
  { field: "magnesiumMg", unit: "mg" },
  { field: "calciumMg", unit: "mg" },
];

export const NUTRIENT_FIELD_NAMES: NutrientField[] = NUTRIENT_FIELDS.map(({ field }) => field);

/**
 * Fase 21.3.1: individual evidence for one nutrient. When the profile carries
 * nutrientEvidence[field] it wins; otherwise the profile-level source, date,
 * status and origin are inherited (this keeps historical 8-nutrient profiles
 * valid and traceable). Returns null when the field has no value at all.
 */
export function evidenceForField(
  profile: NutrientProfile | null | undefined,
  field: NutrientField,
): NutrientEvidence | null {
  if (!profile) return null;
  const value = profile[field];
  if (value === null || value === undefined) return null;
  const explicit = profile.nutrientEvidence?.[field];
  if (explicit) return explicit;
  const origin: NutrientOrigin = profileOrigin(profile);
  return {
    sourceId: profile.sourceId ?? profile.sourceName ?? "unknown",
    recordId: profile.sourceId,
    sourceName: profile.sourceName,
    origin,
    method: methodFromProfile(profile, field, origin),
    accessedAt: profile.accessedAt,
    sourceUpdatedAt: null,
    status: profile.status,
  };
}

/** Origin for a field with a value: explicit evidence first, then the profile rule. */
export function fieldOrigin(profile: NutrientProfile | null | undefined, field: NutrientField): NutrientOrigin {
  if (!profile) return "unavailable";
  const value = profile[field];
  if (value === null || value === undefined) return "unavailable";
  return profile.nutrientEvidence?.[field]?.origin ?? profileOrigin(profile);
}

// Avoids a circular import at module load: sources.ts does not import nutrition values.
function profileOrigin(profile: NutrientProfile): NutrientOrigin {
  if (profile.origin) return profile.origin;
  const source = (profile.sourceName ?? "").toLowerCase();
  if (/usuario|user-entered|ingresado/.test(source)) return "user-entered";
  if (/open food facts|etiqueta|label/.test(source)) return "commercial-label";
  if (profile.status === "estimated") return "estimated-conversion";
  if (profile.status === "verified" && profile.sourceName) return "official-source";
  return "unavailable";
}

function methodFromProfile(profile: NutrientProfile, field: NutrientField, origin: NutrientOrigin): NutrientEvidence["method"] {
  if (profile.status === "estimated") return "estimated";
  if (origin === "commercial-label") return "transcribed";
  if (origin === "user-entered") return "user-entered";
  // The USDA per-serving profile is arithmetically derived from the 100 g one.
  if (profile.basis === "serving" && /^derived from/i.test(profile.notes)) return "derived";
  // Energy from kJ or sodium from g inside an imported profile is a conversion.
  if (origin === "estimated-conversion") return "converted";
  void field;
  return "measured";
}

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
