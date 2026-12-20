import { foodNameMatchesAllergy } from "./allergy-utils";
import { restrictionConflicts } from "./menu-plan-utils";
import type { FamilyMember } from "./model";
import { mealHasMeat } from "./family-utils";
import { normalizeFoodName } from "./model";

/**
 * Pure validation for AI-generated content. Nothing the model returns is
 * trusted: identifiers must exist in the real catalog, text is capped, and
 * the allergy/vegetarian guards are re-applied here so a model response can
 * never reintroduce an allergen or meat into a restricted family. The model
 * is never asked for numeric nutrition values (USDA remains the only source
 * for numbers); these helpers only deal with names, reasons and declared
 * label text.
 */

export interface AiFamilyMember {
  name: string;
  allergies: string[];
  isVegetarian: boolean;
  /** Fase 18 cultural/dietary restrictions; enforced again in validation. */
  restrictions?: string[];
}


/**
 * P3: only the constraints needed for the task leave the server toward the
 * model. Names are replaced by stable aliases; allergy/restriction lists are
 * deduplicated, trimmed and capped so the prompt carries no extra identifiers.
 */
export function minimizeAiMembers<T extends AiFamilyMember>(members: T[]): AiFamilyMember[] {
  return members.slice(0, 12).map((member, index) => ({
    name: `Persona ${index + 1}`,
    allergies: Array.from(new Set((member.allergies ?? []).map((a) => sanitizeAiText(a, 60)).filter((a): a is string => Boolean(a)))).slice(0, 30),
    isVegetarian: member.isVegetarian === true,
    restrictions: Array.from(new Set((member.restrictions ?? []).map((r) => sanitizeAiText(r, 60)).filter((r): r is string => Boolean(r)))).slice(0, 20),
  }));
}

export interface AiMealCandidate {
  id: string;
  title: string;
  titleEn: string;
  ingredients: { name: string }[];
}

export interface AiFoodCandidate {
  id: string;
  nameEs: string;
  nameEn: string;
}

const TEXT_MAX = 2_000;
const REASON_MAX = 240;

export function sanitizeAiText(value: unknown, max = TEXT_MAX): string | null {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").trim().slice(0, max);
  return clean.length > 0 ? clean : null;
}

export function validateAssistantReply(raw: unknown): string | null {
  return sanitizeAiText(raw, TEXT_MAX);
}

function memberAllergyHit(text: string, member: AiFamilyMember): string | null {
  for (const allergy of member.allergies) {
    if (foodNameMatchesAllergy(text, allergy)) return allergy;
  }
  return null;
}

/**
 * Keep only suggestions whose mealId exists in the catalog AND passes the
 * family guards. Excluded meal names are reported so the UI can explain why
 * a suggestion was dropped instead of silently hiding it.
 */
export function validateMenuSuggestions(
  raw: unknown,
  catalog: AiMealCandidate[],
  members: AiFamilyMember[],
): { suggestions: { mealId: string; reason: string }[]; excludedNames: string[] } {
  const byId = new Map(catalog.map((meal) => [meal.id, meal]));
  const list = Array.isArray(raw) ? raw : [];
  const suggestions: { mealId: string; reason: string }[] = [];
  const excludedNames: string[] = [];
  const seen = new Set<string>();

  for (const entry of list.slice(0, 6)) {
    const record = entry as { mealId?: unknown; reason?: unknown } | null;
    const mealId = typeof record?.mealId === "string" ? record.mealId : "";
    const meal = byId.get(mealId);
    if (!meal || seen.has(meal.id)) continue;
    seen.add(meal.id);

    const haystack = [meal.title, meal.titleEn, ...meal.ingredients.map((i) => i.name)].join(" ");
    const allergyHit = members.some((member) => memberAllergyHit(haystack, member) !== null);
    const vegetarianHit = members.some((m) => m.isVegetarian)
      && mealHasMeat(meal.ingredients.map((i) => i.name));
    const restrictionHit = members.some((m) => restrictionConflicts({ restrictions: m.restrictions ?? [] } as FamilyMember, meal.ingredients.map((i) => i.name)).length > 0);
    if (allergyHit || vegetarianHit || restrictionHit) {
      excludedNames.push(meal.title);
      continue;
    }
    suggestions.push({
      mealId: meal.id,
      reason: sanitizeAiText(record?.reason, REASON_MAX) ?? "",
    });
  }
  return { suggestions, excludedNames };
}

