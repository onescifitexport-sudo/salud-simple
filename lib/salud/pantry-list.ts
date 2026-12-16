import { pantryStatus } from "./diary-utils";
import { normalizeFoodName, type GroceryItem, type PantryItem } from "./model";

/**
 * Fase 20 8 - pantry <-> shopping correspondence.
 *
 * Shopping list quantities are unitless counts, so only pantry stock that is
 * also unitless (or in count units) can cover them: a pantry entry measured
 * in kg/g/ml is never converted (no invented density). Names must normalize
 * to the same text, expired stock never covers anything, and uncertain
 * matches stay on the list.
 */
const COUNT_UNITS = new Set(["", "u", "ud", "uds", "unidad", "unidades", "unit", "units", "pza", "pzas"]);

export function samePantryName(a: string, b: string): boolean {
  return normalizeFoodName(a) !== "" && normalizeFoodName(a) === normalizeFoodName(b);
}

export function isCountUnit(unit: string | undefined | null): boolean {
  return COUNT_UNITS.has((unit ?? "").trim().toLowerCase());
}

export interface PantryCoverage {
  list: GroceryItem[];
  pantry: PantryItem[];
  /** Item names fully covered by stock and removed from the list. */
  covered: string[];
}

export function applyPantryCoverage(list: GroceryItem[], pantry: PantryItem[], today: string): PantryCoverage {
  const nextPantry = pantry.map((item) => ({ ...item }));
  const covered: string[] = [];
  const remaining: GroceryItem[] = [];

  for (const entry of list) {
    const stock = nextPantry.find(
      (item) => isCountUnit(item.unit) && samePantryName(item.name, entry.name) && pantryStatus(item, today).status !== "expired",
    );
    if (!stock || stock.quantity < entry.quantity) {
      remaining.push(entry);
      continue;
    }
    stock.quantity = Math.round((stock.quantity - entry.quantity) * 100) / 100;
    covered.push(entry.name);
  }

  return { list: remaining, pantry: nextPantry.filter((item) => item.quantity > 0), covered };
}
