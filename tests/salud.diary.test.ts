import { describe, expect, it } from "vitest";

import type { NutrientProfile } from "../lib/salud/data";
import {
  dailyTotals,
  entryNutrients,
  expiringPantryItems,
  goalProgress,
  normalizeMealLogEntries,
  normalizePantryItems,
  pantryStatus,
  sortPantry,
  type NewMealLogEntry,
} from "../lib/salud/diary-utils";

const profile: NutrientProfile = {
  basis: "100g", servingSizeGrams: null,
  energyKcal: 114, proteinG: 9.02, carbohydratesG: 19.5, sugarsG: null,
  fatG: 2, saturatedFatG: null, fiberG: 3, sodiumMg: 238, potassiumMg: null, magnesiumMg: null, calciumMg: null,
  status: "verified", sourceName: "USDA FoodData Central", sourceId: "175254",
  sourceUrl: null, accessedAt: "2026-01-01", preparation: null, notes: "test fixture",
};

function entry(partial: Partial<NewMealLogEntry> = {}): NewMealLogEntry {
  return {
    memberId: "member-1", date: "2026-06-01", mealType: "lunch",
    foodId: "fdc-1", name: "Test food", amountGrams: 200, profile, ...partial,
  };
}

describe("diary entry nutrients", () => {
  it("scales per-100g values by the logged amount", () => {
    const [logged] = normalizeMealLogEntries([{ id: "a", ...entry() }]);
    const nutrients = entryNutrients(logged);
    expect(nutrients.energyKcal).toBe(228);
    expect(nutrients.proteinG).toBe(18);
    expect(nutrients.sugarsG).toBeNull();
  });

  it("scales serving-basis profiles by serving size", () => {
    const serving: NutrientProfile = { ...profile, basis: "serving", servingSizeGrams: 50, energyKcal: 100 };
    const [logged] = normalizeMealLogEntries([{ id: "a", ...entry({ profile: serving, amountGrams: 150 }) }]);
    expect(entryNutrients(logged).energyKcal).toBe(300);
  });

  it("keeps nutrients N/D without profile or amount", () => {
    const [noProfile] = normalizeMealLogEntries([{ id: "a", ...entry({ profile: null }) }]);
    const [noAmount] = normalizeMealLogEntries([{ id: "b", ...entry({ amountGrams: null }) }]);
    expect(entryNutrients(noProfile).energyKcal).toBeNull();
    expect(entryNutrients(noAmount).energyKcal).toBeNull();
  });
});

describe("daily totals", () => {
  it("filters by member and date and flags incomplete fields", () => {
    const entries = normalizeMealLogEntries([
      { id: "a", ...entry() },
      { id: "b", ...entry({ name: "Sin datos", profile: null, amountGrams: 100 }) },
      { id: "c", ...entry({ memberId: "member-2" }) },
      { id: "d", ...entry({ date: "2026-06-02" }) },
    ]);
    const totals = dailyTotals(entries, "member-1", "2026-06-01");
    expect(totals.count).toBe(2);
    expect(totals.totals.energyKcal).toBe(228);
    expect(totals.complete.energyKcal).toBe(false);
    expect(totals.complete.sugarsG).toBe(false);
  });

  it("is complete when every entry has the field", () => {
    const entries = normalizeMealLogEntries([{ id: "a", ...entry() }]);
    const totals = dailyTotals(entries, "member-1", "2026-06-01");
    expect(totals.complete.energyKcal).toBe(true);
    expect(totals.complete.sugarsG).toBe(false);
  });

  it("returns null totals for an empty day", () => {
    const totals = dailyTotals([], "member-1", "2026-06-01");
    expect(totals.count).toBe(0);
    expect(totals.totals.energyKcal).toBeNull();
  });
});

describe("meal log normalization", () => {
  it("drops bad dates, meal types and empty names", () => {
    const entries = normalizeMealLogEntries([
      { id: "ok", ...entry() },
      { id: "bad-date", ...entry({ date: "2026-02-30" }) },
      { id: "bad-type", ...entry({ mealType: "brunch" as never }) },
      { id: "bad-name", ...entry({ name: "  " }) },
      null, "junk",
    ]);
    expect(entries.map((e) => e.id)).toEqual(["ok"]);
  });

  it("drops an invalid profile instead of guessing values", () => {
    const [logged] = normalizeMealLogEntries([{ id: "a", ...entry({ profile: { basis: "handful", energyKcal: 999 } as unknown as NutrientProfile }) }]);
    expect(logged.profile).toBeNull();
  });
});

describe("goal progress", () => {
  it("is null without goal or total and capped at 1", () => {
    expect(goalProgress(500, null)).toBeNull();
    expect(goalProgress(null, 2000)).toBeNull();
    expect(goalProgress(1000, 2000)).toBe(0.5);
    expect(goalProgress(3000, 2000)).toBe(1);
  });
});

describe("pantry", () => {
  const today = "2026-06-01";

  it("classifies expiry statuses at the boundaries", () => {
    const items = normalizePantryItems([
      { id: "exp", name: "Leche", expiresOn: "2026-05-31" },
      { id: "today", name: "Pan", expiresOn: "2026-06-01" },
      { id: "soon7", name: "Yogur", expiresOn: "2026-06-08" },
      { id: "ok8", name: "Arroz", expiresOn: "2026-06-09" },
      { id: "nodate", name: "Sal" },
    ]);
    expect(pantryStatus(items[0], today)).toEqual({ status: "expired", days: -1 });
    expect(pantryStatus(items[1], today).status).toBe("expiringSoon");
    expect(pantryStatus(items[2], today).status).toBe("expiringSoon");
    expect(pantryStatus(items[3], today).status).toBe("ok");
    expect(pantryStatus(items[4], today)).toEqual({ status: "noDate", days: null });
  });

  it("sorts expired first and undated last; expiring list feeds shopping", () => {
    const items = normalizePantryItems([
      { id: "nodate", name: "Sal" },
      { id: "ok", name: "Arroz", expiresOn: "2026-07-01" },
      { id: "soon", name: "Yogur", expiresOn: "2026-06-05" },
      { id: "exp", name: "Leche", expiresOn: "2026-05-20" },
    ]);
    expect(sortPantry(items, today).map((i) => i.id)).toEqual(["exp", "soon", "ok", "nodate"]);
    expect(expiringPantryItems(items, today).map((i) => i.id)).toEqual(["exp", "soon"]);
  });

  it("normalizes quantity/category and nulls invalid expiry dates", () => {
    const [item] = normalizePantryItems([{ name: "Huevos", quantity: "12", unit: "pzs", category: "weird", expiresOn: "next week" }]);
    expect(item.quantity).toBe(12);
    expect(item.category).toBe("other");
    expect(item.expiresOn).toBeNull();
  });
});
