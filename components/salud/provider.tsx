import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { findAllergyConflicts, partitionByAllergy, type BlockedItem } from "@/lib/salud/allergy-utils";
import { DEFAULT_STATE, STORAGE_KEY, normalizeAiConsents, normalizeCountryCode, normalizeDailyGoal, normalizeFoodName, normalizeNumberFormat, normalizeUnits, todayKey } from "@/lib/salud/model";
import type { CheckIn, GroceryCategory, GroceryItem, HabitId, Language, MealLogEntry, NewGroceryItem, PantryItem, Profile, RestQuality, SaludState, WellbeingEntry, WellbeingGoal } from "@/lib/salud/model";
import { t } from "@/lib/salud/i18n";
import type { CopyKey } from "@/lib/salud/i18n";
import { mergeGroceryItems, toggleGroceryItem } from "@/lib/salud/list-utils";
import { markCheckInSaved, updateCheckInDraft } from "@/lib/salud/checkin-utils";
import { isValidDateKey, normalizeMealLogEntries, normalizePantryItems, removeMealLogEntry, removePantryItem, upsertMealLogEntry, upsertPantryItem, type NewMealLogEntry } from "@/lib/salud/diary-utils";
import { applyPantryCoverage } from "@/lib/salud/pantry-list";
import { entryFromCheckIn, normalizeWellbeingEntries, normalizeWellbeingGoals, removeWellbeingEntry, removeWellbeingGoal, upsertWellbeingEntry, upsertWellbeingGoal } from "@/lib/salud/wellbeing-utils";

interface SaludContextValue {
  state: SaludState;
  hydrated: boolean;
  t: (key: CopyKey) => string;
  setLanguage: (language: Language) => void;
  setScale: (scale: 1 | 2 | 4) => void;
  addToList: (items: NewGroceryItem[]) => { added: number; blocked: BlockedItem<NewGroceryItem>[] };
  addManualItem: (name: string, category?: GroceryCategory) => { added: boolean; blocked: BlockedItem<NewGroceryItem>[] };
  toggleListItem: (id: string) => void;
  undoListChange: () => void;
  updateProfile: (patch: Partial<Profile>) => void;
  /** Replace the whole local state with a validated synced copy (download direction). */
  replaceState: (next: SaludState) => void;
  addAllergy: (memberId: string, value: string) => void;
  removeAllergy: (memberId: string, value: string) => void;
  setEnergy: (value: number) => void;
  setWater: (delta: number) => void;
  setRest: (value: RestQuality) => void;
  toggleHabit: (id: HabitId) => void;
  saveCheckIn: () => void;
  upsertWellbeingEntry: (entry: Omit<WellbeingEntry, "id"> & { id?: string }) => void;
  removeWellbeingEntry: (id: string) => void;
  upsertWellbeingGoal: (goal: Omit<WellbeingGoal, "id"> & { id?: string }) => void;
  removeWellbeingGoal: (id: string) => void;
  addMealLogEntry: (entry: NewMealLogEntry) => void;
  removeMealLogEntry: (id: string) => void;
  upsertPantryItem: (item: Omit<PantryItem, "id"> & { id?: string }) => void;
  /** Move a shopping-list item to the pantry (it was bought). Allergies are
   *  checked first; the item is refused when it conflicts with a member. */
  moveListItemToPantry: (id: string, expiresOn?: string | null) => { moved: boolean; blocked: BlockedItem<GroceryItem>[] };
  /** Apply pantry stock to the list: covered items leave the list and stock
   *  is deducted. Only matching names in count units are covered. */
  applyPantryToList: () => { covered: string[]; blocked: BlockedItem<GroceryItem>[] };
  removePantryItem: (id: string) => void;
  resetLocalData: () => Promise<void>;
}

const SaludContext = createContext<SaludContextValue | null>(null);
let nextId = 0;
const newId = () => `local-${Date.now()}-${nextId++}`;

