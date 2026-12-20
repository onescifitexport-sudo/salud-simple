import type { FoodCard, Ingredient, Meal, NutrientProfile } from "./data";
import { findAllergyConflicts, type AllergyConflict } from "./allergy-utils";
import { entryNutrients } from "./diary-utils";
import { mealHasMeat, memberIsVegetarian } from "./family-utils";
import { normalizeFoodName, type FamilyMember, type GroceryCategory, type NewGroceryItem, type PantryItem } from "./model";
import { filterFoodsByCountry } from "./catalog-utils";
import { pantryStatus } from "./diary-utils";
import { portionScaleFor } from "./requirements-utils";
import type { NutrientField } from "./nutrition";

/**
 * Personalized day-plan engine (fase 18). Builds one plan per member from
 * the local meal catalog, applying — in order — the central allergy guard,
 * the vegetarian preference, cultural restrictions, and the country's
 * catalog. An unsuitable meal is reported with its reasons; it is never
 * silently served. Nutrition totals stay N/D unless a matched food has a
 * profile usable at serving basis, and the unmatched ingredients are named.
 */

export type MealPlanRejection =
  | { type: "allergy"; conflicts: AllergyConflict[] }
  | { type: "vegetarian" }
  | { type: "restriction"; restriction: string };

export interface PlannedMeal {
  meal: Meal;
  mealType: string;
  suitable: boolean;
  rejections: MealPlanRejection[];
  /** Portion multiplier from the member's energy estimate (1 = generic). */
  portionScale: number;
  portionEstimated: boolean;
  /** Summed nutrients across matched ingredients, or null (N/D). */
  nutrients: Record<NutrientField, number | null> | null;
  /** Ingredient names with no usable verified profile (shown as N/D base). */
  unmatchedIngredients: string[];
  scaledIngredients: Ingredient[];
}

export interface MemberDayPlan {
  memberId: string;
  memberName: string;
  meals: PlannedMeal[];
  /** Energy estimate behind the portion scales, null when not calculated. */
  energyEstimateKcal: number | null;
}

export type GetProfileForFood = (foodId: string) => NutrientProfile | null;

const NUTRIENT_FIELDS: NutrientField[] = [
  "energyKcal", "proteinG", "carbohydratesG", "sugarsG", "fatG", "saturatedFatG", "fiberG", "sodiumMg",
  "potassiumMg", "magnesiumMg", "calciumMg",
];

/** Restriction keyword -> what it excludes, by ingredient-name tokens. */
const RESTRICTION_RULES: { keywords: string[]; excludes: string[]; rejectMeat?: boolean; rejectDairyEgg?: boolean }[] = [
  { keywords: ["halal", "kosher"], excludes: ["cerdo", "puerco", "tocino", "jamon", "jamón", "chorizo", "salchicha", "mortadela", "alcohol", "vino", "cerveza", "pork", "bacon", "ham", "wine", "beer"] },
  {
    keywords: ["vegan", "vegana", "vegano"],
    excludes: ["miel", "honey"],
    rejectMeat: true,
    rejectDairyEgg: true,
  },
  { keywords: ["sin cerdo", "no pork"], excludes: ["cerdo", "puerco", "tocino", "jamon", "jamón", "chorizo", "salchicha", "mortadela", "pork", "bacon", "ham"] },
];

const DAIRY_EGG_STEMS = ["yogur", "yoghurt", "yogurt", "leche", "milk", "queso", "cheese", "huevo", "egg", "mantequilla", "butter", "crema", "cream"];

function restrictionRejectsIngredient(restriction: string, ingredientName: string): boolean {
  const key = normalizeFoodName(restriction);
  const name = normalizeFoodName(ingredientName);
  for (const rule of RESTRICTION_RULES) {
    if (!rule.keywords.some((k) => normalizeFoodName(k) === key)) continue;
    if (rule.excludes.some((word) => name.includes(normalizeFoodName(word)))) return true;
    if (rule.rejectMeat && mealHasMeat([ingredientName])) return true;
    if (rule.rejectDairyEgg && DAIRY_EGG_STEMS.some((stem) => name.includes(stem))) return true;
  }
  return false;
}

