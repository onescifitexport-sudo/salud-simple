import { describe, expect, it } from "vitest";
import {
  estimateRequirements,
  normalizeAgeYears,
  normalizeHeightCm,
  normalizeRestrictions,
  normalizeWeightKg,
  parseMeasureInput,
  portionScaleFor,
} from "../lib/salud/requirements-utils";
import type { FamilyMember } from "../lib/salud/model";

function member(overrides: Partial<FamilyMember> = {}): FamilyMember {
  return { id: "m1", name: "Test", allergies: [], preferences: [], ...overrides };
}

const adultFemale = member({ ageYears: 30, sex: "female", weightKg: 60, heightCm: 165 });
const adultMale = member({ ageYears: 30, sex: "male", weightKg: 60, heightCm: 165 });

describe("estimateRequirements", () => {
  it("computes Mifflin-St Jeor BMR transparently (female 30y 60kg 165cm = 1320)", () => {
    const { estimate, missing } = estimateRequirements(adultFemale);
    expect(missing).toEqual([]);
    expect(estimate?.status).toBe("estimated");
    expect(estimate?.bmrKcal).toBe(1320);
    // 1320.25 * 1.4 = 1848.35 -> 1848 (maintain, no delta)
    expect(estimate?.energyKcal).toBe(1848);
    expect(estimate?.energyRangeKcal).toEqual({ min: 1584, max: 2046 });
    expect(estimate?.proteinG).toBe(48);
    expect(estimate?.carbohydratesG).toBe(231);
    expect(estimate?.fatG).toBe(62);
    expect(estimate?.fiberG).toBe(26);
    expect(estimate?.micronutrients).toEqual({ ironMg: 18, calciumMg: 1000, vitaminDMcg: 15, vitaminCMg: 75 });
    expect(estimate?.inputs).toEqual({ ageYears: 30, sex: "female", weightKg: 60, heightCm: 165, goal: "maintain" });
  });

  it("male constant differs by +166 (no -161, +5)", () => {
    const { estimate } = estimateRequirements(adultMale);
    expect(estimate?.bmrKcal).toBe(1486);
    expect(estimate?.micronutrients.ironMg).toBe(8);
    expect(estimate?.micronutrients.vitaminCMg).toBe(90);
  });

  it("goal adjustments are explicit and never below BMR", () => {
    expect(estimateRequirements(member({ ...adultFemale, goal: "lose" })).estimate?.energyKcal).toBe(1548);
    expect(estimateRequirements(member({ ...adultFemale, goal: "gain" })).estimate?.energyKcal).toBe(2148);
    expect(estimateRequirements(member({ ...adultFemale, goal: "muscle" })).estimate?.energyKcal).toBe(1998);
    expect(estimateRequirements(member({ ...adultFemale, goal: "lose" })).estimate?.proteinG).toBe(72);
    expect(estimateRequirements(member({ ...adultFemale, goal: "muscle" })).estimate?.proteinG).toBe(96);
  });

  it("missing inputs produce no estimate and name what is missing", () => {
    const { estimate, missing } = estimateRequirements(member());
    expect(estimate).toBeNull();
    expect(missing).toEqual(["ageYears", "sex", "weightKg", "heightCm"]);
  });

  it("sex 'other'/'preferNotToSay' is never guessed into the equation", () => {
    for (const sex of ["other", "preferNotToSay"] as const) {
      const { estimate, missing } = estimateRequirements(member({ ageYears: 30, sex, weightKg: 60, heightCm: 165 }));
      expect(estimate).toBeNull();
      expect(missing).toEqual(["sex"]);
    }
  });

  it("minors get no adult estimate", () => {
    const { estimate, minor } = estimateRequirements(member({ ageYears: 12, sex: "female", weightKg: 40, heightCm: 150 }));
    expect(estimate).toBeNull();
    expect(minor).toBe(true);
  });

  it("old saved members without fase-18 fields still load (all optional)", () => {
    const legacy = { id: "old", name: "Old", allergies: ["milk"], preferences: [] } as FamilyMember;
    expect(estimateRequirements(legacy).estimate).toBeNull();
    expect(portionScaleFor(legacy)).toEqual({ scale: 1, estimated: false, energyKcal: null });
  });
});

describe("portionScaleFor", () => {
  it("scales relative to 2000 kcal and bounds the result", () => {
    const p = portionScaleFor(adultFemale);
    expect(p.estimated).toBe(true);
    expect(p.energyKcal).toBe(1848);
    expect(p.scale).toBe(0.92);
    expect(portionScaleFor(member({ ageYears: 25, sex: "male", weightKg: 120, heightCm: 190, goal: "gain" })).scale).toBeLessThanOrEqual(2.5);
  });
});

describe("normalizers", () => {
  it("rejects out-of-range body measures", () => {
    expect(normalizeAgeYears(121)).toBeNull();
    expect(normalizeAgeYears(-1)).toBeNull();
    expect(normalizeAgeYears(30.6)).toBe(31);
    expect(normalizeWeightKg(0)).toBeNull();
    expect(normalizeWeightKg(401)).toBeNull();
    expect(normalizeHeightCm(251)).toBeNull();
    expect(normalizeHeightCm("abc")).toBeNull();
  });

  it("parses comma decimals and empty text as unset", () => {
    expect(parseMeasureInput("60,5", normalizeWeightKg)).toBe(60.5);
    expect(parseMeasureInput("", normalizeWeightKg)).toBeNull();
    expect(parseMeasureInput("abc", normalizeWeightKg)).toBeNull();
  });

  it("restrictions are trimmed, de-duplicated and capped", () => {
    expect(normalizeRestrictions([" halal ", "HALAL", "", 42, "kosher"])).toEqual(["halal", "kosher"]);
    expect(normalizeRestrictions("halal")).toEqual([]);
  });
});
