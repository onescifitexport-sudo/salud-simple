import type { CheckIn, HabitId } from "./model";
import { todayKey } from "./model";

function blankCheckIn(date: string): CheckIn {
  return { date, energy: 6, water: 0, rest: "good", habits: [] as HabitId[], savedAt: "" };
}

export function updateCheckInDraft(
  current: CheckIn | null,
  recipe: (checkIn: CheckIn) => CheckIn,
  date = todayKey(),
): CheckIn {
  const base = current?.date === date ? current : blankCheckIn(date);
  const updated = recipe(base);
  return { ...updated, date, savedAt: "" };
}

export function markCheckInSaved(
  current: CheckIn | null,
  date = todayKey(),
  savedAt = new Date().toISOString(),
): CheckIn {
  const base = current?.date === date ? current : blankCheckIn(date);
  return { ...base, date, savedAt };
}