export function restrictionConflicts(member: FamilyMember, ingredientNames: string[]): string[] {
  const out: string[] = [];
  for (const restriction of member.restrictions ?? []) {
    if (ingredientNames.some((name) => restrictionRejectsIngredient(restriction, name))) out.push(restriction);
  }
  return out;
}

function matchIngredientToFood(ingredientName: string, foods: FoodCard[]): FoodCard | null {
  const target = normalizeFoodName(ingredientName);
  return (
    foods.find((f) => normalizeFoodName(f.id) === target || normalizeFoodName(f.title) === target || normalizeFoodName(f.titleEn) === target) ??
    null
  );
}

function mealNutrients(
  meal: Meal,
  foods: FoodCard[],
  getProfileForFood: GetProfileForFood,
): { nutrients: Record<NutrientField, number | null> | null; unmatchedIngredients: string[] } {
  const totals = {} as Record<NutrientField, number | null>;
  for (const field of NUTRIENT_FIELDS) totals[field] = 0;
  const unmatched: string[] = [];
  let usable = false;

  for (const ingredient of meal.ingredients) {
    const food = matchIngredientToFood(ingredient.name, foods);
    const profile = food ? getProfileForFood(food.id) : null;
    // One ingredient unit counts as one serving. Only serving-basis
    // profiles can be scaled without inventing grams; anything else (or a
    // missing/unavailable profile) remains N/D and is named.
    if (!food || !profile || profile.basis !== "serving" || !(profile.servingSizeGrams && profile.servingSizeGrams > 0)) {
      unmatched.push(ingredient.name);
      continue;
    }
    usable = true;
    const entry = {
      id: "plan", memberId: "plan", date: "1970-01-01", mealType: "lunch" as const,
      foodId: food.id, name: ingredient.name, amountGrams: profile.servingSizeGrams, profile,
    };
    const scaled = entryNutrients(entry);
    for (const field of NUTRIENT_FIELDS) {
      if (totals[field] === null) continue;
      totals[field] = scaled[field] === null ? null : Math.round(((totals[field] as number) + scaled[field] * ingredient.quantity) * 10) / 10;
    }
  }
  return { nutrients: usable ? totals : null, unmatchedIngredients: unmatched };
}

export interface BuildDayPlanOptions {
  meals: readonly Meal[];
  foods: readonly FoodCard[];
  getProfileForFood: GetProfileForFood;
  /** ISO country; meals are generic today, foods filter by country. */
  country?: string;
  /** When family context is off, vegetarian/restrictions stop applying;
   *  allergies always apply (safety is not gated by the flag). */
  applyPreferences: boolean;
}

export function buildMemberDayPlan(member: FamilyMember, options: BuildDayPlanOptions): MemberDayPlan {
  const foods = filterFoodsByCountry([...options.foods], options.country ?? "");
  const { scale, estimated, energyKcal } = portionScaleFor(member);
  const vegetarian = options.applyPreferences && memberIsVegetarian(member);

  const meals: PlannedMeal[] = options.meals.map((meal) => {
    const names = meal.ingredients.map((i) => i.name);
    const rejections: MealPlanRejection[] = [];

    const conflicts = names.flatMap((name) => findAllergyConflicts(name, [member]));
    if (conflicts.length > 0) rejections.push({ type: "allergy", conflicts });
    if (vegetarian && mealHasMeat(names)) rejections.push({ type: "vegetarian" });
    if (options.applyPreferences) {
      for (const restriction of restrictionConflicts(member, names)) {
        rejections.push({ type: "restriction", restriction });
      }
    }

    const suitable = rejections.length === 0;
    const { nutrients, unmatchedIngredients } = suitable
      ? mealNutrients(meal, foods, options.getProfileForFood)
      : { nutrients: null, unmatchedIngredients: [] as string[] };

    return {
      meal,
      mealType: meal.mealType,
      suitable,
      rejections,
      portionScale: scale,
      portionEstimated: estimated,
      nutrients,
      unmatchedIngredients,
      scaledIngredients: meal.ingredients.map((i) => ({
        ...i,
        quantity: Math.max(1, Math.ceil(i.quantity * scale)),
      })),
    };
  });

  return { memberId: member.id, memberName: member.name, meals, energyEstimateKcal: energyKcal };
}

/** Aggregated, de-duplicated ingredient needs across household plans. */
export interface HouseholdNeed {
  name: string;
  normalizedName: string;
  category: GroceryCategory;
  quantity: number;
}

