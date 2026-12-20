import { describe, expect, it } from "vitest";

import { catalogSummary, filterFoodsByCountry, foodAppliesToCountry, normalizeCountryCode, profileProvenance } from "../lib/salud/catalog-utils";
import type { FoodCard, NutrientProfile } from "../lib/salud/data";
import { getPrimaryProfile } from "../lib/salud/nutrition";

const food = (overrides: Partial<FoodCard> = {}): FoodCard => ({
  id: "f1", title: "Lentejas", titleEn: "Lentils", category: "Legumbres", categoryEn: "Legumes",
  note: "", noteEn: "", status: "reference", emoji: "🫘", ...overrides,
});

const profile = (overrides: Partial<NutrientProfile> = {}): NutrientProfile => ({
  basis: "100g", servingSizeGrams: null, energyKcal: 114, proteinG: 9, carbohydratesG: 20,
  sugarsG: null, fatG: 0, saturatedFatG: null, fiberG: 8, sodiumMg: 6, potassiumMg: null, magnesiumMg: null, calciumMg: null,
  status: "verified", sourceName: "USDA FoodData Central", sourceId: "172421",
  sourceUrl: "https://fdc.nal.usda.gov/", accessedAt: "2026-06-01", preparation: null, notes: "",
  ...overrides,
});

describe("country catalog filter", () => {
  it("normalizes country codes and rejects junk", () => {
    expect(normalizeCountryCode("mx")).toBe("MX");
    expect(normalizeCountryCode("MX!")).toBe("MX");
    expect(normalizeCountryCode("M")).toBe("");
    expect(normalizeCountryCode(42)).toBe("");
    expect(normalizeCountryCode(null)).toBe("");
  });

  it("treats foods without a countries restriction as available everywhere", () => {
    expect(foodAppliesToCountry(food(), "MX")).toBe(true);
    expect(foodAppliesToCountry(food({ countries: [] }), "BR")).toBe(true);
    expect(foodAppliesToCountry(food(), "")).toBe(true);
  });

  it("respects explicit country restrictions without inventing them", () => {
    const esOnly = food({ countries: ["ES"] });
    expect(foodAppliesToCountry(esOnly, "ES")).toBe(true);
    expect(foodAppliesToCountry(esOnly, "MX")).toBe(false);
    expect(filterFoodsByCountry([food(), esOnly], "MX")).toHaveLength(1);
    expect(filterFoodsByCountry([food(), esOnly], "")).toHaveLength(2);
  });
});

describe("profile provenance", () => {
  it("marks a profile verifiable only with a named, identified source", () => {
    expect(profileProvenance(profile()).verifiable).toBe(true);
    expect(profileProvenance(profile({ sourceName: null })).verifiable).toBe(false);
    expect(profileProvenance(profile({ sourceId: null, sourceUrl: null })).verifiable).toBe(false);
    expect(profileProvenance(profile({ status: "unavailable", energyKcal: null })).verifiable).toBe(false);
    expect(profileProvenance(null).verifiable).toBe(false);
    expect(profileProvenance(undefined).status).toBe("unavailable");
  });

  it("summarizes the catalog without claiming unverified foods", () => {
    const records = {
      f1: { foodId: "f1", profiles: [profile()] },
      f2: { foodId: "f2", profiles: [profile({ status: "unavailable", sourceName: null, sourceId: null, energyKcal: null })] },
    };
    const summary = catalogSummary([food(), food({ id: "f2" })], records, (r) => getPrimaryProfile(r ?? null));
    expect(summary).toEqual({ total: 2, verifiable: 1, unavailable: 1 });
  });
});
