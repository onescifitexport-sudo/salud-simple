import type { NutrientProfile } from "./data";
import type { MealLogEntry, MealType, PantryItem } from "./model";
import { NUTRIENT_FIELD_NAMES, type NutrientField } from "./nutrition";
import type { NutrientEvidence } from "./sources";

/** A logged food with the nutrient profile snapshot chosen at log time. */
export interface NewMealLogEntry {
  memberId: string;
  date: string; // YYYY-MM-DD
  mealType: MealType;
  foodId: string | null;
  name: string;
  amountGrams: number | null;
  profile: NutrientProfile | null;
}

export const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return date.getUTCFullYear() === Number(y) && date.getUTCMonth() === Number(m) - 1 && date.getUTCDate() === Number(d);
}

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function nullableInRange(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined) return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

const PROFILE_FIELDS: Array<[NutrientField, number]> = [
  ["energyKcal", 5000], ["proteinG", 1000], ["carbohydratesG", 1000], ["sugarsG", 1000],
  ["fatG", 1000], ["saturatedFatG", 1000], ["fiberG", 1000], ["sodiumMg", 100000],
  // Fase 21.3.1: minerals in mg per declared basis (same sanity cap as sodium).
  ["potassiumMg", 100000], ["magnesiumMg", 100000], ["calciumMg", 100000],
];

const ORIGINS = ["official-source", "commercial-label", "user-entered", "estimated-conversion", "unavailable"] as const;
const METHODS = ["measured", "derived", "converted", "transcribed", "estimated", "user-entered"] as const;
const EVIDENCE_STATUSES = ["verified", "estimated", "unavailable"] as const;

function normalizeEvidence(raw: unknown): NutrientEvidence | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Record<string, unknown>;
  const sourceId = cleanText(e.sourceId, 120);
  if (!sourceId) return null;
  const origin = ORIGINS.find((value) => value === e.origin);
  const method = METHODS.find((value) => value === e.method);
  const status = EVIDENCE_STATUSES.find((value) => value === e.status);
  if (!origin || !method || !status) return null;
  return {
    sourceId,
    recordId: cleanText(e.recordId, 120) || null,
    nutrientCode: cleanText(e.nutrientCode, 60) || null,
    sourceName: cleanText(e.sourceName, 120) || null,
    origin,
    method,
    accessedAt: cleanText(e.accessedAt, 40) || null,
    sourceUpdatedAt: cleanText(e.sourceUpdatedAt, 40) || null,
    status,
    note: cleanText(e.note, 300) || null,
  };
}

function normalizeEvidenceMap(raw: unknown): Partial<Record<NutrientField, NutrientEvidence>> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const source = raw as Record<string, unknown>;
  const out: Partial<Record<NutrientField, NutrientEvidence>> = {};
  for (const field of NUTRIENT_FIELD_NAMES) {
    const evidence = normalizeEvidence(source[field]);
    if (evidence) out[field] = evidence;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function normalizeProfile(value: unknown): NutrientProfile | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (raw.basis !== "100g" && raw.basis !== "100ml" && raw.basis !== "serving") return null;
  const profile: NutrientProfile = {
    basis: raw.basis,
    servingSizeGrams: nullableInRange(raw.servingSizeGrams, 0, 5000),
    energyKcal: null, proteinG: null, carbohydratesG: null, sugarsG: null,
    fatG: null, saturatedFatG: null, fiberG: null, sodiumMg: null,
    potassiumMg: null, magnesiumMg: null, calciumMg: null,
    status: raw.status === "verified" || raw.status === "estimated" ? raw.status : "unavailable",
    sourceName: cleanText(raw.sourceName, 120) || null,
    sourceId: cleanText(raw.sourceId, 120) || null,
    sourceUrl: cleanText(raw.sourceUrl, 300) || null,
    accessedAt: cleanText(raw.accessedAt, 40) || null,
    preparation: cleanText(raw.preparation, 120) || null,
    notes: cleanText(raw.notes, 300),
    // Fase 20: preserve an explicit traceability origin when valid.
    origin:
      raw.origin === "official-source" || raw.origin === "commercial-label" || raw.origin === "user-entered" || raw.origin === "estimated-conversion" || raw.origin === "unavailable"
        ? raw.origin
        : undefined,
  };
  for (const [field, max] of PROFILE_FIELDS) profile[field] = nullableInRange(raw[field], 0, max);
  // Fase 21.3.1: per-nutrient evidence is optional; historical profiles have none.
  const evidence = normalizeEvidenceMap(raw.nutrientEvidence);
  if (evidence) profile.nutrientEvidence = evidence;
  return profile;
}

/** Drop malformed rows (bad date/type/name/amount); never invent values. */
export function normalizeMealLogEntries(raw: unknown): MealLogEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: MealLogEntry[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    if (!isValidDateKey(r.date) || !MEAL_TYPES.includes(r.mealType as MealType)) continue;
    const name = cleanText(r.name, 120);
    if (!name) continue;
    entries.push({
      id: cleanText(r.id, 80) || `meal-${entries.length}`,
      memberId: cleanText(r.memberId, 80),
      date: r.date,
      mealType: r.mealType as MealType,
      foodId: cleanText(r.foodId, 80) || null,
      name,
      amountGrams: nullableInRange(r.amountGrams, 0, 5000),
      profile: normalizeProfile(r.profile),
    });
  }
  return entries;
}

