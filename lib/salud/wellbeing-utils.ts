import type {
  CheckIn,
  HabitId,
  Language,
  RestQuality,
  WellbeingEntry,
  WellbeingGoal,
  WellbeingGoalKind,
} from "./model";
import { todayKey } from "./model";

/**
 * Pure wellbeing-history logic. Core rule: nothing here invents a
 * measurement. Every number in an entry was typed in by the person;
 * summaries aggregate only registered entries and report null (shown as
 * N/D) when there is no registered data for a field.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HABIT_IDS: HabitId[] = ["walk", "veggies", "water", "sleep"];
const ENTRY_KINDS = ["checkin", "body", "activity"] as const;
const GOAL_KINDS: WellbeingGoalKind[] = ["weightKg", "activityMinutesWeek", "checkinsWeek"];

export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function finiteInRange(value: unknown, min: number, max: number): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : undefined;
}

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().slice(0, max);
  return trimmed.length > 0 ? trimmed : undefined;
}

function sortEntries(entries: WellbeingEntry[]): WellbeingEntry[] {
  return [...entries].sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date < b.date ? -1 : 1));
}

/** Validate untrusted records (storage/sync payloads). Invalid fields are
 *  dropped; an entry with no valid metric for its kind is dropped entirely
 *  rather than completed with invented defaults. */
export function normalizeWellbeingEntries(value: unknown): WellbeingEntry[] {
  if (!Array.isArray(value)) return [];
  const byId = new Map<string, WellbeingEntry>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const id = cleanText(r.id, 100);
    const memberId = cleanText(r.memberId, 100);
    const kind = ENTRY_KINDS.find((k) => k === r.kind);
    if (!id || !memberId || !kind || !isValidDateKey(r.date)) continue;
    const entry: WellbeingEntry = { id, memberId, date: r.date, kind };
    if (kind === "checkin") {
      entry.energy = finiteInRange(r.energy, 1, 10);
      entry.water = finiteInRange(r.water, 0, 20);
      entry.rest = r.rest === "tired" || r.rest === "good" ? (r.rest as RestQuality) : undefined;
      entry.habits = Array.isArray(r.habits)
        ? HABIT_IDS.filter((h) => (r.habits as unknown[]).includes(h))
        : undefined;
      if (entry.energy === undefined && entry.water === undefined && !entry.rest && !(entry.habits?.length)) continue;
    } else if (kind === "body") {
      entry.weightKg = finiteInRange(r.weightKg, 20, 500);
      entry.waistCm = finiteInRange(r.waistCm, 30, 300);
      if (entry.weightKg === undefined && entry.waistCm === undefined) continue;
    } else {
      entry.activityMinutes = finiteInRange(r.activityMinutes, 0, 1440);
      entry.activityType = cleanText(r.activityType, 60);
      if (entry.activityMinutes === undefined && !entry.activityType) continue;
    }
    entry.note = cleanText(r.note, 200);
    byId.set(id, entry);
  }
  return sortEntries([...byId.values()]);
}

export function normalizeWellbeingGoals(value: unknown): WellbeingGoal[] {
  if (!Array.isArray(value)) return [];
  const out: WellbeingGoal[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const id = cleanText(r.id, 100);
    const memberId = cleanText(r.memberId, 100);
    const label = cleanText(r.label, 120);
    const kind = GOAL_KINDS.find((k) => k === r.kind);
    const target = finiteInRange(r.target, 0.01, 100000);
    if (!id || !memberId || !label || !kind || target === undefined || !isValidDateKey(r.createdAt)) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    const goal: WellbeingGoal = { id, memberId, label, kind, target, createdAt: r.createdAt };
    if (isValidDateKey(r.completedAt)) goal.completedAt = r.completedAt;
    out.push(goal);
  }
  return out;
}

/** Insert or replace. Replacing by id is the correction path; a second
 *  check-in for the same person/day replaces the first (one daily record
 *  per person, corrected in place rather than duplicated). */
export function upsertWellbeingEntry(entries: WellbeingEntry[], entry: WellbeingEntry): WellbeingEntry[] {
  const rest = entries.filter(
    (e) => e.id !== entry.id && !(entry.kind === "checkin" && e.kind === "checkin" && e.memberId === entry.memberId && e.date === entry.date),
  );
  return sortEntries([...rest, entry]);
}

