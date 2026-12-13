import type { FamilyMember, MemberSex, NutritionGoalKey } from "./model";

/**
 * Transparent nutrition-requirements engine (fase 18).
 *
 * Everything here is an ESTIMATE produced from values the member chose to
 * enter, using published equations and documented constants. Nothing is a
 * diagnosis, nothing is measured, and missing inputs produce "not
 * calculated" — never a guessed value.
 *
 * Method (all constants below are the documentation):
 * - Basal metabolic rate: Mifflin-St Jeor equation (adults).
 * - Daily energy: BMR x 1.4 (an intermediate habitual-activity factor; the
 *   app does not track physical activity, so a min-max range using 1.2-1.55
 *   is shown alongside). The self-chosen goal then adjusts the target:
 *   lose -300 kcal, gain +300 kcal, muscle +150 kcal, maintain/health 0.
 *   The target is never allowed below BMR.
 * - Protein: g per kg of body weight by goal (maintain/health 0.8 = RDA,
 *   lose/gain 1.2, muscle 1.6).
 * - Carbohydrates 50% and fat 30% of the energy target (4 and 9 kcal/g).
 * - Fiber: 14 g per 1000 kcal.
 * - Priority micronutrients: adult reference intakes (RDA) by sex; minors
 *   get no micronutrient table because pediatric references differ by age.
 */

export const REFERENCE_ENERGY_KCAL = 2000;
export const ACTIVITY_FACTOR_ESTIMATE = 1.4;
export const ACTIVITY_FACTOR_MIN = 1.2;
export const ACTIVITY_FACTOR_MAX = 1.55;

export const GOAL_ENERGY_DELTA: Record<NutritionGoalKey, number> = {
  maintain: 0,
  health: 0,
  lose: -300,
  gain: 300,
  muscle: 150,
};

export const GOAL_PROTEIN_PER_KG: Record<NutritionGoalKey, number> = {
  maintain: 0.8,
  health: 0.8,
  lose: 1.2,
  gain: 1.2,
  muscle: 1.6,
};

export type RequirementInputKey = "ageYears" | "sex" | "weightKg" | "heightCm";

export interface MicronutrientReferences {
  ironMg: number | null;
  calciumMg: number | null;
  vitaminDMcg: number | null;
  vitaminCMg: number | null;
}

export interface RequirementsEstimate {
  /** Always "estimated": produced by an equation, never measured or verified. */
  status: "estimated";
  memberId: string;
  bmrKcal: number;
  energyKcal: number;
  energyRangeKcal: { min: number; max: number };
  proteinG: number;
  carbohydratesG: number;
  fatG: number;
  fiberG: number;
  micronutrients: MicronutrientReferences;
  /** Inputs actually used, for transparency in the UI. */
  inputs: { ageYears: number; sex: "female" | "male"; weightKg: number; heightCm: number; goal: NutritionGoalKey };
}

function finiteInRange(value: unknown, min: number, max: number): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

/** Parse/normalize helpers shared by UI inputs and stored-state hygiene. */
export function normalizeAgeYears(value: unknown): number | null {
  const n = finiteInRange(value, 0, 120);
  return n === null ? null : Math.round(n);
}

export function normalizeWeightKg(value: unknown): number | null {
  const n = finiteInRange(value, 1, 400);
  return n === null ? null : Math.round(n * 10) / 10;
}

export function normalizeHeightCm(value: unknown): number | null {
  const n = finiteInRange(value, 40, 250);
  return n === null ? null : Math.round(n * 10) / 10;
}

export function normalizeMemberSex(value: unknown): MemberSex | null {
  return value === "female" || value === "male" || value === "other" || value === "preferNotToSay" ? value : null;
}

export function normalizeNutritionGoal(value: unknown): NutritionGoalKey | null {
  return value === "maintain" || value === "lose" || value === "gain" || value === "muscle" || value === "health" ? value : null;
}

