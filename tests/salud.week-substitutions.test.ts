import { describe, expect, it } from "vitest";
import {
  buildMemberDayPlan,
  buildWeekPlan,
  findVerifiedSubstitutions,
  type GetProfileForFood,
} from "../lib/salud/menu-plan-utils";
import type { FamilyMember } from "../lib/salud/model";
import type { FoodCard, Meal, NutrientProfile } from "../lib/salud/data";

// Local fixtures mirror MEALS/FOODS shapes (data.ts values pull expo-constants).
function food(overrides: Partial<FoodCard>): FoodCard {
  return { id: "x", title: "X", titleEn: "X", category: "Pescado", categoryEn: "Fish", note: "", noteEn: "", status: "unavailable", emoji: "x", ...overrides };
}
function meal(id: string, mealType: string, ingredients: string[]): Meal {
  return { id, title: id, titleEn: id, mealType, minutes: 10, description: "", descriptionEn: "", imageEmoji: "x", ingredients: ingredients.map((name) => ({ name, category: "proteins" as const, quantity: 1 })) };
}
function profile(energyKcal: number, proteinG: number): NutrientProfile {
  return { basis: "serving", servingSizeGrams: 150, energyKcal, proteinG, carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null, fiberG: null, sodiumMg: null, potassiumMg: null, magnesiumMg: null, calciumMg: null, status: "verified", sourceName: "USDA FoodData Central", sourceId: "1", sourceUrl: null, accessedAt: "2026-06-01", preparation: null, notes: "" };
}
function member(overrides: Partial<FamilyMember> = {}): FamilyMember {
  return { id: "m1", name: "Test", allergies: [], preferences: [], ...overrides };
}

const FOODS: FoodCard[] = [
  food({ id: "salmon", title: "Salmón", titleEn: "Salmon" }),
  food({ id: "hake", title: "Merluza", titleEn: "Hake" }),
  food({ id: "tuna", title: "Atún", titleEn: "Tuna", countries: ["US"] }),
  food({ id: "chicken", title: "Pollo", titleEn: "Chicken", category: "Carne", categoryEn: "Meat" }),
  food({ id: "tofu", title: "Tofu", titleEn: "Tofu", category: "Proteína vegetal", categoryEn: "Plant protein" }),
];
const profiles: Record<string, NutrientProfile> = {
  salmon: profile(200, 20),
  hake: profile(180, 18),
  tuna: profile(400, 40),
  chicken: profile(220, 22),
};
const getProfile: GetProfileForFood = (id) => profiles[id] ?? null;

describe("findVerifiedSubstitutions (fase 19)", () => {
  it("ranks verified similar foods first and never offers incompatible ones", () => {
    const subs = findVerifiedSubstitutions("Salmón", FOODS, { getProfileForFood: getProfile });
    expect(subs.map((s) => s.food.id)).toEqual(["hake", "tuna"]);
    expect(subs[0].basis).toBe("verified-nutrients");
    expect(subs[0].similarity).toBeCloseTo(0.9, 1);
  });

  it("without comparable profiles offers same-category only with null similarity", () => {
    const subs = findVerifiedSubstitutions("Salmón", FOODS, {});
    expect(subs.map((s) => s.food.id)).toEqual(expect.arrayContaining(["hake", "tuna"]));
    expect(subs.every((s) => s.similarity === null && s.basis === "same-category")).toBe(true);
  });

  it("allergy guard removes allergenic candidates even when similar", () => {
    const subs = findVerifiedSubstitutions("Salmón", FOODS, { member: member({ allergies: ["merluza"] }), getProfileForFood: getProfile });
    expect(subs.map((s) => s.food.id)).toEqual(["tuna"]);
  });

  it("country scoping hides foods sourced for other countries", () => {
    const subs = findVerifiedSubstitutions("Salmón", FOODS, { country: "CO", getProfileForFood: getProfile });
    expect(subs.map((s) => s.food.id)).toEqual(["hake"]);
  });

  it("unknown ingredient yields no substitutions", () => {
    expect(findVerifiedSubstitutions("Inexistente", FOODS, {})).toEqual([]);
  });
});

describe("buildWeekPlan (fase 19)", () => {
  const meals: Meal[] = [
    meal("b1", "breakfast", ["Avena"]),
    meal("b2", "breakfast", ["Yogur natural"]),
    meal("l1", "lunch", ["Arroz blanco cocido", "Frijoles negros cocidos"]),
    meal("d1", "dinner", ["Pechuga de pollo", "Camote"]),
    meal("d2", "dinner", ["Merluza", "Papa"]),
  ];
  const opts = { meals, foods: FOODS, getProfileForFood: getProfile, applyPreferences: true };

  it("rotates suitable meals across 7 days deterministically", () => {
    const week = buildWeekPlan(member(), opts);
    expect(week.days).toHaveLength(7);
    expect(week.days[0].selected.map((p) => p.meal.id)).toContain("b1");
    expect(week.days[1].selected.map((p) => p.meal.id)).toContain("b2");
    expect(week.days[2].selected.map((p) => p.meal.id)).toContain("b1");
    expect(week.days.every((d) => d.selected.every((p) => p.suitable))).toBe(true);
    expect(week.dayPlans).toHaveLength(7);
  });

  it("reports ingredients reused on 3+ days", () => {
    const week = buildWeekPlan(member(), opts);
    expect(week.reusedIngredients).toContain("Arroz blanco cocido");
  });

  it("allergic member never gets the allergen meal on any day", () => {
    const week = buildWeekPlan(member({ allergies: ["merluza"] }), opts);
    expect(week.days.flatMap((d) => d.selected.map((p) => p.meal.id))).not.toContain("d2");
    const reference = buildMemberDayPlan(member({ allergies: ["merluza"] }), opts);
    expect(reference.meals.find((m) => m.meal.id === "d2")?.suitable).toBe(false);
  });
});