function parseStored(value: string): SaludState {
  const parsed = JSON.parse(value) as Partial<SaludState>;
  return {
    ...DEFAULT_STATE,
    ...parsed,
    profile: {
      ...DEFAULT_STATE.profile,
      ...parsed.profile,
      aiConsents: normalizeAiConsents(parsed.profile?.aiConsents),
      country: normalizeCountryCode(parsed.profile?.country),
      // Fase 20: residence/market with back-compatible fallback to `country`.
      residenceCountry: normalizeCountryCode(parsed.profile?.residenceCountry) || normalizeCountryCode(parsed.profile?.country),
      marketCountry: normalizeCountryCode(parsed.profile?.marketCountry),
      numberFormat: normalizeNumberFormat(parsed.profile?.numberFormat),
      units: normalizeUnits(parsed.profile?.units),
      syncEnabled: parsed.profile?.syncEnabled === true,
      calorieGoalKcal: normalizeDailyGoal(parsed.profile?.calorieGoalKcal, 20000),
      proteinGoalG: normalizeDailyGoal(parsed.profile?.proteinGoalG, 2000),
    },
    list: Array.isArray(parsed.list) ? parsed.list : DEFAULT_STATE.list,
    wellbeing: normalizeWellbeingEntries(parsed.wellbeing),
    goals: normalizeWellbeingGoals(parsed.goals),
    mealLog: normalizeMealLogEntries(parsed.mealLog),
    pantry: normalizePantryItems(parsed.pantry),
  };
}

