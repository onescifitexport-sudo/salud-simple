import { describe, expect, it } from "vitest";

import type { CheckIn, WellbeingEntry } from "../lib/salud/model";
import {
  buildWellbeingReport,
  dateRangeKeys,
  entryFromCheckIn,
  goalProgress,
  normalizeWellbeingEntries,
  normalizeWellbeingGoals,
  removeWellbeingEntry,
  summarizeWellbeing,
  upsertWellbeingEntry,
  weightSeries,
} from "../lib/salud/wellbeing-utils";

const m1 = "member-1";

function entry(partial: Partial<WellbeingEntry>): WellbeingEntry {
  return { id: "e1", memberId: m1, date: "2026-12-10", kind: "checkin", energy: 7, ...partial };
}

describe("wellbeing normalization (registered data only)", () => {
  it("drops entries with invalid dates, kinds or no valid metric — never invents values", () => {
    const out = normalizeWellbeingEntries([
      { id: "a", memberId: m1, date: "2026-12-10", kind: "checkin", energy: 7, water: 3, habits: ["walk", "bogus"], rest: "good" },
      { id: "b", memberId: m1, date: "2026-13-40", kind: "checkin", energy: 5 },
      { id: "c", memberId: m1, date: "2026-12-10", kind: "body" },
      { id: "d", memberId: m1, date: "2026-12-10", kind: "activity", activityMinutes: 99999 },
      { id: "e", memberId: m1, date: "2026-12-10", kind: "checkin", energy: 99 },
      "garbage",
      null,
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].habits).toEqual(["walk"]);
    expect(out[0].energy).toBe(7);
  });

  it("keeps body and activity metrics within sane ranges and drops the rest", () => {
    const out = normalizeWellbeingEntries([
      { id: "w", memberId: m1, date: "2026-12-09", kind: "body", weightKg: 70.5, waistCm: 82 },
      { id: "x", memberId: m1, date: "2026-12-10", kind: "activity", activityMinutes: 30, activityType: "  caminar " },
    ]);
    expect(out.map((e) => e.id)).toEqual(["w", "x"]);
    expect(out[0].weightKg).toBe(70.5);
    expect(out[1].activityType).toBe("caminar");
  });

  it("normalizes goals and drops invalid ones", () => {
    const out = normalizeWellbeingGoals([
      { id: "g1", memberId: m1, label: "  Bajar a 68 ", kind: "weightKg", target: 68, createdAt: "2026-12-01" },
      { id: "g2", memberId: m1, label: "", kind: "weightKg", target: 68, createdAt: "2026-12-01" },
      { id: "g3", memberId: m1, label: "X", kind: "nope", target: 5, createdAt: "2026-12-01" },
      { id: "g4", memberId: m1, label: "Y", kind: "checkinsWeek", target: -2, createdAt: "2026-12-01" },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].label).toBe("Bajar a 68");
  });
});

describe("correction semantics", () => {
  it("replaces the same-day check-in instead of duplicating it", () => {
    const first = upsertWellbeingEntry([], entry({ id: "e1" }));
    const second = upsertWellbeingEntry(first, entry({ id: "other-id", energy: 9 }));
    expect(second).toHaveLength(1);
    expect(second[0].energy).toBe(9);
  });

  it("replaces by id (edit) and deletes by id (authorized removal)", () => {
    let list = upsertWellbeingEntry([], entry({ id: "e1", kind: "body", weightKg: 71, energy: undefined }));
    list = upsertWellbeingEntry(list, entry({ id: "e1", kind: "body", weightKg: 70, energy: undefined }));
    expect(list).toHaveLength(1);
    expect(list[0].weightKg).toBe(70);
    expect(removeWellbeingEntry(list, "e1")).toHaveLength(0);
    expect(removeWellbeingEntry(list, "missing")).toHaveLength(1);
  });

  it("only saved check-ins become history entries", () => {
    const draft: CheckIn = { date: "2026-12-10", energy: 6, water: 2, rest: "good", habits: ["walk"], savedAt: "" };
    expect(entryFromCheckIn(draft, m1, "c1")).toBeNull();
    const saved = entryFromCheckIn({ ...draft, savedAt: "2026-12-10T20:00:00.000Z" }, m1, "c1");
    expect(saved?.kind).toBe("checkin");
    expect(saved?.habits).toEqual(["walk"]);
  });
});

describe("weekly/monthly summaries from registered entries only", () => {
  const entries: WellbeingEntry[] = [
    entry({ id: "1", date: "2026-12-04", kind: "activity", activityMinutes: 20, energy: undefined }),
    entry({ id: "2", date: "2026-12-08", energy: 8, habits: ["walk", "sleep"] }),
    entry({ id: "3", date: "2026-12-10", energy: 6, habits: ["walk"] }),
    entry({ id: "4", date: "2026-12-05", kind: "body", weightKg: 71, energy: undefined }),
    entry({ id: "5", date: "2026-12-10", kind: "body", weightKg: 70.2, energy: undefined }),
    entry({ id: "6", date: "2026-11-01", energy: 10 }),
    entry({ id: "7", memberId: "member-2", date: "2026-12-10", energy: 2 }),
  ];

  it("aggregates the last 7 days for one member", () => {
    const s = summarizeWellbeing(entries, m1, "2026-12-10", 7);
    expect(s.checkinDays).toBe(2);
    expect(s.avgEnergy).toBe(7);
    expect(s.totalActivityMinutes).toBe(20);
    expect(s.habitCounts.walk).toBe(2);
    expect(s.habitCounts.sleep).toBe(1);
    expect(s.latestWeightKg).toBe(70.2);
    expect(s.weightChangeKg).toBe(-0.8);
  });

  it("returns null (N/D) when nothing is registered", () => {
    const s = summarizeWellbeing([], m1, "2026-12-10", 7);
    expect(s.avgEnergy).toBeNull();
    expect(s.latestWeightKg).toBeNull();
    expect(s.weightChangeKg).toBeNull();
    expect(s.checkinDays).toBe(0);
  });

  it("builds ascending date ranges and a sorted weight series with gaps preserved", () => {
    expect(dateRangeKeys("2026-12-10", 3)).toEqual(["2026-12-08", "2026-12-09", "2026-12-10"]);
    expect(weightSeries(entries, m1)).toEqual([
      { date: "2026-12-05", weightKg: 71 },
      { date: "2026-12-10", weightKg: 70.2 },
    ]);
  });
});

describe("goals and report", () => {
  it("measures goal progress from registered data; weight is N/D until weighed", () => {
    const goal = { id: "g1", memberId: m1, label: "68 kg", kind: "weightKg" as const, target: 68, createdAt: "2026-12-01" };
    expect(goalProgress(goal, [], "2026-12-10").current).toBeNull();
    const withWeight = [entry({ id: "w", kind: "body", weightKg: 67.5, energy: undefined })];
    expect(goalProgress(goal, withWeight, "2026-12-10")).toEqual({ current: 67.5, target: 68, met: true });
  });

  it("report lists registered values and N/D for what is missing, without estimates", () => {
    const report = buildWellbeingReport({
      language: "es",
      memberId: m1,
      memberName: "Sofía",
      entries: [entry({ id: "2", date: "2026-12-09", energy: 8 })],
      goals: [],
      endKey: "2026-12-10",
      days: 7,
    });
    expect(report).toContain("Sofía");
    expect(report).toContain("Energía promedio (1–10): 8");
    expect(report).toContain("Peso más reciente (kg): N/D");
    expect(report).toContain("2026-12-09");
  });
});
