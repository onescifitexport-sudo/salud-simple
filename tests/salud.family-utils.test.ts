import { describe, expect, it } from "vitest";

import { isMeatName, mealHasMeat, memberIsVegetarian, vegetarianMembers, hasAiConsent } from "../lib/salud/family-utils";
import { AI_CONSENT_KEYS, DEFAULT_AI_CONSENTS, normalizeAiConsents, type Profile } from "../lib/salud/model";

const profile = (overrides: Partial<Profile> = {}): Profile => ({
  name: "Alex", city: "", familySize: 2, currency: "MXN", budget: 1200,
  members: [
    { id: "m1", name: "Sofía", allergies: [], preferences: ["Vegetariana"] },
    { id: "m2", name: "Alex", allergies: ["huevo"], preferences: [] },
  ],
  useFamilyContext: true, aiConsents: { ...DEFAULT_AI_CONSENTS },
  country: "", units: "metric", syncEnabled: false, calorieGoalKcal: null, proteinGoalG: null, ...overrides,
});

describe("vegetarian preferences", () => {
  it("detects meat across Spanish/English names and ignores plants/dairy", () => {
    expect(isMeatName("Salmón")).toBe(true);
    expect(isMeatName("Pechuga de pollo")).toBe(true);
    expect(isMeatName("Atún en agua")).toBe(true);
    expect(isMeatName("Chicken breast")).toBe(true);
    expect(isMeatName("Yogur natural")).toBe(false);
    expect(isMeatName("Lentejas")).toBe(false);
    expect(isMeatName("Pan de pavo vegetal")).toBe(true); // name match: verify label
  });

  it("flags meals containing meat ingredients", () => {
    expect(mealHasMeat(["Salmón", "Quinoa"])).toBe(true);
    expect(mealHasMeat(["Arándanos", "Nueces"])).toBe(false);
  });

  it("accepts both language labels for the vegetarian preference", () => {
    expect(memberIsVegetarian({ id: "m", name: "A", allergies: [], preferences: ["Vegetarian"] })).toBe(true);
    expect(memberIsVegetarian({ id: "m", name: "A", allergies: [], preferences: ["vegetariana"] })).toBe(true);
    expect(memberIsVegetarian({ id: "m", name: "A", allergies: [], preferences: ["Sin gluten"] })).toBe(false);
  });

  it("applies only while family context is on", () => {
    expect(vegetarianMembers(profile()).map((m) => m.id)).toEqual(["m1"]);
    expect(vegetarianMembers(profile({ useFamilyContext: false }))).toEqual([]);
  });
});

describe("AI consents", () => {
  it("has exactly five independent keys, all off by default", () => {
    expect(AI_CONSENT_KEYS).toHaveLength(5);
    expect(Object.values(DEFAULT_AI_CONSENTS).every((value) => value === false)).toBe(true);
    const oneOn = normalizeAiConsents({ assistant: true });
    expect(oneOn.assistant).toBe(true);
    expect(AI_CONSENT_KEYS.filter((key) => key !== "assistant").every((key) => oneOn[key] === false)).toBe(true);
  });

  it("reads consent per purpose, defaulting to denied", () => {
    expect(hasAiConsent(profile({ aiConsents: { ...DEFAULT_AI_CONSENTS, assistant: true } }), "assistant")).toBe(true);
    expect(hasAiConsent(profile(), "labelReading")).toBe(false);
    const legacy = profile(); delete (legacy as Partial<Profile>).aiConsents;
    expect(hasAiConsent(legacy, "assistant")).toBe(false);
  });
});