export function normalizeRestrictions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const clean = item.trim().slice(0, 30);
    if (clean && !out.some((v) => v.toLowerCase() === clean.toLowerCase())) out.push(clean);
    if (out.length >= 12) break;
  }
  return out;
}

/** Text-input parsers: return null for empty/garbage so the field clears. */
export function parseMeasureInput(text: string, normalize: (value: unknown) => number | null): number | null {
  const cleaned = text.replace(",", ".").trim();
  if (!cleaned) return null;
  return normalize(Number(cleaned));
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export interface RequirementsResult {
  estimate: RequirementsEstimate | null;
  /** Inputs still needed before any estimate can be produced. */
  missing: RequirementInputKey[];
  /** True when the member is a minor: BMR/micronutrient references for
   *  adults do not apply, so nothing is estimated. */
  minor: boolean;
}

export function estimateRequirements(member: FamilyMember): RequirementsResult {
  const ageYears = normalizeAgeYears(member.ageYears);
  const sex = normalizeMemberSex(member.sex);
  const weightKg = normalizeWeightKg(member.weightKg);
  const heightCm = normalizeHeightCm(member.heightCm);
  const goal = normalizeNutritionGoal(member.goal) ?? "maintain";

  const missing: RequirementInputKey[] = [];
  if (ageYears === null) missing.push("ageYears");
  // The Mifflin-St Jeor equation is sex-specific; "other"/unset is never
  // guessed into female/male — the member decides if/when to provide it.
  if (sex !== "female" && sex !== "male") missing.push("sex");
  if (weightKg === null) missing.push("weightKg");
  if (heightCm === null) missing.push("heightCm");

  const minor = ageYears !== null && ageYears < 18;
  if (missing.length > 0 || minor || ageYears === null || weightKg === null || heightCm === null || (sex !== "female" && sex !== "male")) {
    return { estimate: null, missing, minor };
  }

  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * ageYears + (sex === "female" ? -161 : 5);
  const rawTarget = bmr * ACTIVITY_FACTOR_ESTIMATE + GOAL_ENERGY_DELTA[goal];
  const energyKcal = Math.max(bmr, Math.round(rawTarget));
  const proteinG = round1(weightKg * GOAL_PROTEIN_PER_KG[goal]);

  return {
    estimate: {
      status: "estimated",
      memberId: member.id,
      bmrKcal: Math.round(bmr),
      energyKcal,
      energyRangeKcal: {
        min: Math.max(Math.round(bmr), Math.round(bmr * ACTIVITY_FACTOR_MIN + GOAL_ENERGY_DELTA[goal])),
        max: Math.round(bmr * ACTIVITY_FACTOR_MAX + GOAL_ENERGY_DELTA[goal]),
      },
      proteinG,
      carbohydratesG: Math.round((energyKcal * 0.5) / 4),
      fatG: Math.round((energyKcal * 0.3) / 9),
      fiberG: Math.round((energyKcal * 14) / 1000),
      micronutrients: {
        ironMg: sex === "female" ? 18 : 8,
        calciumMg: 1000,
        vitaminDMcg: 15,
        vitaminCMg: sex === "female" ? 75 : 90,
      },
      inputs: { ageYears, sex, weightKg, heightCm, goal },
    },
    missing,
    minor: false,
  };
}

/**
 * Portion scale relative to the 2000 kcal reference used by menu portions.
 * Without a complete body profile the scale is 1 (generic reference) and
 * `estimated` is false, so the UI never presents it as personalized.
 */
export function portionScaleFor(member: FamilyMember): { scale: number; estimated: boolean; energyKcal: number | null } {
  const { estimate } = estimateRequirements(member);
  if (!estimate) return { scale: 1, estimated: false, energyKcal: null };
  const scale = Math.min(2.5, Math.max(0.4, Math.round((estimate.energyKcal / REFERENCE_ENERGY_KCAL) * 100) / 100));
  return { scale, estimated: true, energyKcal: estimate.energyKcal };
}
