import { AI_CONSENT_VERSION, type AiConsentKey } from "../../shared/ai-consents";
import { appendAuditLog, getLatestAiConsent } from "../db";
import { TRPCError } from "@trpc/server";

export const AI_CONSENT_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;

export function aiConsentAction(key: AiConsentKey): string {
  return `ai.consent.${key}`;
}

/** Consent events live in the existing audit trail; no schema change required. */
export function serializeAiConsent(granted: boolean): string {
  return JSON.stringify({ granted, version: AI_CONSENT_VERSION });
}

export async function recordAiConsent(userId: number, key: AiConsentKey, granted: boolean): Promise<void> {
  await appendAuditLog(userId, aiConsentAction(key), serializeAiConsent(granted));
}

/**
 * The latest server-recorded decision for this user and purpose must be an
 * explicit grant of the current version, recorded within the retention year.
 * A `consentGranted: true` flag sent by the client is never enough on its own.
 */
export async function requireAiConsent(userId: number, key: AiConsentKey): Promise<void> {
  let row: { meta: string | null; createdAt: Date | string } | null;
  try {
    row = await getLatestAiConsent(userId, aiConsentAction(key));
  } catch {
    row = null;
  }

  let granted = false;
  if (row) {
    try {
      const parsed = JSON.parse(row.meta ?? "null") as { granted?: unknown; version?: unknown } | null;
      granted = parsed?.granted === true && parsed?.version === AI_CONSENT_VERSION;
    } catch {
      granted = false;
    }
  }
  const ageMs = row ? Date.now() - new Date(row.createdAt).getTime() : Infinity;
  if (!granted || !Number.isFinite(ageMs) || ageMs < 0 || ageMs > AI_CONSENT_MAX_AGE_MS) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "AI consent is not active on the server for this account.",
    });
  }
}
