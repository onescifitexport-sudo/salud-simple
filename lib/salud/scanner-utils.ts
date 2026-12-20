import { findAllergyConflicts, type AllergyConflict } from "./allergy-utils";
import type { NutrientProfile } from "./data";
import type { FamilyMember } from "./model";

// Pure barcode + Open Food Facts logic for the scanner. No network here:
// the screen fetches the raw payload, this module maps and judges it.
// Missing data stays missing (null / empty) — never invented, and a product
// with incomplete allergen information is never reported as safe.

export interface OffProduct {
  code?: string;
  product_name?: string;
  product_name_es?: string;
  brands?: string;
  image_front_url?: string;
  image_url?: string;
  ingredients_text?: string;
  ingredients_text_es?: string;
  allergens_tags?: string[];
  traces_tags?: string[];
  nutriments?: Record<string, number | undefined>;
}

export interface ScannedProduct {
  barcode: string;
  name: string | null;
  brand: string | null;
  imageUrl: string | null;
  ingredientsText: string | null;
  allergens: string[];
  traces: string[];
  /** True when OFF declared whether allergens are present at all. */
  allergenInfoDeclared: boolean;
  profile: NutrientProfile;
  accessedAt: string;
}

export type SafetyVerdict = "blocked" | "unknown" | "compatible";

export interface ProductSafety {
  verdict: SafetyVerdict;
  conflicts: AllergyConflict[];
  incomplete: boolean;
}

/** GS1 check digit for EAN-8 / UPC-A / EAN-13 codes. */
export function isValidBarcode(code: string): boolean {
  const digits = code.replace(/\D/g, "");
  if (![8, 12, 13].includes(digits.length)) return false;
  const check = Number(digits[digits.length - 1]);
  const body = digits.slice(0, -1).split("").map(Number);
  // EAN-13 weights from the left are 1,3,1,3...; EAN-8/UPC-A are 3,1,3,1...
  const firstWeight = digits.length === 13 ? 1 : 3;
  const sum = body.reduce((acc, d, i) => acc + d * (i % 2 === 0 ? firstWeight : 4 - firstWeight), 0);
  return (10 - (sum % 10)) % 10 === check;
}

function num(value: number | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function cleanTag(tag: string): string {
  return tag.replace(/^[a-z]{2}:/, "").replace(/-/g, " ").trim();
}

export function offProductToScanned(raw: OffProduct, barcode: string, accessedAt: string): ScannedProduct {
  const n = raw.nutriments ?? {};
  const sodiumG = num(n["sodium_100g"]);
  // Minerals: OFF declares them in nutriments (g per 100 g) only when the
  // label carries them. Absent stays null; never estimated from protein or ash.
  const mineralMg = (key: string): number | null => {
    const value = num(n[key]);
    return value === null ? null : Math.round(value * 1000 * 10) / 10;
  };
  const kcal = num(n["energy-kcal_100g"]) ?? (() => {
    const kj = num(n["energy_100g"]);
    return kj === null ? null : Math.round((kj / 4.184) * 10) / 10;
  })();
  const allergenTags = raw.allergens_tags ?? [];
  const profile: NutrientProfile = {
    basis: "100g",
    servingSizeGrams: null,
    energyKcal: kcal,
    proteinG: num(n["proteins_100g"]),
    carbohydratesG: num(n["carbohydrates_100g"]),
    sugarsG: num(n["sugars_100g"]),
    fatG: num(n["fat_100g"]),
    saturatedFatG: num(n["saturated-fat_100g"]),
    fiberG: num(n["fiber_100g"]),
    sodiumMg: sodiumG === null ? null : Math.round(sodiumG * 1000 * 10) / 10,
    potassiumMg: mineralMg("potassium_100g"),
    magnesiumMg: mineralMg("magnesium_100g"),
    calciumMg: mineralMg("calcium_100g"),
    // Crowd-sourced label data: explicitly estimated, never presented verified.
    status: "estimated",
    sourceName: "Open Food Facts",
    sourceId: barcode,
    sourceUrl: `https://world.openfoodfacts.org/product/${barcode}`,
    accessedAt,
    preparation: null,
    notes: "Per-100g values as declared in Open Food Facts; missing nutrients stay N/D.",
  };
  return {
    barcode,
    name: raw.product_name_es || raw.product_name || null,
    brand: raw.brands || null,
    imageUrl: raw.image_front_url || raw.image_url || null,
    ingredientsText: raw.ingredients_text_es || raw.ingredients_text || null,
    allergens: allergenTags.map(cleanTag),
    traces: (raw.traces_tags ?? []).map(cleanTag),
    allergenInfoDeclared: Array.isArray(raw.allergens_tags),
    profile,
    accessedAt,
  };
}

/**
 * Family safety for a scanned product. Allergy members are consulted
 * unconditionally (a vegetarian preference or family-context toggle can
 * never disable this). Incomplete allergen/ingredient information yields
 * "unknown" — never "compatible".
 */
export function evaluateProductSafety(product: ScannedProduct, members: FamilyMember[]): ProductSafety {
  const haystacks = [product.name ?? "", product.ingredientsText ?? "", ...product.allergens, ...product.traces];
  const conflicts = haystacks.flatMap((text) => findAllergyConflicts(text, members));
  const seen = new Set<string>();
  const unique = conflicts.filter((c) => {
    const key = `${c.memberId}:${c.allergy}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const incomplete = !product.ingredientsText || !product.allergenInfoDeclared;
  if (unique.length > 0) return { verdict: "blocked", conflicts: unique, incomplete };
  if (incomplete) return { verdict: "unknown", conflicts: [], incomplete: true };
  return { verdict: "compatible", conflicts: [], incomplete: false };
}

export function offApiUrl(barcode: string): string {
  const fields = "code,product_name,product_name_es,brands,image_front_url,image_url,ingredients_text,ingredients_text_es,allergens_tags,traces_tags,nutriments";
  return `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${fields}`;
}