export function aggregateHouseholdNeeds(plans: MemberDayPlan[]): HouseholdNeed[] {
  const byKey = new Map<string, HouseholdNeed>();
  for (const plan of plans) {
    for (const planned of plan.meals) {
      if (!planned.suitable) continue;
      for (const ingredient of planned.scaledIngredients) {
        const key = normalizeFoodName(ingredient.name);
        const existing = byKey.get(key);
        if (existing) existing.quantity += ingredient.quantity;
        else byKey.set(key, { name: ingredient.name, normalizedName: key, category: ingredient.category, quantity: ingredient.quantity });
      }
    }
  }
  return [...byKey.values()];
}

export interface PlanShoppingResult {
  toBuy: NewGroceryItem[];
  /** Needs fully covered by non-expired pantry stock (never re-bought). */
  coveredByPantry: string[];
}

/**
 * Turns household needs into shopping items, deducting pantry stock.
 * Pantry quantities share the menu's unitless count only when the pantry
 * unit is empty/count-like; a gram/liter entry cannot be subtracted from a
 * unit count without inventing a conversion, so it covers the need only
 * when its quantity is >= the needed count in matching count units —
 * otherwise the item stays on the list and the pantry amount is untouched.
 * Expired pantry items never cover anything.
 */
const COUNT_UNITS = new Set(["", "u", "ud", "uds", "unidad", "unidades", "pieza", "piezas", "pz", "pzs"]);

export function shoppingFromPlans(plans: MemberDayPlan[], pantry: PantryItem[], today: string): PlanShoppingResult {
  const needs = aggregateHouseholdNeeds(plans);
  const usablePantry = pantry.filter((item) => pantryStatus(item, today).status !== "expired");
  const toBuy: NewGroceryItem[] = [];
  const coveredByPantry: string[] = [];

  for (const need of needs) {
    let remaining = need.quantity;
    for (const item of usablePantry) {
      if (remaining <= 0) break;
      if (normalizeFoodName(item.name) !== need.normalizedName) continue;
      if (!COUNT_UNITS.has(normalizeFoodName(item.unit))) continue;
      remaining -= item.quantity;
    }
    if (remaining <= 0) coveredByPantry.push(need.name);
    else toBuy.push({ name: need.name, category: need.category, quantity: Math.ceil(remaining), source: "menu" });
  }
  return { toBuy, coveredByPantry };
}

/**
 * Catalog-based substitutions: same-category local foods the household
 * catalog actually contains. No invented products — with the current
 * 3-food catalog this honestly returns few or no options.
 */
export function findSubstitutions(ingredientName: string, foods: readonly FoodCard[]): FoodCard[] {
  const matched = foods.find(
    (f) => normalizeFoodName(f.title) === normalizeFoodName(ingredientName) || normalizeFoodName(f.titleEn) === normalizeFoodName(ingredientName),
  );
  const category = matched?.category;
  return foods.filter((f) => f.id !== matched?.id && (category ? f.category === category : false));
}

/**
 * Verified-equivalence substitutions (fase 19). A candidate is only ever
 * offered when it passes the same safety order as a meal: central allergy
 * guard first, then vegetarian preference, then cultural restrictions,
 * and only within the selected country's catalog. Incompatible foods are
 * never substituted automatically — they are simply absent.
 *
 * Ranking is by verifiable nutrient similarity when BOTH foods carry a
 * usable profile on the same basis: energy and protein closeness give a
 * 0..1 score. Without comparable profiles the candidate is offered as a
 * same-category catalog option with score null (never a fake score).
 */
export interface VerifiedSubstitution {
  food: FoodCard;
  /** 0..1 verifiable similarity, or null when profiles are not comparable. */
  similarity: number | null;
  basis: "verified-nutrients" | "same-category";
}

export interface SubstitutionOptions {
  member?: FamilyMember;
  country?: string;
  applyPreferences?: boolean;
  getProfileForFood?: GetProfileForFood;
}

function nutrientSimilarity(a: NutrientProfile | null, b: NutrientProfile | null): number | null {
  if (!a || !b || a.basis !== b.basis) return null;
  if (a.energyKcal == null || b.energyKcal == null || a.proteinG == null || b.proteinG == null) return null;
  const closeness = (x: number, y: number) => (x === 0 && y === 0 ? 1 : 1 - Math.min(1, Math.abs(x - y) / Math.max(x, y)));
  return Math.round(((closeness(a.energyKcal, b.energyKcal) + closeness(a.proteinG, b.proteinG)) / 2) * 100) / 100;
}

