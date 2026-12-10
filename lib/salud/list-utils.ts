import { normalizeFoodName } from "./model";
import type { GroceryItem, NewGroceryItem } from "./model";

export function mergeGroceryItems(current: GroceryItem[], incoming: NewGroceryItem[], idFactory: () => string): GroceryItem[] {
  const next = current.map((item) => ({ ...item }));
  for (const item of incoming) {
    const key = normalizeFoodName(item.name);
    const index = next.findIndex((candidate) => normalizeFoodName(candidate.name) === key);
    if (index >= 0) {
      next[index] = { ...next[index], quantity: next[index].quantity + (item.quantity ?? 1), checked: false };
    } else {
      next.push({
        id: idFactory(),
        name: item.name.trim(),
        category: item.category,
        quantity: item.quantity ?? 1,
        checked: false,
        source: item.source ?? "menu",
        sampleEstimate: item.sampleEstimate,
      });
    }
  }
  return next;
}

export function toggleGroceryItem(current: GroceryItem[], id: string): GroceryItem[] {
  return current.map((item) => item.id === id ? { ...item, checked: !item.checked } : item);
}
