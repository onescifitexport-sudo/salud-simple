import { describe, expect, it } from "vitest";

import type { NutrientProfile } from "../lib/salud/data";
import {
  NUTRIENT_FIELDS,
  formatNutrientValue,
  getFoodNutrition,
  getPrimaryProfile,
  getProfileByBasis,
  hasAnyNutrientValue,
  profileHasVerifiableSource,
} from "../lib/salud/nutrition";

const unavailableProfile: NutrientProfile = {
  basis: "100g",
  servingSizeGrams: null,
  energyKcal: null,
  proteinG: null,
  carbohydratesG: null,
  sugarsG: null,
  fatG: null,
  saturatedFatG: null,
  fiberG: null,
  sodiumMg: null, potassiumMg: null, magnesiumMg: null, calciumMg: null,
  status: "unavailable",
  sourceName: null,
  sourceId: null,
  sourceUrl: null,
  accessedAt: null,
  preparation: null,
  notes: "",
};

describe("nutrition formatting", () => {
  it("renders null values as N/D, never as 0", () => {
    expect(formatNutrientValue(null, "g")).toBe("N/D");
    expect(formatNutrientValue(0, "g")).toBe("0 g");
    expect(formatNutrientValue(12.5, "kcal")).toBe("12.5 kcal");
  });

  it("reports no values for an unavailable profile", () => {
    expect(hasAnyNutrientValue(unavailableProfile)).toBe(false);
    expect(profileHasVerifiableSource(unavailableProfile)).toBe(false);
  });

  it("accepts a verified profile only with a named, dated source", () => {
    const verified: NutrientProfile = {
      ...unavailableProfile,
      status: "verified",
      energyKcal: 100,
      sourceName: "USDA FoodData Central",
      sourceId: "12345",
      accessedAt: "2026-12-11",
    };
    expect(hasAnyNutrientValue(verified)).toBe(true);
    expect(profileHasVerifiableSource(verified)).toBe(true);
    expect(profileHasVerifiableSource({ ...verified, sourceId: null })).toBe(false);
  });
});

describe("nutrition record lookup", () => {
  const records = {
    lentils: {
      foodId: "lentils",
      profiles: [
        unavailableProfile,
        { ...unavailableProfile, basis: "serving" as const, servingSizeGrams: 198 },
      ],
    },
  };

  it("returns null for unknown foods instead of inventing a profile", () => {
    expect(getFoodNutrition(records, "does-not-exist")).toBeNull();
    expect(getPrimaryProfile(null)).toBeNull();
    expect(getProfileByBasis(null, "100ml")).toBeNull();
  });

  it("selects the primary profile and profiles by basis", () => {
    const record = getFoodNutrition(records, "lentils");
    expect(getPrimaryProfile(record)?.basis).toBe("100g");
    expect(getProfileByBasis(record, "serving")?.servingSizeGrams).toBe(198);
    expect(getProfileByBasis(record, "100ml")).toBeNull();
  });

  it("covers every nutrient field exactly once", () => {
    const fields = NUTRIENT_FIELDS.map(({ field }) => field);
    expect(new Set(fields).size).toBe(fields.length);
    expect(fields).toContain("energyKcal");
    expect(fields).toContain("sodiumMg");
  });
});