export function findVerifiedSubstitutions(
  ingredientName: string,
  foods: readonly FoodCard[],
  options: SubstitutionOptions = {},
): VerifiedSubstitution[] {
  const scoped = filterFoodsByCountry([...foods], options.country ?? "");
  const matched = scoped.find(
    (f) => normalizeFoodName(f.title) === normalizeFoodName(ingredientName) || normalizeFoodName(f.titleEn) === normalizeFoodName(ingredientName) || normalizeFoodName(f.id) === normalizeFoodName(ingredientName),
  );
  if (!matched) return [];
  const member = options.member;
  const vegetarian = options.applyPreferences === true && member ? memberIsVegetarian(member) : false;
  const sourceProfile = options.getProfileForFood?.(matched.id) ?? null;

  const out: VerifiedSubstitution[] = [];
  for (const candidate of scoped) {
    if (candidate.id === matched.id || candidate.category !== matched.category) continue;
    const candidateName = candidate.title;
    // Safety order: allergy guard always; preferences only when enabled.
    if (member && findAllergyConflicts(candidateName, [member]).length > 0) continue;
    if (vegetarian && mealHasMeat([candidateName])) continue;
    if (options.applyPreferences === true && member && restrictionConflicts(member, [candidateName]).length > 0) continue;
    const similarity = nutrientSimilarity(sourceProfile, options.getProfileForFood?.(candidate.id) ?? null);
    out.push({ food: candidate, similarity, basis: similarity != null ? "verified-nutrients" : "same-category" });
  }
  out.sort((x, y) => (y.similarity ?? -1) - (x.similarity ?? -1));
  return out;
}

/**
 * Weekly plan (fase 19): rotates the suitable meals of each type across
 * days so a 7-day plan varies when the catalog allows, and reports which
 * ingredients repeat across days (smart reuse for shopping). The rotation
 * is deterministic (no randomness): day d takes suitable[d % count].
 * Rejected meals stay visible in the day-0 reference plan, never served.
 */
export interface WeekPlanDay {
  dayIndex: number;
  /** One selected suitable meal per meal type available that day. */
  selected: PlannedMeal[];
}

export interface WeekPlan {
  memberId: string;
  memberName: string;
  energyEstimateKcal: number | null;
  days: WeekPlanDay[];
  /** Ingredient names used on 3+ days — buying once covers several days. */
  reusedIngredients: string[];
  /** Day plans (selected meals only) ready for shoppingFromPlans. */
  dayPlans: MemberDayPlan[];
}

export function buildWeekPlan(member: FamilyMember, options: BuildDayPlanOptions, days = 7): WeekPlan {
  const reference = buildMemberDayPlan(member, options);
  const byType = new Map<string, PlannedMeal[]>();
  for (const planned of reference.meals) {
    if (!planned.suitable) continue;
    const group = byType.get(planned.mealType) ?? [];
    group.push(planned);
    byType.set(planned.mealType, group);
  }
  const weekDays: WeekPlanDay[] = [];
  const dayPlans: MemberDayPlan[] = [];
  const dayCountByIngredient = new Map<string, Set<number>>();
  for (let d = 0; d < days; d += 1) {
    const selected: PlannedMeal[] = [];
    for (const group of byType.values()) {
      selected.push(group[d % group.length]);
    }
    weekDays.push({ dayIndex: d, selected });
    dayPlans.push({ memberId: member.id, memberName: member.name, meals: selected, energyEstimateKcal: reference.energyEstimateKcal });
    for (const planned of selected) {
      for (const ingredient of planned.scaledIngredients) {
        const set = dayCountByIngredient.get(ingredient.name) ?? new Set<number>();
        set.add(d);
        dayCountByIngredient.set(ingredient.name, set);
      }
    }
  }
  const reusedIngredients = [...dayCountByIngredient.entries()].filter(([, set]) => set.size >= 3).map(([name]) => name);
  return { memberId: member.id, memberName: member.name, energyEstimateKcal: reference.energyEstimateKcal, days: weekDays, reusedIngredients, dayPlans };
}
