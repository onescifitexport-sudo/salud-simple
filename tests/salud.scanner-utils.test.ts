import { describe, expect, it } from "vitest";

import { evaluateProductSafety, isValidBarcode, offProductToScanned, type OffProduct } from "../lib/salud/scanner-utils";
import type { FamilyMember } from "../lib/salud/model";

const members: FamilyMember[] = [
  { id: "m1", name: "Sofía", allergies: ["cacahuate"], preferences: ["Vegetariana"] },
  { id: "m2", name: "Alex", allergies: ["leche"], preferences: [] },
];

const full: OffProduct = {
  code: "4006381333931",
  product_name: "Peanut spread",
  product_name_es: "Crema de cacahuate",
  brands: "Fixture Brand",
  image_front_url: "https://example.org/p.jpg",
  ingredients_text_es: "Cacahuate tostado, sal",
  allergens_tags: ["en:peanuts"],
  traces_tags: [],
  nutriments: { "energy-kcal_100g": 588, proteins_100g: 25, sodium_100g: 0.3, fiber_100g: 6 },
};

describe("isValidBarcode", () => {
  it("accepts real EAN-13/EAN-8 codes and rejects bad check digits", () => {
    expect(isValidBarcode("4006381333931")).toBe(true); // EAN-13 example
    expect(isValidBarcode("96385074")).toBe(true); // EAN-8 example
    expect(isValidBarcode("4006381333932")).toBe(false);
    expect(isValidBarcode("123")).toBe(false);
    expect(isValidBarcode("")).toBe(false);
    expect(isValidBarcode("4006 3813 3393 1")).toBe(true);
  });
});

describe("offProductToScanned", () => {
  it("maps name, brand, allergens and per-100g nutrients with provenance", () => {
    const p = offProductToScanned(full, "4006381333931", "2026-12-11");
    expect(p.name).toBe("Crema de cacahuate");
    expect(p.brand).toBe("Fixture Brand");
    expect(p.allergens).toEqual(["peanuts"]);
    expect(p.profile.energyKcal).toBe(588);
    expect(p.profile.proteinG).toBe(25);
    expect(p.profile.sodiumMg).toBe(300);
    expect(p.profile.sugarsG).toBeNull(); // absent stays N/D
    expect(p.profile.status).toBe("estimated");
    expect(p.profile.sourceName).toBe("Open Food Facts");
    expect(p.profile.sourceUrl).toContain("4006381333931");
    expect(p.accessedAt).toBe("2026-12-11");
  });

  it("keeps absent fields empty instead of inventing them", () => {
    const p = offProductToScanned({ code: "96385074" }, "96385074", "2026-12-11");
    expect(p.name).toBeNull();
    expect(p.ingredientsText).toBeNull();
    expect(p.allergenInfoDeclared).toBe(false);
    expect(p.profile.energyKcal).toBeNull();
  });
});

describe("evaluateProductSafety", () => {
  it("blocks products matching a member allergy, whoever it is", () => {
    const p = offProductToScanned(full, "4006381333931", "2026-12-11");
    const safety = evaluateProductSafety(p, members);
    expect(safety.verdict).toBe("blocked");
    expect(safety.conflicts[0]?.memberName).toBe("Sofía");
  });

  it("never calls incomplete products safe", () => {
    const p = offProductToScanned({ code: "96385074", product_name: "Mystery" }, "96385074", "2026-12-11");
    expect(evaluateProductSafety(p, members).verdict).toBe("unknown");
  });

  it("is compatible only with complete allergen/ingredient information", () => {
    const ok = offProductToScanned(
      { ...full, product_name_es: "Avena", ingredients_text_es: "Avena integral", allergens_tags: [] },
      "4006381333931", "2026-12-11",
    );
    expect(evaluateProductSafety(ok, members).verdict).toBe("compatible");
  });

  it("vegetarian preference never disables allergy protection", () => {
    const p = offProductToScanned(full, "4006381333931", "2026-12-11");
    expect(evaluateProductSafety(p, members.filter((m) => m.preferences.includes("Vegetariana"))).verdict).toBe("blocked");
  });
});
