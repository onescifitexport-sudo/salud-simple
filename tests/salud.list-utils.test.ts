import { describe, expect, it } from "vitest";

import { mergeGroceryItems, toggleGroceryItem } from "../lib/salud/list-utils";
import type { GroceryItem } from "../lib/salud/model";

const initial: GroceryItem[] = [
  { id: "a", name: "Yogur natural", category: "dairy", quantity: 1, checked: false, source: "demo", sampleEstimate: 48 },
];

describe("salud shopping list rules", () => {
  it("merges names without accents into the same category and accumulates quantity", () => {
    const next = mergeGroceryItems(initial, [{ name: "Yogúr natural", category: "dairy", quantity: 2 }], () => "new");
    expect(next).toHaveLength(1);
    expect(next[0].quantity).toBe(3);
    expect(next[0].name).toBe("Yogur natural");
  });

  it("merges a duplicate name across categories and keeps its original category", () => {
    const next = mergeGroceryItems(initial, [{ name: "Yogúr natural", category: "other", quantity: 2 }], () => "new");
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ category: "dairy", quantity: 3 });
  });

  it("returns an item to pending when extra quantity is added after purchase", () => {
    const checked = [{ ...initial[0], checked: true }];
    const next = mergeGroceryItems(checked, [{ name: "Yogur natural", category: "dairy" }], () => "new");
    expect(next[0]).toMatchObject({ quantity: 2, checked: false });
  });

  it("toggles only the requested item and leaves the input unchanged", () => {
    const next = toggleGroceryItem(initial, "a");
    expect(next[0].checked).toBe(true);
    expect(initial[0].checked).toBe(false);
    expect(toggleGroceryItem(initial, "missing")).toEqual(initial);
  });
});
