import { describe, expect, it } from "vitest";

import { markCheckInSaved, updateCheckInDraft } from "../lib/salud/checkin-utils";
import type { CheckIn } from "../lib/salud/model";

const day = "2026-12-10";
const saved: CheckIn = {
  date: day,
  energy: 7,
  water: 2,
  rest: "good",
  habits: ["walk"],
  savedAt: "2026-12-10T15:00:00.000Z",
};

describe("salud check-in save rules", () => {
  it("clears the saved marker whenever a saved day is edited", () => {
    const edited = updateCheckInDraft(saved, (checkIn) => ({ ...checkIn, water: 3 }), day);
    expect(edited).toMatchObject({ date: day, water: 3, savedAt: "" });
  });

  it("starts a new day with a clean draft instead of carrying yesterday's values", () => {
    const nextDay = "2026-12-11";
    const draft = updateCheckInDraft(saved, (checkIn) => checkIn, nextDay);
    expect(draft).toMatchObject({ date: nextDay, energy: 6, water: 0, rest: "good", habits: [], savedAt: "" });
  });

  it("marks the current day's draft saved without mutating the previous value", () => {
    const timestamp = "2026-12-10T16:00:00.000Z";
    const updated = markCheckInSaved(saved, day, timestamp);
    expect(updated.savedAt).toBe(timestamp);
    expect(updated.energy).toBe(7);
    expect(saved.savedAt).toBe("2026-12-10T15:00:00.000Z");
  });
});
