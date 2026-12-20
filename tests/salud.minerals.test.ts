import { describe, expect, it, vi } from "vitest";

// data.ts reads expo-constants at module load; stub it so vitest can parse the catalog.
vi.mock("expo-constants", () => ({ default: { expoConfig: { extra: {} } } }));

import { FOOD_NUTRITION, type NutrientProfile } from "../lib/salud/data";
import { normalizeMealLogEntries, entryNutrients, dailyTotals } from "../lib/salud/diary-utils";
import { NUTRIENT_FIELD_NAMES, NUTRIENT_FIELDS, evidenceForField } from "../lib/salud/nutrition";
import { classifyNutrientOrigin, profileHasAnyValue } from "../lib/salud/sources";
import { offProductToScanned, type OffProduct } from "../lib/salud/scanner-utils";
import { usdaFoodToProfiles, type UsdaFood } from "../lib/salud/usda";

// Synthetic fixtures for mapping tests only, not nutrition claims.
const base: NutrientProfile = {
  basis: "100g", servingSizeGrams: null, energyKcal: 100, proteinG: 9, carbohydratesG: 20,
  sugarsG: null, fatG: 1, saturatedFatG: null, fiberG: 8, sodiumMg: 6,
  potassiumMg: 310, magnesiumMg: 36, calciumMg: 19,
  status: "verified", sourceName: "USDA FoodData Central", sourceId: "1", sourceUrl: null,
  accessedAt: "2026-12-11", preparation: null, notes: "",
};

describe("Fase 21.3.1 — tres minerales en el contrato nutricional", () => {
  it("expone los 11 nutrientes con unidad mg para los tres minerales", () => {
    expect(NUTRIENT_FIELD_NAMES).toHaveLength(11);
    expect(NUTRIENT_FIELD_NAMES).toEqual(expect.arrayContaining(["potassiumMg", "magnesiumMg", "calciumMg"]));
    for (const field of ["potassiumMg", "magnesiumMg", "calciumMg"] as const) {
      expect(NUTRIENT_FIELDS.find((f) => f.field === field)?.unit).toBe("mg");
    }
  });

  it("conserva los 42 alimentos con perfiles históricos válidos y minerales null (N/D, nunca 0)", () => {
    expect(Object.keys(FOOD_NUTRITION)).toHaveLength(42);
    for (const record of Object.values(FOOD_NUTRITION)) {
      for (const profile of record.profiles) {
        expect(profile.potassiumMg === null || typeof profile.potassiumMg === "number").toBe(true);
        expect(profile.magnesiumMg === null || typeof profile.magnesiumMg === "number").toBe(true);
        expect(profile.calciumMg === null || typeof profile.calciumMg === "number").toBe(true);
      }
    }
  });

  it("normaliza minerales por perfil y rechaza valores fuera de rango", () => {
    const normalize = (raw: Record<string, unknown>) =>
      normalizeMealLogEntries([{ id: "e1", memberId: "m1", date: "2026-12-11", mealType: "lunch", foodId: "f1", name: "A", amountGrams: 100, profile: raw }])[0]?.profile;

    const ok = normalize({ ...base, potassiumMg: 310, magnesiumMg: 36, calciumMg: 19 });
    expect(ok?.potassiumMg).toBe(310);
    expect(ok?.magnesiumMg).toBe(36);
    expect(ok?.calciumMg).toBe(19);

    // Historical profiles without the three fields normalize to null (N/D), never 0.
    const legacy = normalize({ ...base, potassiumMg: undefined, magnesiumMg: undefined, calciumMg: undefined });
    expect(legacy?.potassiumMg).toBeNull();
    expect(legacy?.magnesiumMg).toBeNull();
    expect(legacy?.calciumMg).toBeNull();

    const bad = normalize({ ...base, potassiumMg: -1, magnesiumMg: 1e9, calciumMg: "x" });
    expect(bad?.potassiumMg).toBeNull();
    expect(bad?.magnesiumMg).toBeNull();
    expect(bad?.calciumMg).toBeNull();
  });

  it("escala los minerales al consumir gramos y a totales diarios; null permanece null", () => {
    const e = entryNutrients({
      id: "e1", memberId: "m1", date: "2026-12-11", mealType: "lunch",
      foodId: "f1", name: "Fixture", amountGrams: 200, profile: base,
    });
    expect(e.potassiumMg).toBe(620);
    expect(e.magnesiumMg).toBe(72);
    expect(e.calciumMg).toBe(38);

    const withMissing = entryNutrients({
      id: "e2", memberId: "m1", date: "2026-12-11", mealType: "dinner",
      foodId: "f1", name: "Fixture", amountGrams: 100, profile: { ...base, potassiumMg: null },
    });
    expect(withMissing.potassiumMg).toBeNull();

    const totals = dailyTotals([
      { id: "e1", memberId: "m1", date: "2026-12-11", mealType: "lunch", foodId: "f1", name: "A", amountGrams: 100, profile: base },
      { id: "e2", memberId: "m1", date: "2026-12-11", mealType: "dinner", foodId: "f1", name: "B", amountGrams: 100, profile: base },
    ], "m1", "2026-12-11");
    expect(totals.totals.potassiumMg).toBe(620);
    expect(totals.totals.magnesiumMg).toBe(72);
    expect(totals.totals.calciumMg).toBe(38);
    expect(totals.complete.potassiumMg).toBe(true);
  });

  it("cuenta los minerales como valores presentes en el perfil", () => {
    const onlyCalcium: NutrientProfile = {
      ...base, energyKcal: null, proteinG: null, carbohydratesG: null, fatG: null,
      fiberG: null, sodiumMg: null, potassiumMg: null, magnesiumMg: null, calciumMg: 120,
    };
    expect(profileHasAnyValue(onlyCalcium)).toBe(true);
  });

  it("la evidencia individual de un mineral gana sobre la del perfil", () => {
    const profile: NutrientProfile = {
      ...base,
      nutrientEvidence: {
        potassiumMg: {
          sourceId: "usda-fdc", recordId: "999001", nutrientCode: "306", sourceName: "USDA FoodData Central",
          origin: "official-source", method: "measured", accessedAt: "2026-12-11", status: "verified",
        },
      },
    };
    const ev = evidenceForField(profile, "potassiumMg");
    expect(ev?.nutrientCode).toBe("306");
    expect(ev?.method).toBe("measured");
    // Without individual evidence, the profile-level source is inherited.
    const inherited = evidenceForField(profile, "calciumMg");
    expect(inherited?.sourceId).toBe("1");
    // A missing value has no evidence at all.
    expect(evidenceForField({ ...profile, magnesiumMg: null }, "magnesiumMg")).toBeNull();
  });

  it("clasifica el origen de un perfil con minerales y evidencia individual", () => {
    expect(classifyNutrientOrigin(base)).toBe("official-source");
    expect(profileHasAnyValue({ ...base, potassiumMg: null, magnesiumMg: null, calciumMg: null })).toBe(true);
  });
});

