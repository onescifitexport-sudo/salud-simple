import { describe, expect, it } from "vitest";

import {
  describeAllergyConflicts,
  findAllergyConflicts,
  findListAllergyConflicts,
  foodNameMatchesAllergy,
  partitionByAllergy,
} from "../lib/salud/allergy-utils";
import type { FamilyMember, GroceryItem } from "../lib/salud/model";

const members: FamilyMember[] = [
  { id: "m1", name: "Sofía", allergies: ["cacahuate"], preferences: [] },
  { id: "m2", name: "Alex", allergies: ["Nueces", "huevo"], preferences: [] },
];

describe("salud allergy matching", () => {
  it("matches case- and accent-insensitively, in both languages of the name", () => {
    expect(foodNameMatchesAllergy("Cacahuate", "CACAHUATE")).toBe(true);
    expect(foodNameMatchesAllergy("Peanut butter", "cacahuate")).toBe(false);
  });

  it("matches Spanish plurals (huevo/huevos, nuez/nueces)", () => {
    expect(foodNameMatchesAllergy("Huevos rancheros", "huevo")).toBe(true);
    expect(foodNameMatchesAllergy("Nuez picada", "nueces")).toBe(true);
    expect(foodNameMatchesAllergy("Arándanos", "arándano")).toBe(true);
  });

  it("does not match unrelated or merely similar words", () => {
    expect(foodNameMatchesAllergy("Panela", "pan")).toBe(false);
    expect(foodNameMatchesAllergy("Avena", "avellana")).toBe(false);
    expect(foodNameMatchesAllergy("Leche de almendras", "almendra")).toBe(true);
  });

  it("reports the member and allergy behind each conflict", () => {
    const conflicts = findAllergyConflicts("Nuez picada", members);
    expect(conflicts).toEqual([{ memberId: "m2", memberName: "Alex", allergy: "Nueces" }]);
    expect(findAllergyConflicts("Avena", members)).toEqual([]);
    expect(describeAllergyConflicts(conflicts)).toBe("Alex: Nueces");
  });

  it("partitions new items into allowed and allergy-blocked", () => {
    const { allowed, blocked } = partitionByAllergy(
      [{ name: "Avena" }, { name: "Cacahuates tostados" }, { name: "Huevos" }],
      members,
    );
    expect(allowed.map((item) => item.name)).toEqual(["Avena"]);
    expect(blocked.map((entry) => entry.item.name)).toEqual(["Cacahuates tostados", "Huevos"]);
    expect(blocked[0].conflicts[0].memberName).toBe("Sofía");
  });

  it("flags conflicting items already present in the list", () => {
    const list: GroceryItem[] = [
      { id: "1", name: "Yogur natural", category: "dairy", quantity: 1, checked: false, source: "manual" },
      { id: "2", name: "Nueces", category: "other", quantity: 1, checked: true, source: "menu" },
    ];
    const flagged = findListAllergyConflicts(list, members);
    expect(flagged.map((entry) => entry.item.id)).toEqual(["2"]);
  });

  it("never blocks when no member declares allergies", () => {
    const noAllergies: FamilyMember[] = [{ id: "m1", name: "Sofía", allergies: [], preferences: [] }];
    const { allowed, blocked } = partitionByAllergy([{ name: "Cacahuate" }], noAllergies);
    expect(allowed).toHaveLength(1);
    expect(blocked).toHaveLength(0);
  });
});