export function removeWellbeingEntry(entries: WellbeingEntry[], id: string): WellbeingEntry[] {
  return entries.filter((e) => e.id !== id);
}

export function upsertWellbeingGoal(goals: WellbeingGoal[], goal: WellbeingGoal): WellbeingGoal[] {
  return [...goals.filter((g) => g.id !== goal.id), goal];
}

export function removeWellbeingGoal(goals: WellbeingGoal[], id: string): WellbeingGoal[] {
  return goals.filter((g) => g.id !== id);
}

/** Convert a saved daily check-in into a history entry. Unsaved drafts
 *  (no savedAt) produce nothing: only a deliberate save is registered. */
export function entryFromCheckIn(checkIn: CheckIn | null, memberId: string, id: string): WellbeingEntry | null {
  if (!checkIn || !checkIn.savedAt || !isValidDateKey(checkIn.date)) return null;
  return {
    id,
    memberId,
    date: checkIn.date,
    kind: "checkin",
    energy: checkIn.energy,
    water: checkIn.water,
    rest: checkIn.rest,
    habits: [...checkIn.habits],
  };
}

export function entriesForMember(entries: WellbeingEntry[], memberId: string): WellbeingEntry[] {
  return entries.filter((e) => e.memberId === memberId);
}

/** Ascending YYYY-MM-DD keys for the `days` days ending at `endKey` (inclusive). */
export function dateRangeKeys(endKey: string, days: number): string[] {
  const end = isValidDateKey(endKey) ? endKey : todayKey();
  const [y, m, d] = end.split("-").map(Number);
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(y, m - 1, d - i);
    keys.push(todayKey(dt));
  }
  return keys;
}

export interface WellbeingSummary {
  days: number;
  checkinDays: number;
  avgEnergy: number | null;
  totalActivityMinutes: number;
  activityDays: number;
  habitCounts: Record<HabitId, number>;
  latestWeightKg: number | null;
  latestWaistCm: number | null;
  weightChangeKg: number | null;
}

/** Aggregates ONLY registered entries inside the window. Fields with no
 *  registered data are null (N/D), never estimated. */
export function summarizeWellbeing(entries: WellbeingEntry[], memberId: string, endKey: string, days = 7): WellbeingSummary {
  const range = new Set(dateRangeKeys(endKey, days));
  const mine = entriesForMember(entries, memberId).filter((e) => range.has(e.date));
  const checkins = mine.filter((e) => e.kind === "checkin");
  const energies = checkins.map((e) => e.energy).filter((v): v is number => v !== undefined);
  const activities = mine.filter((e) => e.kind === "activity");
  const bodies = mine.filter((e) => e.kind === "body").sort((a, b) => (a.date < b.date ? -1 : 1));
  const weights = bodies.map((e) => e.weightKg).filter((v): v is number => v !== undefined);
  const waists = bodies.map((e) => e.waistCm).filter((v): v is number => v !== undefined);
  const habitCounts = Object.fromEntries(HABIT_IDS.map((h) => [h, 0])) as Record<HabitId, number>;
  for (const c of checkins) for (const h of c.habits ?? []) habitCounts[h] += 1;
  return {
    days,
    checkinDays: checkins.length,
    avgEnergy: energies.length ? Math.round((energies.reduce((a, b) => a + b, 0) / energies.length) * 10) / 10 : null,
    totalActivityMinutes: activities.reduce((sum, e) => sum + (e.activityMinutes ?? 0), 0),
    activityDays: new Set(activities.map((e) => e.date)).size,
    habitCounts,
    latestWeightKg: weights.length ? weights[weights.length - 1] : null,
    latestWaistCm: waists.length ? waists[waists.length - 1] : null,
    weightChangeKg: weights.length >= 2 ? Math.round((weights[weights.length - 1] - weights[0]) * 10) / 10 : null,
  };
}

export interface WeightPoint { date: string; weightKg: number }

/** Ascending registered weight points for charting (gaps stay gaps). */
export function weightSeries(entries: WellbeingEntry[], memberId: string): WeightPoint[] {
  return entriesForMember(entries, memberId)
    .filter((e) => e.kind === "body" && e.weightKg !== undefined)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((e) => ({ date: e.date, weightKg: e.weightKg as number }));
}

export interface GoalProgress { current: number | null; target: number; met: boolean }

/** Progress computed from registered entries only. Weight goals are null
 *  (N/D) until a weight is registered; weekly counts are sums of records. */