describe("Fase 21.3.1 — adaptadores de minerales", () => {
  it("USDA: mapea potasio, magnesio y calcio por id, número y nombre, con evidencia individual", () => {
    const food: UsdaFood = {
      fdcId: 999002,
      description: "Fixture food",
      foodNutrients: [
        { nutrientId: 1008, nutrientName: "Energy", unitName: "kcal", value: 100 },
        { nutrientId: 1003, nutrientName: "Protein", unitName: "g", value: 10 },
        { nutrientId: 1092, nutrientName: "Potassium, K", unitName: "mg", value: 310 },
        { nutrientId: 1090, nutrientName: "Magnesium, Mg", unitName: "mg", value: 36 },
        { nutrientId: 1087, nutrientName: "Calcium, Ca", unitName: "mg", value: 19 },
      ],
      foodPortions: [{ amount: 1, gramWeight: 200, portionDescription: "1 cup" }],
    };
    const profiles = usdaFoodToProfiles(food, "2026-12-11");
    const per100 = profiles.find((p) => p.basis === "100g");
    expect(per100?.potassiumMg).toBe(310);
    expect(per100?.magnesiumMg).toBe(36);
    expect(per100?.calciumMg).toBe(19);
    expect(per100?.nutrientEvidence?.potassiumMg).toMatchObject({
      sourceId: "usda-fdc", recordId: "999002", nutrientCode: "1092", method: "measured", status: "verified",
    });

    const serving = profiles.find((p) => p.basis === "serving");
    expect(serving?.potassiumMg).toBe(620);
    expect(serving?.magnesiumMg).toBe(72);
    expect(serving?.calciumMg).toBe(38);
    expect(serving?.nutrientEvidence?.potassiumMg?.method).toBe("derived");

    // Nutrients not reported stay null, never zero.
    const partial = usdaFoodToProfiles({ ...food, foodNutrients: [{ nutrientId: 1092, nutrientName: "Potassium, K", unitName: "mg", value: 310 }] }, "2026-12-11");
    expect(partial[0]?.magnesiumMg).toBeNull();
    expect(partial[0]?.calciumMg).toBeNull();
    expect(partial[0]?.nutrientEvidence?.magnesiumMg).toBeUndefined();
  });

  it("USDA: también reconoce los minerales por número y por nombre sin id", () => {
    const food: UsdaFood = {
      fdcId: 999003,
      description: "Fixture food",
      foodNutrients: [
        { nutrientNumber: "306", nutrientName: "Potassium, K", unitName: "mg", value: 200 },
        { nutrientName: "Magnesium, Mg", unitName: "mg", value: 25 },
        { nutrientName: "Calcium, Ca", unitName: "mg", value: 40 },
      ],
    };
    const per100 = usdaFoodToProfiles(food, "2026-12-11")[0];
    expect(per100?.potassiumMg).toBe(200);
    expect(per100?.magnesiumMg).toBe(25);
    expect(per100?.calciumMg).toBe(40);
  });

  it("Open Food Facts: lee los minerales solo si el producto los declara", () => {
    const product: OffProduct = {
      code: "4006381333931",
      product_name: "Fixture",
      nutriments: {
        "energy-kcal_100g": 100, proteins_100g: 10,
        potassium_100g: 0.31, magnesium_100g: 0.036, calcium_100g: 0.019,
      },
    };
    const p = offProductToScanned(product, "4006381333931", "2026-12-11");
    expect(p.profile.potassiumMg).toBe(310);
    expect(p.profile.magnesiumMg).toBe(36);
    expect(p.profile.calciumMg).toBe(19);

    const without = offProductToScanned({ code: "4006381333931", product_name: "Fixture", nutriments: { proteins_100g: 10 } }, "4006381333931", "2026-12-11");
    expect(without.profile.potassiumMg).toBeNull();
    expect(without.profile.magnesiumMg).toBeNull();
    expect(without.profile.calciumMg).toBeNull();
  });
});