export function upsertMealLogEntry(list: MealLogEntry[], entry: MealLogEntry): MealLogEntry[] {
  const index = list.findIndex((item) => item.id === entry.id);
  if (index === -1) return [...list, entry];
  const next = [...list];
  next[index] = entry;
  return next;
}

export function removeMealLogEntry(list: MealLogEntry[], id: string): MealLogEntry[] {
  return list.filter((item) => item.id !== id);
}

function scaleFactor(entry: MealLogEntry): number | null {
  const profile = entry.profile;
  const amount = entry.amountGrams;
  if (!profile || amount === null) return null;
  if (profile.basis === "serving") {
    return profile.servingSizeGrams && profile.servingSizeGrams > 0 ? amount / profile.servingSizeGrams : null;
  }
  return amount / 100;
}

/** Nutrients for the logged amount; null stays N/D (never estimated). */
export function entryNutrients(entry: MealLogEntry): Record<NutrientField, number | null> {
  const factor = scaleFactor(entry);
  const out = {} as Record<NutrientField, number | null>;
  for (const [field] of PROFILE_FIELDS) {
    const value = entry.profile?.[field] ?? null;
    out[field] = factor !== null && value !== null ? Math.round(value * factor * 10) / 10 : null;
  }
  return out;
}

export interface DailyTotals {
  totals: Record<NutrientField, number | null>;
  /** Per field: true only when every entry that day has a known value. */
  complete: Record<NutrientField, boolean>;
  count: number;
}

export function dailyTotals(entries: MealLogEntry[], memberId: string, date: string): DailyTotals {
  const day = entries.filter((entry) => entry.memberId === memberId && entry.date === date);
  const totals = {} as Record<NutrientField, number | null>;
  const complete = {} as Record<NutrientField, boolean>;
  for (const [field] of PROFILE_FIELDS) {
    let sum = 0;
    let known = 0;
    let allKnown = day.length > 0;
    for (const entry of day) {
      const value = entryNutrients(entry)[field];
      if (value === null) allKnown = false;
      else { sum += value; known += 1; }
    }
    totals[field] = known > 0 ? Math.round(sum * 10) / 10 : null;
    complete[field] = allKnown;
  }
  return { totals, complete, count: day.length };
}

/** Progress 0..1 toward a daily goal; null when no goal or no known total. */
export function goalProgress(total: number | null, goal: number | null): number | null {
  if (total === null || goal === null || goal <= 0) return null;
  return Math.min(1, total / goal);
}

// --- Pantry ---

const PANTRY_CATEGORIES = ["produce", "proteins", "dairy", "staples", "other"] as const;
export const EXPIRING_SOON_DAYS = 7;

export function normalizePantryItems(raw: unknown): PantryItem[] {
  if (!Array.isArray(raw)) return [];
  const items: PantryItem[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const name = cleanText(r.name, 80);
    if (!name) continue;
    const quantity = nullableInRange(r.quantity, 0, 99999);
    items.push({
      id: cleanText(r.id, 80) || `pantry-${items.length}`,
      name,
      quantity: quantity ?? 1,
      unit: cleanText(r.unit, 20),
      category: (PANTRY_CATEGORIES as readonly string[]).includes(r.category as string)
        ? (r.category as PantryItem["category"]) : "other",
      expiresOn: isValidDateKey(r.expiresOn) ? r.expiresOn : null,
      addedOn: isValidDateKey(r.addedOn) ? r.addedOn : "",
    });
  }
  return items;
}

export function upsertPantryItem(list: PantryItem[], item: PantryItem): PantryItem[] {
  const index = list.findIndex((entry) => entry.id === item.id);
  if (index === -1) return [...list, item];
  const next = [...list];
  next[index] = item;
  return next;
}

export function removePantryItem(list: PantryItem[], id: string): PantryItem[] {
  return list.filter((item) => item.id !== id);
}

function daysBetween(fromKey: string, toKey: string): number | null {
  if (!isValidDateKey(fromKey) || !isValidDateKey(toKey)) return null;
  const from = Date.parse(`${fromKey}T00:00:00Z`);
  const to = Date.parse(`${toKey}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

export type PantryStatus = "expired" | "expiringSoon" | "ok" | "noDate";

export function pantryStatus(item: PantryItem, today: string): { status: PantryStatus; days: number | null } {
  const days = item.expiresOn ? daysBetween(today, item.expiresOn) : null;
  if (days === null) return { status: "noDate", days: null };
  if (days < 0) return { status: "expired", days };
  if (days <= EXPIRING_SOON_DAYS) return { status: "expiringSoon", days };
  return { status: "ok", days };
}

/** Soonest expiry first; undated items last. */
export function sortPantry(items: PantryItem[], today: string): PantryItem[] {
  const rank: Record<PantryStatus, number> = { expired: 0, expiringSoon: 1, ok: 2, noDate: 3 };
  return [...items].sort((a, b) => {
    const sa = pantryStatus(a, today);
    const sb = pantryStatus(b, today);
    if (rank[sa.status] !== rank[sb.status]) return rank[sa.status] - rank[sb.status];
    if (sa.days !== null && sb.days !== null && sa.days !== sb.days) return sa.days - sb.days;
    return a.name.localeCompare(b.name);
  });
}

/** Items that should feed the shopping list: expired or expiring within a week. */
export function expiringPantryItems(items: PantryItem[], today: string): PantryItem[] {
  return sortPantry(items.filter((item) => {
    const { status } = pantryStatus(item, today);
    return status === "expired" || status === "expiringSoon";
  }), today);
}
