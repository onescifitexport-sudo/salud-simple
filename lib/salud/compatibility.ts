import { foodNameMatchesAllergy } from "./allergy-utils";
import { isMeatName, memberIsVegetarian } from "./family-utils";
import type { FamilyMember } from "./model";
import { evaluateProductSafety, type ScannedProduct } from "./scanner-utils";

/**
 * Fase 20 — central food-compatibility engine (§7).
 *
 * ONE vocabulary shared by search, products/scanner, equivalences,
 * substitutions, menus, pantry and shopping lists:
 * "compatible" | "conflict" | "not-verifiable".
 *
 * It does not re-implement the safeguards; it reuses them so every route
 * gives the same answer:
 * - allergies: `foodNameMatchesAllergy` (never gated by useFamilyContext);
 * - products: `evaluateProductSafety` (blocked/unknown/compatible);
 * - vegetarian preference never deactivates allergy protection;
 * - missing ingredient/allergen information is "not-verifiable", never safe.
 */
export type CompatibilityVerdict = "compatible" | "conflict" | "not-verifiable";

export interface CompatibilityConflict {
  memberId: string;
  memberName: string;
  allergy: string;
}

export interface CompatibilityResult {
  verdict: CompatibilityVerdict;
  allergyConflicts: CompatibilityConflict[];
  vegetarianConflicts: string[];
  /** True when shop knowledge was missing, so "compatible" only means no
   *  known conflict — never a guarantee. */
  incomplete: boolean;
}

/** Name/ingredient path (catalog, menus, equivalences, shopping lists). */
export function evaluateFoodCompatibility(
  names: readonly (string | null | undefined)[],
  members: readonly FamilyMember[],
  applyPreferences = true,
): CompatibilityResult {
  const clean = names.filter((n): n is string => typeof n === "string" && n.trim().length > 0);
  const allergyConflicts: CompatibilityConflict[] = [];
  for (const member of members) {
    for (const allergy of member.allergies ?? []) {
      if (clean.some((name) => foodNameMatchesAllergy(name, allergy))) {
        allergyConflicts.push({ memberId: member.id, memberName: member.name, allergy });
      }
    }
  }
  const vegetarianConflicts = applyPreferences
    ? members.filter((m) => memberIsVegetarian(m) && clean.some(isMeatName)).map((m) => m.name)
    : [];
  if (allergyConflicts.length > 0 || vegetarianConflicts.length > 0) {
    return { verdict: "conflict", allergyConflicts, vegetarianConflicts, incomplete: false };
  }
  return { verdict: "compatible", allergyConflicts, vegetarianConflicts, incomplete: false };
}

/** Product/label path (scanner): delegates to the existing product guard. */
export function evaluateProductCompatibility(product: ScannedProduct, members: readonly FamilyMember[]): CompatibilityResult {
  const safety = evaluateProductSafety(product, members as FamilyMember[]);
  const vegetarianConflicts =
    members
      .filter((m) => memberIsVegetarian(m) && isMeatName(`${product.name ?? ""} ${product.ingredientsText ?? ""}`))
      .map((m) => m.name);
  const verdict: CompatibilityVerdict =
    safety.verdict === "blocked" || vegetarianConflicts.length > 0
      ? "conflict"
      : safety.verdict === "compatible"
        ? "compatible"
        : "not-verifiable";
  return { verdict, allergyConflicts: safety.conflicts, vegetarianConflicts, incomplete: safety.incomplete };
}

export function isBlocked(result: CompatibilityResult): boolean {
  return result.verdict === "conflict";
}

/** UI label key: safe to show, blocked, or not verifiable. */
export function compatibilityLabelKey(result: CompatibilityResult): "compatible" | "blocked" | "unverified" {
  if (result.verdict === "conflict") return "blocked";
  if (result.verdict === "not-verifiable") return "unverified";
  return "compatible";
}
