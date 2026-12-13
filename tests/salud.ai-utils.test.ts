import { describe, expect, it } from "vitest";

import {
  labelVerdict,
  sanitizeAiText,
  sanitizeLabelAnalysis,
  validateAssistantReply,
  validateMenuSuggestions,
  validateShoppingSuggestions,
  type AiFamilyMember,
  type AiFoodCandidate,
  type AiMealCandidate,
} from "../lib/salud/ai-utils";

const members: AiFamilyMember[] = [
  { name: "Luna", allergies: ["maní"], isVegetarian: false },
  { name: "Marco", allergies: [], isVegetarian: true },
];
const allergyOnly: AiFamilyMember[] = [members[0]];
const vegetarianOnly: AiFamilyMember[] = [members[1]];

const meals: AiMealCandidate[] = [
  { id: "lentil-soup", title: "Sopa de lentejas", titleEn: "Lentil soup", ingredients: [{ name: "lentejas" }, { name: "zanahoria" }] },
  { id: "peanut-noodles", title: "Fideos con maní", titleEn: "Peanut noodles", ingredients: [{ name: "fideos" }, { name: "maní" }] },
  { id: "chicken-rice", title: "Pollo con arroz", titleEn: "Chicken with rice", ingredients: [{ name: "pollo" }, { name: "arroz" }] },
];

const foods: AiFoodCandidate[] = [
  { id: "peanuts", nameEs: "Cacahuates", nameEn: "Peanuts" },
  { id: "lentils", nameEs: "Lentejas", nameEn: "Lentils" },
];

describe("AI output validation", () => {
  it("sanitizes text and caps length", () => {
    expect(sanitizeAiText("  hola\n\nmundo  ", 50)).toBe("hola mundo");
    expect(sanitizeAiText(42)).toBeNull();
    expect(sanitizeAiText("   ")).toBeNull();
    expect(validateAssistantReply("x".repeat(5_000))?.length).toBe(2_000);
  });

  it("drops menu suggestions with allergens even if the model insists", () => {
    const result = validateMenuSuggestions(
      [
        { mealId: "peanut-noodles", reason: "delicioso" },
        { mealId: "lentil-soup", reason: "rápida" },
      ],
      meals,
      allergyOnly,
    );
    expect(result.suggestions.map((s) => s.mealId)).toEqual(["lentil-soup"]);
    expect(result.excludedNames).toEqual(["Fideos con maní"]);
  });

  it("drops meat meals for vegetarian households", () => {
    const result = validateMenuSuggestions([{ mealId: "chicken-rice", reason: "ok" }], meals, vegetarianOnly);
    expect(result.suggestions).toEqual([]);
    expect(result.excludedNames).toEqual(["Pollo con arroz"]);
  });

  it("drops meals violating cultural/dietary restrictions (fase 18)", () => {
    const vegan: AiFamilyMember[] = [{ name: "Ana", allergies: [], isVegetarian: false, restrictions: ["vegan"] }];
    const result = validateMenuSuggestions(
      [
        { mealId: "chicken-rice", reason: "rico" },
        { mealId: "lentil-soup", reason: "rico" },
      ],
      meals,
      vegan,
    );
    expect(result.suggestions.map((s) => s.mealId)).toEqual(["lentil-soup"]);
    expect(result.excludedNames).toEqual(["Pollo con arroz"]);
  });

  it("drops unknown meal ids and deduplicates", () => {
    const result = validateMenuSuggestions(
      [
        { mealId: "invented-meal", reason: "x" },
        { mealId: "lentil-soup", reason: "a" },
        { mealId: "lentil-soup", reason: "b" },
      ],
      meals,
      [],
    );
    expect(result.suggestions).toHaveLength(1);
  });

  it("matches shopping suggestions against the real catalog in both languages", () => {
    const result = validateShoppingSuggestions(
      [
        { foodName: "Lentils", reason: "buenas" },
        { foodName: "Producto inventado", reason: "x" },
        { foodName: "Cacahuates", reason: "snack" },
      ],
      foods,
      [{ name: "Luna", allergies: ["cacahuate"], isVegetarian: false }],
    );
    // Peanuts matched in catalog but blocked by Luna's allergy guard.
    expect(result.suggestions.map((s) => s.foodId)).toEqual(["lentils"]);
    expect(result.excludedNames).toEqual(["Cacahuates"]);
  });

  it("computes the label verdict itself, never from model wording", () => {
    expect(labelVerdict(["maní"], true, allergyOnly).verdict).toBe("blocked");
    expect(labelVerdict([], true, allergyOnly).verdict).toBe("noDeclaredMatch");
    expect(labelVerdict([], false, allergyOnly).verdict).toBe("unknown");
  });

  it("sanitizes label analysis fields", () => {
    const analysis = sanitizeLabelAnalysis({
      declaredAllergens: [" leche ", 7, "  "],
      ingredientsText: "agua,  azúcar",
      summary: "ok",
    });
    expect(analysis.declaredAllergens).toEqual(["leche"]);
    expect(analysis.ingredientsText).toBe("agua, azúcar");
    expect(sanitizeLabelAnalysis(null).summary).toBe("");
  });
});
