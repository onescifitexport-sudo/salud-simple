export type Language = "es" | "en";
export type PortionScale = 1 | 2 | 4;
export type GroceryCategory = "produce" | "proteins" | "dairy" | "staples" | "other";
export type RestQuality = "tired" | "good";
export type HabitId = "walk" | "veggies" | "water" | "sleep";

/** Sex used only for the published BMR equation, and only when the member
 *  chooses to provide it. "other"/unset means no estimate is produced. */
export type MemberSex = "female" | "male" | "other" | "preferNotToSay";
/** Self-chosen nutrition objective. Adjusts the energy estimate transparently;
 *  it is never a medical recommendation. */
export type NutritionGoalKey = "maintain" | "lose" | "gain" | "muscle" | "health";

export interface FamilyMember {
  id: string;
  name: string;
  allergies: string[];
  preferences: string[];
  /** fase 18: optional body profile for requirement estimates. All optional
   *  and null-tolerant so pre-existing saved states keep loading unchanged;
   *  missing values mean "not calculated", never guessed. */
  ageYears?: number | null;
  sex?: MemberSex | null;
  weightKg?: number | null;
  heightCm?: number | null;
  goal?: NutritionGoalKey | null;
  /** Cultural/dietary restrictions as free keywords (e.g. "halal", "kosher",
   *  "vegan", "sin cerdo"). Applied on top of allergies and vegetarian. */
  restrictions?: string[];
}

export interface Profile {
  name: string;
  city: string;
  familySize: number;
  /** Household currency as an ISO 4217 code (e.g. "MXN"). All amounts shown
   *  to the household are denominated in this currency; no FX conversion is
   *  performed because no rates are configured — values are never invented. */
  currency: string;
  budget: number;
  members: FamilyMember[];
  useFamilyContext: boolean;
  /** Five independent AI purposes. Each requires its own explicit opt-in;
   *  none is bundled with another, and all default to denied. */
  aiConsents: Record<AiConsentKey, boolean>;
  /** ISO 3166 country preference ("" = not set by the user). Kept as the
   *  residence alias for backward compatibility with stored states and
   *  existing screens (menus/locator read `country`). */
  country: string;
  /** Fase 20: country of residence (ISO 2 letters, "" = unset). Independent
   *  from the market country: a person may live in one country and shop in
   *  another. Falls back to `country` for profiles stored before fase 20. */
  residenceCountry?: string;
  /** Fase 20: country/market where food is bought (ISO 2 letters, "" = unset).
   *  Falls back to the residence country when unset. */
  marketCountry?: string;
  /** Fase 20: decimal separator preference ("comma" = 1,5 · "dot" = 1.5). */
  numberFormat?: "comma" | "dot";
  /** Unit system preference for quantities shown to the household. */
  units: "metric" | "imperial";
  /** Explicit opt-in for uploading this household state to the account server.
   *  Defaults to false: nothing leaves the device until the user turns it on. */
  syncEnabled: boolean;
  /** Optional daily goals for the food diary. Null = no goal set (never invented). */
  calorieGoalKcal: number | null;
  proteinGoalG: number | null;
}

/** A positive, bounded daily goal, or null when unset/invalid. */
export function normalizeDailyGoal(value: unknown, max: number): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 && n <= max ? Math.round(n) : null;
}

export function normalizeNumberFormat(value: unknown): "comma" | "dot" {
  return value === "dot" ? "dot" : "comma";
}

/**
 * Fase 20 international context with back-compatible fallbacks: profiles
 * stored before fase 20 only have `country`, which reads as residence and,
 * when no separate market was set, also as the purchase market. Changing
 * residence/market never touches any other profile data.
 */
export function internationalContext(profile: Pick<Profile, "country" | "residenceCountry" | "marketCountry" | "numberFormat">): {
  residenceCountry: string;
  marketCountry: string;
  numberFormat: "comma" | "dot";
} {
  const residenceCountry = profile.residenceCountry || profile.country || "";
  const marketCountry = profile.marketCountry || residenceCountry;
  return { residenceCountry, marketCountry, numberFormat: normalizeNumberFormat(profile.numberFormat) };
}

/** Formats a number with the household decimal separator. Integers stay plain. */
export function formatDecimalForProfile(value: number, profile: Pick<Profile, "numberFormat">, digits = 1): string {
  if (!Number.isFinite(value)) return "—";
  const fixed = value.toFixed(digits).replace(/\.?0+$/, "");
  return normalizeNumberFormat(profile.numberFormat) === "comma" ? fixed.replace(".", ",") : fixed;
}


export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

/** One food logged in the diary, with the nutrient profile snapshot used. */
export interface MealLogEntry {
  id: string;
  memberId: string;
  date: string; // YYYY-MM-DD
  mealType: MealType;
  foodId: string | null;
  name: string;
  amountGrams: number | null;
  profile: import("./data").NutrientProfile | null;
}

export interface PantryItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  category: GroceryCategory;
  expiresOn: string | null; // YYYY-MM-DD, null = no date declared
  addedOn: string; // YYYY-MM-DD or ""
}

