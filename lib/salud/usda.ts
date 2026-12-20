import type { NutrientField } from "./nutrition";
import type { NutrientProfile } from "./data";
import type { NutrientEvidence } from "./sources";

/**
 * Pure mapper for USDA FoodData Central payloads.
 *
 * Values are copied only when USDA returns a finite, non-negative number for
 * that nutrient. Anything missing stays null (rendered as "N/D") — this module
 * never estimates, interpolates or substitutes values. A serving profile is
 * derived arithmetically from the same source's per-100g values and its
 * declared portion gram weight; it is labelled as derived in `notes`.
 * No per-100ml profile is produced: converting grams to millilitres would
 * require a density we do not have, so we never invent one.
 */

export interface UsdaNutrient {
  nutrientId?: number;
  nutrientNumber?: string;
  nutrientName?: string;
  name?: string;
  unitName?: string;
  value?: number;
}

export interface UsdaFoodPortion {
  amount?: number;
  gramWeight?: number;
  portionDescription?: string;
}

export interface UsdaFood {
  fdcId?: number;
  description?: string;
  dataType?: string;
  foodNutrients?: UsdaNutrient[];
  foodPortions?: UsdaFoodPortion[];
}

const BY_ID: Record<number, NutrientField> = {
  1008: "energyKcal",
  1003: "proteinG",
  1005: "carbohydratesG",
  2000: "sugarsG",
  1004: "fatG",
  1258: "saturatedFatG",
  1079: "fiberG",
  1093: "sodiumMg",
  // Fase 21.3.1: minerals (mg).
  1092: "potassiumMg",
  1090: "magnesiumMg",
  1087: "calciumMg",
};

/** Legacy nutrient numbers (USDA SR) alongside RDA ids above. */
const BY_NUMBER: Record<string, NutrientField> = {
  "208": "energyKcal",
  "203": "proteinG",
  "205": "carbohydratesG",
  "269": "sugarsG",
  "204": "fatG",
  "606": "saturatedFatG",
  "291": "fiberG",
  "307": "sodiumMg",
  "306": "potassiumMg",
  "304": "magnesiumMg",
  "301": "calciumMg",
};

const BY_NAME: Array<[RegExp, NutrientField]> = [
  [/^energy$/i, "energyKcal"],
  [/^protein$/i, "proteinG"],
  [/^carbohydrate/i, "carbohydratesG"],
  [/^total sugars/i, "sugarsG"],
  [/^total lipid/i, "fatG"],
  [/^fatty acids, total saturated/i, "saturatedFatG"],
  [/^fiber/i, "fiberG"],
  [/^sodium/i, "sodiumMg"],
  [/^potassium/i, "potassiumMg"],
  [/^magnesium/i, "magnesiumMg"],
  [/^calcium/i, "calciumMg"],
];

/**
 * Picks the most trustworthy hit for a generic food query: Foundation and
 * SR Legacy foods are laboratory-analyzed reference data, so they win over
 * Branded entries (whose labels vary by product). Falls back to USDA's own
 * ranking when neither is present (e.g. a brand-name query).
 */
export function pickUsdaHit(foods: UsdaFood[]): UsdaFood | null {
  if (foods.length === 0) return null;
  const rank = (food: UsdaFood) =>
    food.dataType === "Foundation" ? 0 : food.dataType === "SR Legacy" ? 1 : 2;
  return foods.reduce((best, food) => (rank(food) < rank(best) ? food : best), foods[0]);
}

