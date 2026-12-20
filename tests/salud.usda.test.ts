import { describe, expect, it } from "vitest";

import { pickUsdaHit, usdaFoodToProfiles, type UsdaFood } from "../lib/salud/usda";
import { mergeRemoteProfiles, selectDisplayProfile, formatNutrientValue } from "../lib/salud/nutrition";
import { formatHouseholdMoney, normalizeCurrencyCode } from "../lib/salud/model";
import type { NutrientProfile } from "../lib/salud/data";

// Fixture shaped like a USDA FoodData Central search hit (Foundation food).
// Values are synthetic fixtures for mapping tests only, not nutrition claims.
const fixture: UsdaFood = {
  fdcId: 999001,
  description: "Lentils, mature seeds, cooked, boiled, without salt (fixture)",
  foodNutrients: [
    { nutrientId: 1008, nutrientName: "Energy", unitName: "kcal", value: 116 },
    { nutrientId: 1062, nutrientName: "Energy", unitName: "kJ", value: 486 },
    { nutrientId: 1003, nutrientName: "Protein", unitName: "g", value: 9.02 },
    { nutrientId: 1005, nutrientName: "Carbohydrate, by difference", unitName: "g", value: 20.13 },
    { nutrientId: 1004, nutrientName: "Total lipid (fat)", unitName: "g", value: 0.38 },
    { nutrientId: 1079, nutrientName: "Fiber, total dietary", unitName: "g", value: 7.9 },
    { nutrientId: 1093, nutrientName: "Sodium, Na", unitName: "mg", value: 2 },
  ],
  foodPortions: [{ amount: 1, gramWeight: 198, portionDescription: "1 cup" }],
};

describe("usdaFoodToProfiles", () => {
  it("maps per-100g nutrients, ignoring kJ energy", () => {
    const profiles = usdaFoodToProfiles(fixture, "2026-12-11");
    const per100 = profiles.find((p) => p.basis === "100g");
    expect(per100?.energyKcal).toBe(116);
    expect(per100?.proteinG).toBe(9.02);
    expect(per100?.sodiumMg).toBe(2);
    // Not reported by the fixture: stays null (N/D), never invented.
    expect(per100?.sugarsG).toBeNull();
    expect(per100?.saturatedFatG).toBeNull();
    expect(per100?.sourceName).toBe("USDA FoodData Central");
    expect(per100?.sourceId).toBe("999001");
    expect(per100?.sourceUrl).toBe("https://fdc.nal.usda.gov/food-details/999001/nutrients");
    expect(per100?.accessedAt).toBe("2026-12-11");
    expect(per100?.status).toBe("verified");
  });

  it("derives a serving profile only from a declared portion gram weight", () => {
    const profiles = usdaFoodToProfiles(fixture, "2026-12-11");
    const serving = profiles.find((p) => p.basis === "serving");
    expect(serving?.servingSizeGrams).toBe(198);
    expect(serving?.energyKcal).toBeCloseTo(229.7, 1);
    expect(profiles.some((p) => p.basis === "100ml")).toBe(false);
  });

  it("returns no profiles without an fdcId or any usable value", () => {
    expect(usdaFoodToProfiles({ description: "x" }, "2026-12-11")).toEqual([]);
    expect(usdaFoodToProfiles({ fdcId: 1, foodNutrients: [{ nutrientName: "Energy", value: -5 }] }, "2026-12-11")).toEqual([]);
  });

  it("supports legacy nutrient numbers", () => {
    const profiles = usdaFoodToProfiles(
      { fdcId: 42, foodNutrients: [{ nutrientNumber: "208", value: 52 }, { nutrientNumber: "307", value: 1 }] },
      "2026-12-11",
    );
    expect(profiles[0]?.energyKcal).toBe(52);
    expect(profiles[0]?.sodiumMg).toBe(1);
  });
});

describe("mergeRemoteProfiles", () => {
  const localUnavailable: NutrientProfile = {
    basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
    carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
    fiberG: null, sodiumMg: null, potassiumMg: null, magnesiumMg: null, calciumMg: null, status: "unavailable", sourceName: null,
    sourceId: null, sourceUrl: null, accessedAt: null, preparation: null, notes: "",
  };

  it("replaces unavailable local profiles with usable remote ones", () => {
    const remote = usdaFoodToProfiles(fixture, "2026-12-11");
    const merged = mergeRemoteProfiles({ foodId: "lentils", profiles: [localUnavailable] }, remote, "lentils");
    expect(merged?.profiles).toHaveLength(2);
    expect(selectDisplayProfile(merged)?.energyKcal).toBe(116);
  });

  it("keeps the local record when the remote profile has no verifiable source", () => {
    const local = { foodId: "lentils", profiles: [localUnavailable] };
    const unsourced = [{ ...localUnavailable, energyKcal: 999 }];
    expect(mergeRemoteProfiles(local, unsourced, "lentils")).toBe(local);
    expect(mergeRemoteProfiles(local, [], "lentils")).toBe(local);
  });
});

describe("pickUsdaHit", () => {
  const branded: UsdaFood = { fdcId: 1, dataType: "Branded", description: "Brand lentils soup" };
  const srLegacy: UsdaFood = { fdcId: 2, dataType: "SR Legacy", description: "Lentils, cooked" };
  const foundation: UsdaFood = { fdcId: 3, dataType: "Foundation", description: "Lentils, mature seeds, raw" };

  it("prefers Foundation, then SR Legacy, over Branded hits", () => {
    expect(pickUsdaHit([branded, srLegacy])?.fdcId).toBe(2);
    expect(pickUsdaHit([branded, srLegacy, foundation])?.fdcId).toBe(3);
    expect(pickUsdaHit([])).toBeNull();
  });

  it("falls back to USDA ranking when only branded hits exist", () => {
    expect(pickUsdaHit([branded])?.fdcId).toBe(1);
  });
});

describe("household currency", () => {
  it("normalizes ISO codes and falls back to MXN", () => {
    expect(normalizeCurrencyCode("usd")).toBe("USD");
    expect(normalizeCurrencyCode("mx")).toBe("MXN");
    expect(normalizeCurrencyCode(undefined)).toBe("MXN");
    expect(formatHouseholdMoney(100, "usd", "en")).toContain("$");
  });

  it("renders unknown nutrients as N/D", () => {
    expect(formatNutrientValue(null, "g")).toBe("N/D");
  });
});