export function SaludProvider({ children }: React.PropsWithChildren) {
  const [state, setState] = useState<SaludState>(DEFAULT_STATE);
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (mounted && stored) {
          try {
            setState(parseStored(stored));
          } catch {
            setState(DEFAULT_STATE);
          }
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (mounted) setHydrated(true);
      });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => undefined);
  }, [hydrated, state]);

  const setLanguage = useCallback((language: Language) => {
    setState((current) => ({ ...current, language }));
  }, []);

  const setScale = useCallback((scale: 1 | 2 | 4) => {
    setState((current) => ({ ...current, scale }));
  }, []);

  const addToList = useCallback((items: NewGroceryItem[]) => {
    // Allergy guard: items matching a declared family allergy never enter the list.
    const { allowed, blocked } = partitionByAllergy(items, stateRef.current.profile.members);
    if (allowed.length > 0) {
      setState((current) => {
        const undo = current.list.map((item) => ({ ...item }));
        return { ...current, list: mergeGroceryItems(current.list, allowed, newId), lastListUndo: undo };
      });
    }
    return { added: allowed.length, blocked };
  }, []);

  const addManualItem = useCallback((name: string, category: GroceryCategory = "other") => {
    const clean = name.trim();
    if (!clean) return { added: false, blocked: [] };
    const { added, blocked } = addToList([{ name: clean, category, quantity: 1, source: "manual" }]);
    return { added: added > 0, blocked };
  }, [addToList]);

  const toggleListItem = useCallback((id: string) => {
    setState((current) => ({
      ...current,
      lastListUndo: current.list.map((item) => ({ ...item })),
      list: toggleGroceryItem(current.list, id),
    }));
  }, []);

  const undoListChange = useCallback(() => {
    setState((current) => current.lastListUndo ? { ...current, list: current.lastListUndo, lastListUndo: null } : current);
  }, []);

  const updateProfile = useCallback((patch: Partial<Profile>) => {
    const clean: Partial<Profile> = { ...patch };
    if ("calorieGoalKcal" in patch) clean.calorieGoalKcal = normalizeDailyGoal(patch.calorieGoalKcal, 20000);
    if ("proteinGoalG" in patch) clean.proteinGoalG = normalizeDailyGoal(patch.proteinGoalG, 2000);
    setState((current) => ({ ...current, profile: { ...current.profile, ...clean } }));
  }, []);

  const replaceState = useCallback((next: SaludState) => {
    setState({
      ...DEFAULT_STATE,
      ...next,
      profile: {
        ...DEFAULT_STATE.profile,
        ...next.profile,
        aiConsents: normalizeAiConsents(next.profile?.aiConsents),
        country: normalizeCountryCode(next.profile?.country),
        units: normalizeUnits(next.profile?.units),
        syncEnabled: next.profile?.syncEnabled === true,
        calorieGoalKcal: normalizeDailyGoal(next.profile?.calorieGoalKcal, 20000),
        proteinGoalG: normalizeDailyGoal(next.profile?.proteinGoalG, 2000),
      },
      list: Array.isArray(next.list) ? next.list : DEFAULT_STATE.list,
      wellbeing: normalizeWellbeingEntries(next.wellbeing),
      goals: normalizeWellbeingGoals(next.goals),
      mealLog: normalizeMealLogEntries(next.mealLog),
      pantry: normalizePantryItems(next.pantry),
    });
  }, []);

  const addAllergy = useCallback((memberId: string, value: string) => {
    const clean = value.trim();
    if (!clean) return;
    setState((current) => ({
      ...current,
      profile: {
        ...current.profile,
        members: current.profile.members.map((member) => member.id === memberId && !member.allergies.some((item) => normalizeFoodName(item) === normalizeFoodName(clean))
          ? { ...member, allergies: [...member.allergies, clean] }
          : member),
      },
    }));
  }, []);

  const removeAllergy = useCallback((memberId: string, value: string) => {
    setState((current) => ({
      ...current,
      profile: {
        ...current.profile,
        members: current.profile.members.map((member) => member.id === memberId
          ? { ...member, allergies: member.allergies.filter((item) => item !== value) }
          : member),
      },
    }));
  }, []);

  const updateCheckIn = useCallback((recipe: (checkIn: CheckIn) => CheckIn) => {
    setState((current) => ({ ...current, checkIn: updateCheckInDraft(current.checkIn, recipe) }));
  }, []);

  const setEnergy = useCallback((value: number) => updateCheckIn((checkIn) => ({ ...checkIn, energy: Math.max(1, Math.min(10, value)) })), [updateCheckIn]);
  const setWater = useCallback((delta: number) => updateCheckIn((checkIn) => ({ ...checkIn, water: Math.max(0, Math.min(20, checkIn.water + delta)) })), [updateCheckIn]);
  const setRest = useCallback((rest: RestQuality) => updateCheckIn((checkIn) => ({ ...checkIn, rest })), [updateCheckIn]);
  const toggleHabit = useCallback((id: HabitId) => updateCheckIn((checkIn) => ({
    ...checkIn,
    habits: checkIn.habits.includes(id) ? checkIn.habits.filter((habit) => habit !== id) : [...checkIn.habits, id],
  })), [updateCheckIn]);
  const saveCheckIn = useCallback(() => {
    setState((current) => {
      const saved = markCheckInSaved(current.checkIn);
      const memberId = current.profile.members[0]?.id;
      const entry = memberId ? entryFromCheckIn(saved, memberId, `checkin-${memberId}-${saved.date}`) : null;
      return {
        ...current,
        checkIn: saved,
        wellbeing: entry ? upsertWellbeingEntry(current.wellbeing ?? [], entry) : current.wellbeing,
      };
    });
  }, []);

  const upsertWellbeingEntryAction = useCallback((input: Omit<WellbeingEntry, "id"> & { id?: string }) => {
    setState((current) => ({
      ...current,
      wellbeing: upsertWellbeingEntry(current.wellbeing ?? [], normalizeWellbeingEntries([{ ...input, id: input.id ?? newId() }])[0] ?? { ...input, id: input.id ?? newId() }),
    }));
  }, []);

  const removeWellbeingEntryAction = useCallback((id: string) => {
    setState((current) => ({ ...current, wellbeing: removeWellbeingEntry(current.wellbeing ?? [], id) }));
  }, []);

  const upsertWellbeingGoalAction = useCallback((input: Omit<WellbeingGoal, "id"> & { id?: string }) => {
    setState((current) => ({
      ...current,
      goals: upsertWellbeingGoal(current.goals ?? [], normalizeWellbeingGoals([{ ...input, id: input.id ?? newId() }])[0] ?? { ...input, id: input.id ?? newId() }),
    }));
  }, []);

  const removeWellbeingGoalAction = useCallback((id: string) => {
    setState((current) => ({ ...current, goals: removeWellbeingGoal(current.goals ?? [], id) }));
  }, []);

  const addMealLogEntry = useCallback((input: NewMealLogEntry) => {
    setState((current) => {
      const entry: MealLogEntry = { ...input, id: newId() };
      const normalized = normalizeMealLogEntries([entry])[0];
      return normalized ? { ...current, mealLog: upsertMealLogEntry(current.mealLog ?? [], normalized) } : current;
    });
  }, []);

  const removeMealLogEntryAction = useCallback((id: string) => {
    setState((current) => ({ ...current, mealLog: removeMealLogEntry(current.mealLog ?? [], id) }));
  }, []);

  const upsertPantryItemAction = useCallback((input: Omit<PantryItem, "id"> & { id?: string }) => {
    setState((current) => {
      const item: PantryItem = { ...input, id: input.id ?? newId() };
      const normalized = normalizePantryItems([item])[0];
      return normalized ? { ...current, pantry: upsertPantryItem(current.pantry ?? [], normalized) } : current;
    });
  }, []);

  const removePantryItemAction = useCallback((id: string) => {
    setState((current) => ({ ...current, pantry: removePantryItem(current.pantry ?? [], id) }));
  }, []);

  const moveListItemToPantryAction = useCallback((id: string, expiresOn: string | null = null) => {
    let blocked: BlockedItem<GroceryItem>[] = [];
    setState((current) => {
      const entry = current.list.find((item) => item.id === id);
      if (!entry) return current;
      const conflicts = findAllergyConflicts(entry.name, current.profile.members);
      if (conflicts.length > 0) {
        blocked = [{ item: entry, conflicts }];
        return current;
      }
      const today = todayKey();
      const item: PantryItem = { id: newId(), name: entry.name, quantity: entry.quantity, unit: "", category: entry.category, expiresOn: expiresOn && isValidDateKey(expiresOn) ? expiresOn : null, addedOn: today };
      const normalized = normalizePantryItems([item])[0];
      return {
        ...current,
        lastListUndo: current.list.map((row) => ({ ...row })),
        list: current.list.filter((row) => row.id !== id),
        pantry: normalized ? upsertPantryItem(current.pantry ?? [], normalized) : current.pantry,
      };
    });
    return { moved: blocked.length === 0, blocked };
  }, []);

  const applyPantryToListAction = useCallback(() => {
    let covered: string[] = [];
    setState((current) => {
      const result = applyPantryCoverage(current.list, normalizePantryItems(current.pantry ?? []), todayKey());
      covered = result.covered;
      if (result.covered.length === 0) return current;
      return { ...current, lastListUndo: current.list.map((row) => ({ ...row })), list: result.list, pantry: result.pantry };
    });
    return { covered, blocked: [] as BlockedItem<GroceryItem>[] };
  }, []);

  const resetLocalData = useCallback(async () => {
    await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
    setState(DEFAULT_STATE);
  }, []);

  const value = useMemo<SaludContextValue>(() => ({
    state,
    hydrated,
    t: (key) => t(state.language, key),
    setLanguage,
    setScale,
    addToList,
    addManualItem,
    toggleListItem,
    undoListChange,
    updateProfile,
    replaceState,
    addAllergy,
    removeAllergy,
    setEnergy,
    setWater,
    setRest,
    toggleHabit,
    saveCheckIn,
    upsertWellbeingEntry: upsertWellbeingEntryAction,
    removeWellbeingEntry: removeWellbeingEntryAction,
    upsertWellbeingGoal: upsertWellbeingGoalAction,
    removeWellbeingGoal: removeWellbeingGoalAction,
    addMealLogEntry, removeMealLogEntry: removeMealLogEntryAction,
    upsertPantryItem: upsertPantryItemAction, removePantryItem: removePantryItemAction,
    moveListItemToPantry: moveListItemToPantryAction, applyPantryToList: applyPantryToListAction,
    resetLocalData,
  }), [state, hydrated, setLanguage, setScale, addToList, addManualItem, toggleListItem, undoListChange, updateProfile, replaceState, addAllergy, removeAllergy, setEnergy, setWater, setRest, toggleHabit, saveCheckIn, upsertWellbeingEntryAction, removeWellbeingEntryAction, upsertWellbeingGoalAction, removeWellbeingGoalAction, addMealLogEntry, removeMealLogEntryAction, upsertPantryItemAction, removePantryItemAction, moveListItemToPantryAction, applyPantryToListAction, resetLocalData]);

  return <SaludContext.Provider value={value}>{children}</SaludContext.Provider>;
}

export function useSalud(): SaludContextValue {
  const value = useContext(SaludContext);
  if (!value) throw new Error("useSalud debe usarse dentro de SaludProvider");
  return value;
}