/**
 * Shopping suggestions must reference real catalog foods and pass the allergy
 * guard. Unknown or invented product names from the model are dropped.
 */
export function validateShoppingSuggestions(
  raw: unknown,
  catalog: AiFoodCandidate[],
  members: AiFamilyMember[],
): { suggestions: { foodId: string; reason: string }[]; excludedNames: string[] } {
  const byNormalized = new Map<string, AiFoodCandidate>();
  for (const food of catalog) {
    byNormalized.set(normalizeFoodName(food.nameEs), food);
    byNormalized.set(normalizeFoodName(food.nameEn), food);
  }
  const list = Array.isArray(raw) ? raw : [];
  const suggestions: { foodId: string; reason: string }[] = [];
  const excludedNames: string[] = [];
  const seen = new Set<string>();

  for (const entry of list.slice(0, 8)) {
    const record = entry as { foodName?: unknown; reason?: unknown } | null;
    const name = sanitizeAiText(record?.foodName, 80);
    if (!name) continue;
    const food = byNormalized.get(normalizeFoodName(name));
    if (!food || seen.has(food.id)) continue;
    seen.add(food.id);
    const allergyHit = members.some(
      (member) => memberAllergyHit(`${food.nameEs} ${food.nameEn}`, member) !== null,
    );
    const restrictionHit = members.some((m) => restrictionConflicts({ restrictions: m.restrictions ?? [] } as FamilyMember, [food.nameEs, food.nameEn]).length > 0);
    if (allergyHit || restrictionHit) {
      excludedNames.push(food.nameEs);
      continue;
    }
    suggestions.push({
      foodId: food.id,
      reason: sanitizeAiText(record?.reason, REASON_MAX) ?? "",
    });
  }
  return { suggestions, excludedNames };
}

export interface SanitizedLabelAnalysis {
  declaredAllergens: string[];
  ingredientsText: string;
  summary: string;
}

export function sanitizeLabelAnalysis(raw: unknown): SanitizedLabelAnalysis {
  const record = (raw ?? {}) as {
    declaredAllergens?: unknown;
    ingredientsText?: unknown;
    summary?: unknown;
  };
  const declared = Array.isArray(record.declaredAllergens)
    ? record.declaredAllergens
        .map((value) => sanitizeAiText(value, 60))
        .filter((value): value is string => value !== null)
        .slice(0, 12)
    : [];
  return {
    declaredAllergens: declared,
    ingredientsText: sanitizeAiText(record.ingredientsText, 1_500) ?? "",
    summary: sanitizeAiText(record.summary, 400) ?? "",
  };
}

export type LabelVerdict = "blocked" | "noDeclaredMatch" | "unknown";

/**
 * The verdict is computed here from the declared allergens, never taken from
 * the model's wording: a match blocks; no match is only "no declared allergen
 * found" (still requires checking the physical label); missing ingredient
 * information stays "unknown" and is never reported as safe.
 */
export function labelVerdict(
  declaredAllergens: string[],
  hasIngredientsText: boolean,
  members: AiFamilyMember[],
): { verdict: LabelVerdict; conflicts: { memberName: string; allergen: string }[] } {
  const conflicts: { memberName: string; allergen: string }[] = [];
  for (const member of members) {
    for (const declared of declaredAllergens) {
      const hit = memberAllergyHit(declared, member);
      if (hit) conflicts.push({ memberName: member.name, allergen: hit });
    }
  }
  if (conflicts.length > 0) return { verdict: "blocked", conflicts };
  if (!hasIngredientsText && declaredAllergens.length === 0) {
    return { verdict: "unknown", conflicts };
  }
  return { verdict: "noDeclaredMatch", conflicts };
}
