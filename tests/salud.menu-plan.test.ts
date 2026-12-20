import { describe, expect, it } from "vitest";
import {
  aggregateHouseholdNeeds,
  buildMemberDayPlan,
  findSubstitutions,
  restrictionConflicts,
  shoppingFromPlans,
  type GetProfileForFood,
} from "../lib/salud/menu-plan-utils";
import type { FoodCard, Meal, NutrientProfile } from "../lib/salud/data";

// Local fixtures mirror MEALS/FOODS shapes: importing data.ts values would
// pull expo-constants into vitest (existing tests only import its types).
const MEALS: Meal[] = [
  { id: "berry-bowl", title: "Bowl", titleEn: "Bowl", mealType: "breakfast", minutes: 5, description: "", descriptionEn: "", imageEmoji: "x", ingredients: [
    { name: "Yogur natural", category: "dairy", quantity: 1 },
    { name: "Arándanos", category: "produce", quantity: 1 },
    { name: "Nueces", category: "staples", quantity: 1 },
  ]},
  { id: "salmon-plate", title: "Salmon", titleEn: "Salmon", mealType: "lunch", minutes: 15, description: "", descriptionEn: "", imageEmoji: "x", ingredients: [
    { name: "Salmón", category: "proteins", quantity: 1 },
    { name: "Quinoa", category: "staples", quantity: 1 },
    { name: "Aguacate", category: "produce", quantity: 1 },
    { name: "Hojas verdes", category: "produce", quantity: 1 },
  ]},
  { id: "chicken", title: "Chicken", titleEn: "Chicken", mealType: "dinner", minutes: 20, description: "", descriptionEn: "", imageEmoji: "x", ingredients: [
    { name: "Pechuga de pollo", category: "proteins", quantity: 1 },
    { name: "Camote", category: "produce", quantity: 1 },
    { name: "Hojas verdes", category: "produce", quantity: 1 },
  ]},
];
const FOODS: FoodCard[] = [
  { id: "greek-yogurt", title: "Yogur griego natural", titleEn: "Plain Greek yogurt", category: "Lácteo fermentado", categoryEn: "Fermented dairy", note: "", noteEn: "", status: "reference", emoji: "x" },
  { id: "lentils", title: "Lentejas cocidas", titleEn: "Cooked lentils", category: "Legumbre", categoryEn: "Legume", note: "", noteEn: "", status: "estimated", emoji: "x" },
  { id: "oats", title: "Avena", titleEn: "Oats", category: "Cereal", categoryEn: "Grain", note: "", noteEn: "", status: "unavailable", emoji: "x" },
];
import type { FamilyMember, PantryItem } from "../lib/salud/model";

const noProfiles: GetProfileForFood = () => null;

function servingProfile(overrides: Partial<NutrientProfile> = {}): NutrientProfile {
  return {
    basis: "serving", servingSizeGrams: 150, energyKcal: 100, proteinG: 10,
    carbohydratesG: 5, sugarsG: null, fatG: 3, saturatedFatG: null, fiberG: null,
    sodiumMg: 40, potassiumMg: null, magnesiumMg: null, calciumMg: null, status: "verified", sourceName: "USDA FoodData Central", sourceId: "1",
    sourceUrl: null, accessedAt: "2026-06-01", preparation: null, notes: "", ...overrides,
  };
}

function member(overrides: Partial<FamilyMember> = {}): FamilyMember {
  return { id: "m1", name: "Test", allergies: [], preferences: [], ...overrides };
}

const base = { meals: MEALS, foods: FOODS, getProfileForFood: noProfiles, applyPreferences: true };

