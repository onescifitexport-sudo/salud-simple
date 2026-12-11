import { normalizeAiConsents, type SaludState } from "./model";

/**
 * Cross-device sync payload helpers (pure).
 *
 * The payload is the household's own Salud Simple state, serialized locally
 * and only ever sent when the user has enabled sync on an authenticated
 * session. Parsing re-validates the shape before anything is applied, so a
 * malformed or truncated server copy can never replace local data.
 */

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
  if (envelope.v !== SYNC_PAYLOAD_VERSION || !envelope.state || typeof envelope.state !== "object") {
    return null;
  }
  const candidate = envelope.state as Partial<SaludState>;
  const profile = candidate.profile as SaludState["profile"] | undefined;
  if (!profile || typeof profile !== "object" || !Array.isArray(profile.members)) return null;
  if (!Array.isArray(candidate.list)) return null;

  // Re-normalize the safety-critical and preference fields exactly as local
  // hydration does, so a synced copy cannot smuggle in invalid consents.
  return {
    ...(candidate as SaludState),
    profile: {
      ...profile,
      aiConsents: normalizeAiConsents(profile.aiConsents),
    },
  };
}