export function goalProgress(goal: WellbeingGoal, entries: WellbeingEntry[], endKey: string): GoalProgress {
  if (goal.kind === "weightKg") {
    const series = weightSeries(entries, goal.memberId);
    const current = series.length ? series[series.length - 1].weightKg : null;
    return { current, target: goal.target, met: current !== null && current <= goal.target };
  }
  const summary = summarizeWellbeing(entries, goal.memberId, endKey, 7);
  const current = goal.kind === "activityMinutesWeek" ? summary.totalActivityMinutes : summary.checkinDays;
  return { current, target: goal.target, met: current >= goal.target };
}

function fmtNum(value: number | null | undefined): string {
  return value === null || value === undefined ? "N/D" : String(value);
}

/** Plain-text export of registered data only. Missing measurements are
 *  printed as N/D; the report never estimates, interpolates or averages
 *  over absent days. */
export function buildWellbeingReport(input: {
  language: Language;
  memberId: string;
  memberName: string;
  entries: WellbeingEntry[];
  goals: WellbeingGoal[];
  endKey: string;
  days: number;
}): string {
  const es = input.language === "es";
  const range = dateRangeKeys(input.endKey, input.days);
  const memberId = input.memberId;
  const own = [...input.entries].filter((e) => e.memberId === memberId);
  const summary = summarizeWellbeing(own, memberId, input.endKey, input.days);
  const lines: string[] = [
    es ? `Informe de bienestar — ${input.memberName}` : `Wellbeing report — ${input.memberName}`,
    `${es ? "Periodo" : "Period"}: ${range[0]} → ${range[range.length - 1]} (${input.days} ${es ? "días" : "days"})`,
    es ? "Solo datos registrados por la persona. N/D = sin registro." : "Registered data only. N/D = not recorded.",
    "",
    `${es ? "Días con check-in" : "Check-in days"}: ${summary.checkinDays}/${summary.days}`,
    `${es ? "Energía promedio (1–10)" : "Average energy (1–10)"}: ${fmtNum(summary.avgEnergy)}`,
    `${es ? "Actividad total (min)" : "Total activity (min)"}: ${fmtNum(summary.totalActivityMinutes)}`,
    `${es ? "Días con actividad" : "Activity days"}: ${summary.activityDays}`,
    `${es ? "Peso más reciente (kg)" : "Latest weight (kg)"}: ${fmtNum(summary.latestWeightKg)}`,
    `${es ? "Cambio de peso en el periodo (kg)" : "Weight change in period (kg)"}: ${fmtNum(summary.weightChangeKg)}`,
    `${es ? "Cintura más reciente (cm)" : "Latest waist (cm)"}: ${fmtNum(summary.latestWaistCm)}`,
    `${es ? "Hábitos registrados" : "Registered habits"}: ${HABIT_IDS.map((h) => `${h} ${summary.habitCounts[h]}`).join(" · ")}`,
  ];
  const myGoals = input.goals.filter((g) => g.memberId === memberId);
  if (myGoals.length) {
    lines.push("", es ? "Objetivos" : "Goals");
    for (const g of myGoals) {
      const p = goalProgress(g, own, input.endKey);
      lines.push(`- ${g.label}: ${fmtNum(p.current)}/${g.target}${g.completedAt ? ` (${es ? "completado" : "completed"} ${g.completedAt})` : ""}`);
    }
  }
  lines.push("", es ? "Registros del periodo:" : "Period records:");
  const inRange = own.filter((e) => range.includes(e.date)).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!inRange.length) lines.push("N/D");
  for (const e of inRange) {
    const parts = [e.date, e.kind];
    if (e.energy !== undefined) parts.push(`energy ${e.energy}`);
    if (e.water !== undefined) parts.push(`water ${e.water}`);
    if (e.rest) parts.push(`rest ${e.rest}`);
    if (e.habits?.length) parts.push(`habits ${e.habits.join(",")}`);
    if (e.weightKg !== undefined) parts.push(`${e.weightKg} kg`);
    if (e.waistCm !== undefined) parts.push(`${e.waistCm} cm`);
    if (e.activityMinutes !== undefined) parts.push(`${e.activityMinutes} min`);
    if (e.activityType) parts.push(e.activityType);
    if (e.note) parts.push(`"${e.note}"`);
    lines.push(`- ${parts.join(" · ")}`);
  }
  return lines.join("\n");
}