export function normalizeCountryCode(value: string | undefined | null): string {
  const code = (value ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : "";
}

export function normalizeUnits(value: string | undefined | null): "metric" | "imperial" {
  return value === "imperial" ? "imperial" : "metric";
}

export type AiConsentKey = "assistant" | "labelReading" | "menuSuggestions" | "shoppingOptimization" | "wellbeingAnalysis";

export const AI_CONSENT_KEYS: AiConsentKey[] = [
  "assistant", "labelReading", "menuSuggestions", "shoppingOptimization", "wellbeingAnalysis",
];

export const DEFAULT_AI_CONSENTS: Record<AiConsentKey, boolean> = {
  assistant: false, labelReading: false, menuSuggestions: false,
  shoppingOptimization: false, wellbeingAnalysis: false,
};

/** Fill missing/invalid consent flags with denied, keeping granted ones. */
export function normalizeAiConsents(value: Partial<Record<AiConsentKey, unknown>> | undefined | null): Record<AiConsentKey, boolean> {
  return Object.fromEntries(AI_CONSENT_KEYS.map((key) => [key, value?.[key] === true])) as Record<AiConsentKey, boolean>;
}

/** Uppercase 3-letter ISO code, falling back to MXN for anything invalid. */
export function normalizeCurrencyCode(value: string | undefined | null): string {
  const code = (value ?? "").trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : "MXN";
}

export function formatHouseholdMoney(amount: number, currency: string, language: Language): string {
  return new Intl.NumberFormat(language === "es" ? "es-MX" : "en-US", {
    style: "currency",
    currency: normalizeCurrencyCode(currency),
    maximumFractionDigits: 0,
  }).format(amount);
}

export interface GroceryItem {
  id: string;
  name: string;
  category: GroceryCategory;
  quantity: number;
  checked: boolean;
  source: "menu" | "manual" | "demo";
  sampleEstimate?: number;
}

export interface NewGroceryItem {
  name: string;
  category: GroceryCategory;
  quantity?: number;
  source?: "menu" | "manual";
  sampleEstimate?: number;
}

export interface CheckIn {
  date: string;
  energy: number;
  water: number;
  rest: RestQuality;
  habits: HabitId[];
  savedAt: string;
}

/** One registered wellbeing record. Every numeric field is a value the
 *  person typed in; nothing is estimated or derived here. Absent fields
 *  stay absent and are shown as N/D, never filled in. */
export interface WellbeingEntry {
  id: string;
  memberId: string;
  date: string; // YYYY-MM-DD
  kind: "checkin" | "body";
  energy?: number;
  water?: number;
  rest?: RestQuality;
  habits?: HabitId[];
  weightKg?: number;
  waistCm?: number;
  note?: string;
}

export type WellbeingGoalKind = "weightKg" | "checkinsWeek";

export interface WellbeingGoal {
  id: string;
  memberId: string;
  label: string;
  kind: WellbeingGoalKind;
  target: number;
  createdAt: string; // YYYY-MM-DD
  completedAt?: string;
}

export interface SaludState {
  language: Language;
  scale: PortionScale;
  profile: Profile;
  list: GroceryItem[];
  checkIn: CheckIn | null;
  /** Registered wellbeing history (local by default; only uploads when the
   *  household explicitly enables sync). Oldest features keep working
   *  without it: an empty history simply means "nothing registered yet". */
  wellbeing: WellbeingEntry[];
  goals: WellbeingGoal[];
  mealLog: MealLogEntry[];
  pantry: PantryItem[];
  lastListUndo: GroceryItem[] | null;
}

export const STORAGE_KEY = "salud-simple-local-v1";

export const DEFAULT_STATE: SaludState = {
  language: "es",
  scale: 2,
  profile: {
    name: "Sofía",
    city: "Ciudad de México",
    familySize: 2,
    currency: "MXN",
    budget: 1200,
    useFamilyContext: true,
    aiConsents: { ...DEFAULT_AI_CONSENTS },
    country: "",
    residenceCountry: "",
    marketCountry: "",
    numberFormat: "comma",
    units: "metric",
    syncEnabled: false,
    calorieGoalKcal: null,
    proteinGoalG: null,
    members: [
      {
        id: "member-1",
        name: "Sofía",
        allergies: [],
        preferences: ["Comidas sencillas"],
      },
      {
        id: "member-2",
        name: "Alex",
        allergies: [],
        preferences: [],
      },
    ],
  },
  list: [
    { id: "demo-1", name: "Yogur natural", category: "dairy", quantity: 1, checked: false, source: "demo", sampleEstimate: 48 },
    { id: "demo-2", name: "Avena", category: "staples", quantity: 1, checked: false, source: "demo", sampleEstimate: 36 },
    { id: "demo-3", name: "Arándanos", category: "produce", quantity: 1, checked: true, source: "demo", sampleEstimate: 62 },
    { id: "demo-4", name: "Quinoa", category: "staples", quantity: 1, checked: false, source: "demo", sampleEstimate: 74 },
    { id: "demo-5", name: "Aguacate", category: "produce", quantity: 2, checked: false, source: "demo", sampleEstimate: 58 },
    { id: "demo-6", name: "Pechuga de pollo", category: "proteins", quantity: 1, checked: false, source: "demo", sampleEstimate: 96 },
  ],
  checkIn: null,
  wellbeing: [],
  goals: [],
  mealLog: [],
  pantry: [],
  lastListUndo: null,
};

export const CATEGORY_ORDER: GroceryCategory[] = ["produce", "proteins", "dairy", "staples", "other"];

export const CATEGORY_TRANSLATION: Record<GroceryCategory, string> = {
  produce: "categoryProduce",
  proteins: "categoryProteins",
  dairy: "categoryDairy",
  staples: "categoryStaples",
  other: "categoryOther",
};

export function todayKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function normalizeFoodName(value: string): string {
  return value.trim().toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
