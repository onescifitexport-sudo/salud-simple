import { describe, expect, it } from "vitest";

import { regionalNameFor, searchNamesForFood } from "../lib/salud/catalog-utils";
import { compatibilityLabelKey, evaluateFoodCompatibility, evaluateProductCompatibility, isBlocked } from "../lib/salud/compatibility";
import type { FoodCard, FoodNutritionRecord } from "../lib/salud/data";
import type { FamilyMember, GroceryItem, PantryItem } from "../lib/salud/model";
import { applyPantryCoverage } from "../lib/salud/pantry-list";
import { catalogSourceStats, classifyNutrientOrigin, FOOD_SOURCES, getFoodSource } from "../lib/salud/sources";
import type { ScannedProduct } from "../lib/salud/scanner-utils";

const members: FamilyMember[] = [
  { id: "m1", name: "Sofía", allergies: ["cacahuate"], preferences: ["Vegetariana"] },
  { id: "m2", name: "Alex", allergies: ["leche"], preferences: [] },
];

const today = "2026-12-11";

const grocery = (overrides: Partial<GroceryItem> = {}): GroceryItem => ({ id: "g1", name: "Huevos", category: "other", quantity: 2, checked: false, source: "manual", ...overrides });
const pantryItem = (overrides: Partial<PantryItem> = {}): PantryItem => ({ id: "p1", name: "Huevos", quantity: 6, unit: "", category: "other", expiresOn: null, addedOn: "2026-12-01", ...overrides });

describe("Fase 20 central compatibility engine", () => {
  it("blocks a food by allergy regardless of preferences context", () => {
    const result = evaluateFoodCompatibility(["Crema de cacahuate"], members);
    expect(result.verdict).toBe("conflict");
    expect(result.allergyConflicts).toHaveLength(1);
    expect(isBlocked(result)).toBe(true);
    expect(compatibilityLabelKey(result)).toBe("blocked");
  });

  it("reports a vegetarian conflict and keeps allergy protection independent of applyPreferences", () => {
    const veg = evaluateFoodCompatibility(["Carne de res"], members, true);
    expect(veg.verdict).toBe("conflict");
    expect(veg.vegetarianConflicts).toContain("Sofía");
    const allergyOff = evaluateFoodCompatibility(["Crema de cacahuate"], members, false);
    expect(allergyOff.verdict).toBe("conflict");
    expect(allergyOff.vegetarianConflicts).toHaveLength(0);
  });

  it("marks a scanned product with incomplete label info as not-verifiable, never safe", () => {
    const product: ScannedProduct = {
      barcode: "7500000000000", name: null, brand: null, imageUrl: null,
      ingredientsText: null, allergens: [], traces: [], allergenInfoDeclared: false,
      profile: {
        basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
        carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
        fiberG: null, sodiumMg: null, potassiumMg: null, magnesiumMg: null, calciumMg: null, status: "unavailable", sourceName: null,
        sourceId: null, sourceUrl: null, accessedAt: null, preparation: null, notes: "",
      },
      accessedAt: "2026-12-11",
    };
    const result = evaluateProductCompatibility(product, members);
    expect(result.verdict).toBe("not-verifiable");
    expect(result.incomplete).toBe(true);
    expect(isBlocked(result)).toBe(false);
    expect(compatibilityLabelKey(result)).toBe("unverified");
  });
});

describe("Fase 20 canonical food identity", () => {
  it("search names include regional names and aliases without merging foods", () => {
    const card: FoodCard = {
      id: "x", title: "Frijoles", titleEn: "Beans", category: "Legumbres", categoryEn: "Legumes",
      note: "", noteEn: "", status: "reference", emoji: "🫘",
      regionalNames: { MX: "Frijol", GT: "Frijol de palo" }, aliases: ["habichuela"],
    };
    expect(searchNamesForFood(card)).toContain("Frijol de palo");
    expect(regionalNameFor(card, "GT", "es")).toBe("Frijoles (Frijol de palo)");
    expect(regionalNameFor(card, "AR", "es")).toBe("Frijoles");
  });
});

describe("Fase 20 sources registry and traceability", () => {
  it("only documents real connections and never upgrades by inclusion", () => {
    expect(getFoodSource("usda-fdc")?.connection).toBe("requires-server-key");
    expect(getFoodSource("fao-infoods")?.connection).toBe("directory-only");
    expect(FOOD_SOURCES.every((s) => s.referenceUrl)).toBe(true);
    expect(FOOD_SOURCES.some((s) => /USDA_FDC_API_KEY|GOOGLE_MAPS_API_KEY/.test(s.termsNote))).toBe(true);
  });

  it("classifies empty profiles as unavailable and computes catalog stats", () => {
    expect(classifyNutrientOrigin(null)).toBe("unavailable");
    expect(classifyNutrientOrigin({ status: "verified", sourceName: "USDA" } as never)).toBe("unavailable");
    const foods: FoodCard[] = [
      { id: "a", title: "Lentejas", titleEn: "Lentils", category: "Legumbres", categoryEn: "Legumes", note: "", noteEn: "", status: "reference", emoji: "🫘", countries: ["ES", "MX"] },
      { id: "b", title: "Miso", titleEn: "Miso", category: "Otros", categoryEn: "Other", note: "", noteEn: "", status: "unavailable", emoji: "🥣" },
    ];
    const records: Record<string, FoodNutritionRecord> = {
      a: { foodId: "a", profiles: [{ basis: "100g", servingSizeGrams: null, energyKcal: 114, proteinG: 9, carbohydratesG: 20, sugarsG: null, fatG: 0, saturatedFatG: null, fiberG: 8, sodiumMg: 6, potassiumMg: null, magnesiumMg: null, calciumMg: null, status: "verified", sourceName: "USDA FoodData Central", sourceId: "172421", sourceUrl: "https://fdc.nal.usda.gov/", accessedAt: "2026-06-01", preparation: null, notes: "" }] },
      b: { foodId: "b", profiles: [] },
    };
    const stats = catalogSourceStats(foods, records);
    expect(stats.totalFoods).toBe(2);
    expect(stats.foodsWithoutVerifiableSource).toBe(1);
    expect(stats.profilesUnavailable).toBe(1);
    expect(stats.countriesCovered).toEqual(["ES", "MX"]);
  });
});

describe("Fase 20 pantry <-> shopping correspondence", () => {
  it("covers a list item with count-unit pantry stock and deducts it", () => {
    const result = applyPantryCoverage([grocery()], [pantryItem()], today);
    expect(result.covered).toEqual(["Huevos"]);
    expect(result.list).toHaveLength(0);
    expect(result.pantry[0].quantity).toBe(4);
  });

  it("never covers with kg/g/ml stock, expired stock, or insufficient quantity", () => {
    expect(applyPantryCoverage([grocery()], [pantryItem({ unit: "kg" })], today).covered).toEqual([]);
    expect(applyPantryCoverage([grocery()], [pantryItem({ expiresOn: "2026-12-01" })], today).covered).toEqual([]);
    expect(applyPantryCoverage([grocery()], [pantryItem({ quantity: 1 })], today).covered).toEqual([]);
    expect(applyPantryCoverage([grocery()], [pantryItem({ name: "Leche" })], today).covered).toEqual([]);
  });

  it("matches names only after normalization (case/accents/whitespace)", () => {
    const result = applyPantryCoverage([grocery({ name: "  HUEVOS " })], [pantryItem({ name: "huevos" })], today);
    expect(result.covered).toHaveLength(1);
  });
});
