import { normalizeFoodName, type FamilyMember, type Profile } from "./model";

// Pure helpers for family preferences. Name matching only: hidden meat in
// compound dishes (broths, sauces) is not covered, hence the UI warnings.
const MEAT_STEMS = new Set([
  "salmon", "pollo", "pechuga", "carne", "res", "cerdo", "pescado", "atun",
  "camaron", "jamon", "tocino", "salchicha", "pavo", "cordero", "chorizo",
  "mortadela", "bistec", "higado",
  "beef", "pork", "chicken", "fish", "tuna", "shrimp", "ham", "bacon",
  "sausage", "turkey", "lamb", "meat", "steak",
]);

function stemmedTokens(value: string): string[] {
  return normalizeFoodName(value)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2)
    .map((token) => (token.endsWith("ces") ? `${token.slice(0, -3)}z` : token.endsWith("s") ? token.slice(0, -1) : token));
}

export function isMeatName(name: string): boolean {
  return stemmedTokens(name).some((token) => MEAT_STEMS.has(token));
}

export function memberIsVegetarian(member: FamilyMember): boolean {
  return member.preferences.some((preference) => {
    const normalized = normalizeFoodName(preference);
    return normalized === "vegetariana" || normalized === "vegetarian";
  });
}

/**
 * Members whose preferences apply. When the household turns family context
 * off, preferences stop shaping menus/recommendations. Allergy protection is
 * intentionally NOT gated by this flag (see provider): safety first.
 */
export function contextualMembers(profile: Profile): FamilyMember[] {
  return profile.useFamilyContext ? profile.members : [];
}

export function vegetarianMembers(profile: Profile): FamilyMember[] {
  return contextualMembers(profile).filter(memberIsVegetarian);
}

export function mealHasMeat(ingredientNames: string[]): boolean {
  return ingredientNames.some(isMeatName);
}

export function hasAiConsent(profile: Profile, key: keyof Profile["aiConsents"]): boolean {
  return profile.aiConsents?.[key] === true;
}
