import { z } from "zod";

import { normalizeAiConsents, type SaludState } from "./model";
import { normalizeWellbeingEntries, normalizeWellbeingGoals } from "./wellbeing-utils";

/**
 * Cross-device sync payload helpers (pure).
 *
 * The payload is the household's own Salud Simple state, serialized locally
 * and only ever sent when the user has enabled sync on an authenticated
 * session. Parsing re-validates the shape before anything is applied, so a
 * malformed or truncated server copy can never replace local data.
 */


const shortText = z.string().max(200);
const longText = z.string().max(4000);
const optionalNumber = z.number().finite().nullable().optional();

const nutrientProfileSchema = z
  .object({
    basis: z.enum(["100g", "100ml", "serving"]),
    servingSizeGrams: optionalNumber,
    energyKcal: optionalNumber,
    proteinG: optionalNumber,
    carbohydratesG: optionalNumber,
    sugarsG: optionalNumber,
    fatG: optionalNumber,
    saturatedFatG: optionalNumber,
    fiberG: optionalNumber,
    sodiumMg: optionalNumber,
    potassiumMg: optionalNumber,
    magnesiumMg: optionalNumber,
    calciumMg: optionalNumber,
    status: z.string().max(40),
    sourceName: shortText.nullable(),
    sourceId: shortText.nullable(),
    sourceUrl: longText.nullable(),
    accessedAt: shortText.nullable(),
    preparation: longText.nullable(),
    notes: longText,
  })
  .loose();

const memberSchema = z
  .object({
    id: shortText.min(1),
    name: shortText,
    allergies: z.array(shortText).max(100),
    preferences: z.array(shortText).max(100).optional(),
    ageYears: optionalNumber,
    sex: z.enum(["female", "male", "other", "preferNotToSay"]).nullable().optional(),
    weightKg: optionalNumber,
    heightCm: optionalNumber,
    goal: z.enum(["maintain", "lose", "gain", "muscle", "health"]).nullable().optional(),
    restrictions: z.array(shortText).max(100).optional(),
  })
  .loose();

const profileSchema = z
  .object({
    name: shortText,
    city: shortText.optional(),
    familySize: z.number().int().min(1).max(100).optional(),
    currency: z.string().max(8).optional(),
    budget: z.number().finite().min(0).max(1e12).optional(),
    members: z.array(memberSchema).max(100),
    useFamilyContext: z.boolean().optional(),
    aiConsents: z.record(z.string(), z.unknown()).optional(),
    country: z.string().max(8).optional(),
    residenceCountry: z.string().max(8).optional(),
    marketCountry: z.string().max(8).optional(),
    numberFormat: z.enum(["comma", "dot"]).optional(),
    units: z.enum(["metric", "imperial"]).optional(),
    syncEnabled: z.boolean().optional(),
    calorieGoalKcal: optionalNumber,
    proteinGoalG: optionalNumber,
  })
  .loose();

const grocerySchema = z
  .object({
    id: shortText.min(1),
    name: shortText,
    category: z.enum(["produce", "proteins", "dairy", "staples", "other"]),
    quantity: z.number().finite().min(0).max(1e6),
    checked: z.boolean(),
    source: z.enum(["menu", "manual", "demo"]),
    sampleEstimate: z.number().finite().min(0).max(1e9).optional(),
  })
  .loose();

const mealLogSchema = z
  .object({
    id: shortText.min(1),
    memberId: shortText,
    date: z.string().max(32),
    mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
    foodId: shortText.nullable(),
    name: shortText,
    amountGrams: optionalNumber,
    profile: nutrientProfileSchema.nullable(),
  })
  .loose();

const pantrySchema = z
  .object({
    id: shortText.min(1),
    name: shortText,
    quantity: z.number().finite().min(0).max(1e6),
    unit: shortText,
    category: z.enum(["produce", "proteins", "dairy", "staples", "other"]),
    expiresOn: shortText.nullable(),
    addedOn: shortText,
  })
  .loose();

const checkInSchema = z
  .object({
    date: shortText,
    energy: z.number().finite(),
    water: z.number().finite(),
    rest: z.enum(["tired", "good"]),
    habits: z.array(z.enum(["walk", "veggies", "water", "sleep"])).max(10),
    savedAt: shortText,
  })
  .loose();

const wellbeingSchema = z
  .object({
    id: shortText.min(1),
    memberId: shortText,
    date: shortText,
    kind: z.enum(["checkin", "body"]),
    energy: optionalNumber,
    water: optionalNumber,
    rest: z.enum(["tired", "good"]).optional(),
    habits: z.array(z.enum(["walk", "veggies", "water", "sleep"])).max(10).optional(),
    weightKg: optionalNumber,
    waistCm: optionalNumber,
    note: longText.optional(),
  })
  .loose();

const goalSchema = z
  .object({
    id: shortText.min(1),
    memberId: shortText,
    label: shortText,
    kind: z.enum(["weightKg", "checkinsWeek"]),
    target: z.number().finite(),
    createdAt: shortText,
    completedAt: shortText.optional(),
  })
  .loose();

const stateSchema = z
  .object({
    language: z.enum(["es", "en"]),
    scale: z.union([z.literal(1), z.literal(2), z.literal(4)]),
    profile: profileSchema,
    list: z.array(grocerySchema).max(5000),
    checkIn: checkInSchema.nullable().optional(),
    wellbeing: z.array(wellbeingSchema).max(100000).optional(),
    goals: z.array(goalSchema).max(10000).optional(),
    mealLog: z.array(mealLogSchema).max(100000).optional(),
    pantry: z.array(pantrySchema).max(10000).optional(),
  })
  .loose();

export const SYNC_PAYLOAD_VERSION = 1;

/** Server-side cap is 256 KiB; stay below it so a save can never be rejected. */
export const SYNC_PAYLOAD_MAX_CHARS = 262_144;

export function buildSyncPayload(state: SaludState): string {
  // lastListUndo is a transient UI affordance, not household data worth syncing.
  const { lastListUndo: _dropped, ...rest } = state;
  return JSON.stringify({ v: SYNC_PAYLOAD_VERSION, state: rest });
}

export function parseSyncPayload(raw: string | null | undefined): SaludState | null {
  if (!raw || raw.length > SYNC_PAYLOAD_MAX_CHARS) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const envelope = parsed as { v?: unknown; state?: unknown };
  if (envelope.v !== SYNC_PAYLOAD_VERSION) return null;
  const validated = stateSchema.safeParse(envelope.state);
  if (!validated.success) return null;
  const candidate = validated.data as unknown as Partial<SaludState>;
  const profile = candidate.profile as SaludState["profile"];

  // Re-normalize the safety-critical and preference fields exactly as local
  // hydration does, so a synced copy cannot smuggle in invalid consents.
  return {
    ...(candidate as SaludState),
    wellbeing: normalizeWellbeingEntries(candidate.wellbeing),
    goals: normalizeWellbeingGoals(candidate.goals),
    profile: {
      ...profile,
      aiConsents: normalizeAiConsents(profile.aiConsents),
    },
  };
}

/**
 * Pure optimistic-concurrency decision for sync saves, shared by the server
 * and tests: a save only proceeds when the caller's known base version still
 * matches the server's current version; otherwise it is a conflict and the
 * caller must download first instead of overwriting another device.
 */
export function evaluateSyncSave(
  currentVersion: number | null,
  baseVersion: number,
): { decision: "saved"; version: number } | { decision: "conflict"; version: number } {
  const current = currentVersion ?? 0;
  if (current !== baseVersion) return { decision: "conflict", version: current };
  return { decision: "saved", version: current + 1 };
}
