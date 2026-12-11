import { normalizeFoodName } from "./model";
import type { FamilyMember, GroceryItem } from "./model";

export interface AllergyConflict {
  memberId: string;
  memberName: string;
  allergy: string;
}

export interface BlockedItem<T> {
  item: T;
  conflicts: AllergyConflict[];
}

/**
 * Tokenizes a food/allergy name and folds simple Spanish/English plurals
 * (huevos→huevo, nueces→nuez) so declared free-text allergies can be matched
 * against item names. This is name matching only: synonyms and hidden
 * ingredients in compound foods are NOT covered, which is why label
 * verification warnings remain in the UI.
 */
function stemmedTokens(value: string): string[] {
  return normalizeFoodName(value)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2)
    .map((token) => {
      if (token.endsWith("ces") && token.length > 4) return `${token.slice(0, -3)}z`;
      if (token.endsWith("s") && token.length > 3) return token.slice(0, -1);
      return token;
    });
}

export function foodNameMatchesAllergy(foodName: string, allergy: string): boolean {
  const food = normalizeFoodName(foodName);
  const declared = normalizeFoodName(allergy);
  if (!food || !declared) return false;
  if (food === declared) return true;
  const foodTokens = new Set(stemmedTokens(foodName));
  return stemmedTokens(allergy).some((token) => foodTokens.has(token));
}

export function findAllergyConflicts(foodName: string, members: FamilyMember[]): AllergyConflict[] {
  const conflicts: AllergyConflict[] = [];
  for (const member of members) {
    for (const allergy of member.allergies) {
      if (foodNameMatchesAllergy(foodName, allergy)) {
        conflicts.push({ memberId: member.id, memberName: member.name, allergy });
      }
    }
  }
  return conflicts;
}

export function describeAllergyConflicts(conflicts: AllergyConflict[]): string {
  return conflicts.map((conflict) => `${conflict.memberName}: ${conflict.allergy}`).join(", ");
}

export function partitionByAllergy<T extends { name: string }>(
  items: T[],
  members: FamilyMember[],
): { allowed: T[]; blocked: BlockedItem<T>[] } {
  const allowed: T[] = [];
  const blocked: BlockedItem<T>[] = [];
  for (const item of items) {
    const conflicts = findAllergyConflicts(item.name, members);
    if (conflicts.length > 0) {
      blocked.push({ item, conflicts });
    } else {
      allowed.push(item);
    }
  }
  return { allowed, blocked };
}

export function findListAllergyConflicts(
  list: GroceryItem[],
  members: FamilyMember[],
): BlockedItem<GroceryItem>[] {
  return list.flatMap((item) => {
    const conflicts = findAllergyConflicts(item.name, members);
    return conflicts.length > 0 ? [{ item, conflicts }] : [];
  });
}
