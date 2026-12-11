import { describe, expect, it } from "vitest";

import { DEFAULT_STATE, normalizeCountryCode, normalizeUnits } from "../lib/salud/model";
import { buildSyncPayload, parseSyncPayload, SYNC_PAYLOAD_MAX_CHARS } from "../lib/salud/sync-utils";

describe("sync payload", () => {
  it("round-trips the household state without the transient undo buffer", () => {
    const state = {
      ...DEFAULT_STATE,
      list: [{ id: "a", name: "Lentejas", category: "staples" as const, checked: false, sampleEstimate: 30, quantity: 1, source: "manual" as const }],
      lastListUndo: [{ id: "b", name: "Arroz", category: "staples" as const, checked: false, sampleEstimate: 20, quantity: 1, source: "manual" as const }],
    };
    const raw = buildSyncPayload(state);
    expect(raw).not.toContain("lastListUndo");
    const parsed = parseSyncPayload(raw);
    expect(parsed?.list).toHaveLength(1);
    expect(parsed?.profile.name).toBe(DEFAULT_STATE.profile.name);
  });

  it("re-normalizes AI consents so a synced copy cannot enable them silently", () => {
    const raw = JSON.stringify({
      v: 1,
      state: {
        ...DEFAULT_STATE,
        profile: {
          ...DEFAULT_STATE.profile,
          aiConsents: { assistant: "yes", labelReading: true },
        },
      },
    });
    const parsed = parseSyncPayload(raw);
    expect(parsed?.profile.aiConsents.assistant).toBe(false);
    expect(parsed?.profile.aiConsents.labelReading).toBe(true);
    expect(parsed?.profile.aiConsents.wellbeingAnalysis).toBe(false);
  });

  it("refuses malformed, foreign or oversized payloads", () => {
    expect(parseSyncPayload(null)).toBeNull();
    expect(parseSyncPayload("{not json")).toBeNull();
    expect(parseSyncPayload(JSON.stringify({ v: 99, state: DEFAULT_STATE }))).toBeNull();
    expect(parseSyncPayload(JSON.stringify({ v: 1, state: { profile: {}, list: [] } }))).toBeNull();
    expect(parseSyncPayload("x".repeat(SYNC_PAYLOAD_MAX_CHARS + 1))).toBeNull();
  });
});

describe("international preferences", () => {
  it("normalizes country codes and falls back to unset", () => {
    expect(normalizeCountryCode("mx")).toBe("MX");
    expect(normalizeCountryCode("MEX")).toBe("");
    expect(normalizeCountryCode(undefined)).toBe("");
  });

  it("defaults units to metric", () => {
    expect(normalizeUnits("imperial")).toBe("imperial");
    expect(normalizeUnits("weird")).toBe("metric");
    expect(DEFAULT_STATE.profile.syncEnabled).toBe(false);
  });
});