describe("buildMemberDayPlan", () => {
  it("allergy guard rejects the meal and names the conflict", () => {
    const plan = buildMemberDayPlan(member({ allergies: ["salmón"] }), base);
    const lunch = plan.meals.find((m) => m.mealType === "lunch");
    expect(lunch?.suitable).toBe(false);
    expect(lunch?.rejections[0]?.type).toBe("allergy");
    const breakfast = plan.meals.find((m) => m.mealType === "breakfast");
    expect(breakfast?.suitable).toBe(true);
  });

  it("vegetarian preference rejects meat meals; allergy still applies with family context off", () => {
    const veg = buildMemberDayPlan(member({ preferences: ["Vegetariana"] }), base);
    expect(veg.meals.find((m) => m.mealType === "dinner")?.suitable).toBe(false);
    expect(veg.meals.find((m) => m.mealType === "breakfast")?.suitable).toBe(true);

    const noContext = buildMemberDayPlan(member({ preferences: ["Vegetariana"], allergies: ["salmón"] }), { ...base, applyPreferences: false });
    expect(noContext.meals.find((m) => m.mealType === "dinner")?.suitable).toBe(true);
    expect(noContext.meals.find((m) => m.mealType === "lunch")?.suitable).toBe(false);
  });

  it("cultural restrictions reject pork meals and vegan rejects dairy/egg/meat", () => {
    const halal = member({ restrictions: ["halal"] });
    expect(restrictionConflicts(halal, ["Cerdo asado", "Arroz"])).toEqual(["halal"]);
    expect(restrictionConflicts(halal, ["Pollo", "Arroz"])).toEqual([]);

    const veganPlan = buildMemberDayPlan(member({ restrictions: ["vegan"] }), base);
    // berry bowl has yogurt (dairy) -> rejected; chicken dinner has meat -> rejected
    expect(veganPlan.meals.every((m) => !m.suitable)).toBe(true);
  });

  it("portion scale comes from the energy estimate and scales quantities", () => {
    const plan = buildMemberDayPlan(member({ ageYears: 30, sex: "female", weightKg: 60, heightCm: 165 }), base);
    expect(plan.energyEstimateKcal).toBe(1848);
    const breakfast = plan.meals.find((m) => m.mealType === "breakfast");
    expect(breakfast?.portionScale).toBe(0.92);
    expect(breakfast?.portionEstimated).toBe(true);

    const generic = buildMemberDayPlan(member(), base);
    expect(generic.energyEstimateKcal).toBeNull();
    expect(generic.meals[0]?.portionScale).toBe(1);
    expect(generic.meals[0]?.portionEstimated).toBe(false);
  });

  it("nutrition is N/D with named unmatched ingredients when no usable profile exists", () => {
    const plan = buildMemberDayPlan(member(), base);
    const breakfast = plan.meals.find((m) => m.mealType === "breakfast");
    expect(breakfast?.nutrients).toBeNull();
    expect(breakfast?.unmatchedIngredients).toContain("Yogur natural");
  });

  it("serving-basis verified profiles sum into meal nutrients; nulls stay N/D per field", () => {
    const foods: FoodCard[] = [
      { id: "yogur-natural", title: "Yogur natural", titleEn: "Plain yogurt", category: "Dairy", categoryEn: "Dairy", note: "", noteEn: "", status: "reference", emoji: "🥣" },
    ];
    const plan = buildMemberDayPlan(member(), { meals: MEALS, foods, getProfileForFood: () => servingProfile(), applyPreferences: true });
    const breakfast = plan.meals.find((m) => m.mealType === "breakfast");
    expect(breakfast?.nutrients?.energyKcal).toBe(100);
    expect(breakfast?.nutrients?.proteinG).toBe(10);
    expect(breakfast?.nutrients?.sugarsG).toBeNull();
    expect(breakfast?.unmatchedIngredients).toEqual(["Arándanos", "Nueces"]);
  });
});

describe("household aggregation and pantry-aware shopping", () => {
  const planA = buildMemberDayPlan(member({ id: "a" }), base);
  const planB = buildMemberDayPlan(member({ id: "b" }), base);

  it("de-duplicates shared ingredients across members", () => {
    const needs = aggregateHouseholdNeeds([planA, planB]);
    const greens = needs.find((n) => n.normalizedName === "hojas verdes");
    expect(greens?.quantity).toBe(4); // lunch + dinner, x2 members
    expect(needs.filter((n) => n.normalizedName === "hojas verdes")).toHaveLength(1);
  });

  it("deducts non-expired count-unit pantry stock and never expired stock", () => {
    const pantry: PantryItem[] = [
      { id: "p1", name: "Yogur natural", quantity: 2, unit: "u", category: "dairy", expiresOn: "2099-01-01", addedOn: "2026-01-01" },
      { id: "p2", name: "Arándanos", quantity: 5, unit: "u", category: "produce", expiresOn: "2000-01-01", addedOn: "2020-01-01" },
    ];
    const { toBuy, coveredByPantry } = shoppingFromPlans([planA], pantry, "2026-06-01");
    expect(coveredByPantry).toContain("Yogur natural");
    expect(toBuy.some((i) => i.name === "Yogur natural")).toBe(false);
    expect(toBuy.some((i) => i.name === "Arándanos")).toBe(true);
  });

  it("gram-unit pantry stock is not subtracted from unit counts (no invented conversion)", () => {
    const pantry: PantryItem[] = [
      { id: "p1", name: "Quinoa", quantity: 500, unit: "g", category: "staples", expiresOn: null, addedOn: "2026-01-01" },
    ];
    const { toBuy, coveredByPantry } = shoppingFromPlans([planA], pantry, "2026-06-01");
    expect(coveredByPantry).not.toContain("Quinoa");
    expect(toBuy.find((i) => i.name === "Quinoa")?.quantity).toBe(1);
  });
});

describe("findSubstitutions", () => {
  it("only returns catalog foods from the same category (never invented products)", () => {
    expect(findSubstitutions("Yogur griego natural", FOODS)).toEqual([]);
    const custom: FoodCard[] = [
      { id: "a", title: "Leche", titleEn: "Milk", category: "Dairy", categoryEn: "Dairy", note: "", noteEn: "", status: "reference", emoji: "🥛" },
      { id: "b", title: "Yogur", titleEn: "Yogurt", category: "Dairy", categoryEn: "Dairy", note: "", noteEn: "", status: "reference", emoji: "🥣" },
      { id: "c", title: "Pollo", titleEn: "Chicken", category: "Meat", categoryEn: "Meat", note: "", noteEn: "", status: "reference", emoji: "🍗" },
    ];
    expect(findSubstitutions("Leche", custom).map((f) => f.id)).toEqual(["b"]);
  });
});