function cleanValue(value: number | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function extractNutrients(food: UsdaFood): {
  values: Record<NutrientField, number | null>;
  codes: Partial<Record<NutrientField, string>>;
} {
  const values: Record<NutrientField, number | null> = {
    energyKcal: null, proteinG: null, carbohydratesG: null, sugarsG: null,
    fatG: null, saturatedFatG: null, fiberG: null, sodiumMg: null,
    potassiumMg: null, magnesiumMg: null, calciumMg: null,
  };
  const codes: Partial<Record<NutrientField, string>> = {};
  for (const nutrient of food.foodNutrients ?? []) {
    const value = cleanValue(nutrient.value);
    if (value === null) continue;
    // Energy is also reported in kJ under a different id; only accept kcal.
    if (nutrient.unitName && !/kcal/i.test(nutrient.unitName) && /energy/i.test(nutrient.nutrientName ?? nutrient.name ?? "")) continue;
    const field =
      (nutrient.nutrientId !== undefined ? BY_ID[nutrient.nutrientId] : undefined) ??
      (nutrient.nutrientNumber ? BY_NUMBER[nutrient.nutrientNumber] : undefined) ??
      BY_NAME.find(([pattern]) => pattern.test(nutrient.nutrientName ?? nutrient.name ?? ""))?.[1];
    if (field && values[field] === null) {
      values[field] = value;
      // Original USDA nutrient id/number kept for individual traceability.
      codes[field] =
        nutrient.nutrientId !== undefined
          ? String(nutrient.nutrientId)
          : nutrient.nutrientNumber ?? (nutrient.nutrientName ?? nutrient.name ?? "");
    }
  }
  return { values, codes };
}

export function usdaFoodToProfiles(
  food: UsdaFood,
  accessedAt: string,
  preparation: string | null = null,
): NutrientProfile[] {
  if (!food.fdcId) return [];
  const { values, codes } = extractNutrients(food);
  const hasAny = Object.values(values).some((value) => value !== null);
  if (!hasAny) return [];

  const evidenceFor = (method: NutrientEvidence["method"]): Partial<Record<NutrientField, NutrientEvidence>> => {
    const out: Partial<Record<NutrientField, NutrientEvidence>> = {};
    for (const field of Object.keys(values) as NutrientField[]) {
      if (values[field] === null) continue;
      out[field] = {
        sourceId: "usda-fdc",
        recordId: String(food.fdcId),
        nutrientCode: codes[field] ?? null,
        sourceName: "USDA FoodData Central",
        origin: "official-source",
        method,
        accessedAt,
        sourceUpdatedAt: null,
        status: "verified",
      };
    }
    return out;
  };

  const base = {
    servingSizeGrams: null,
    ...values,
    nutrientEvidence: evidenceFor("measured"),
    status: "verified" as const,
    sourceName: "USDA FoodData Central",
    sourceId: String(food.fdcId),
    sourceUrl: `https://fdc.nal.usda.gov/food-details/${food.fdcId}/nutrients`,
    accessedAt,
    preparation,
  };

  const profiles: NutrientProfile[] = [
    { ...base, basis: "100g", notes: food.description ?? "" },
  ];

  const portion = (food.foodPortions ?? []).find(
    (entry) => cleanValue(entry.gramWeight) !== null && (entry.gramWeight as number) > 0,
  );
  if (portion?.gramWeight) {
    const factor = portion.gramWeight / 100;
    const scale = (value: number | null) => (value === null ? null : Math.round(value * factor * 10) / 10);
    profiles.push({
      ...base,
      basis: "serving",
      servingSizeGrams: portion.gramWeight,
      energyKcal: scale(values.energyKcal),
      proteinG: scale(values.proteinG),
      carbohydratesG: scale(values.carbohydratesG),
      sugarsG: scale(values.sugarsG),
      fatG: scale(values.fatG),
      saturatedFatG: scale(values.saturatedFatG),
      fiberG: scale(values.fiberG),
      sodiumMg: scale(values.sodiumMg),
      potassiumMg: scale(values.potassiumMg),
      magnesiumMg: scale(values.magnesiumMg),
      calciumMg: scale(values.calciumMg),
      nutrientEvidence: evidenceFor("derived"),
      notes: `Derived from USDA per-100g values for one declared portion (${portion.portionDescription ?? `${portion.gramWeight} g`}).`,
    });
  }
  return profiles;
}
