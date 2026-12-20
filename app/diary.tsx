import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useSalud } from "@/components/salud/provider";
import { BrandHeader, Button, C, Card, Chip, Notice, Page, PageTitle, ProgressBar, SectionTitle, StateMessage, Touch } from "@/components/salud/ui";
import { describeAllergyConflicts, findAllergyConflicts } from "@/lib/salud/allergy-utils";
import { FOODS, FOOD_NUTRITION } from "@/lib/salud/data";
import { dailyTotals, entryNutrients, goalProgress, isValidDateKey, MEAL_TYPES } from "@/lib/salud/diary-utils";
import { isMeatName, memberIsVegetarian } from "@/lib/salud/family-utils";
import { normalizeFoodName, todayKey, type MealType } from "@/lib/salud/model";
import { essentialAminoAcidsForGrams, FOOD_AMINO_ACID_PROFILES } from "@/lib/salud/protein-profile";
import { getFoodNutrition, getPrimaryProfile } from "@/lib/salud/nutrition";

const MEAL_LABEL: Record<MealType, { es: string; en: string }> = {
  breakfast: { es: "Desayuno", en: "Breakfast" },
  lunch: { es: "Comida", en: "Lunch" },
  dinner: { es: "Cena", en: "Dinner" },
  snack: { es: "Entre comidas", en: "Snack" },
};

function parseGoals(value: string): number | null {
  const n = Number(value.replace(",", "."));
  return value.trim() !== "" && Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

export default function DiaryScreen() {
  const { state, addMealLogEntry, removeMealLogEntry, updateProfile } = useSalud();
  const es = state.language === "es";
  const members = state.profile.members;
  const [memberId, setMemberId] = useState(members[0]?.id ?? "");
  const [date, setDate] = useState(todayKey());
  const [search, setSearch] = useState("");
  const [selectedFoodId, setSelectedFoodId] = useState<string | null>(null);
  const [manualName, setManualName] = useState("");
  const [amount, setAmount] = useState("");
  const [mealType, setMealType] = useState<MealType>("lunch");
  const [blocked, setBlocked] = useState("");
  const [calGoalInput, setCalGoalInput] = useState(state.profile.calorieGoalKcal?.toString() ?? "");
  const [proteinGoalInput, setProteinGoalInput] = useState(state.profile.proteinGoalG?.toString() ?? "");

  const member = members.find((m) => m.id === memberId) ?? members[0];
  const dateOk = isValidDateKey(date);
  const totals = useMemo(
    () => (member && dateOk ? dailyTotals(state.mealLog ?? [], member.id, date) : null),
    [state.mealLog, member, date, dateOk],
  );
  const dayEntries = useMemo(
    () => (member && dateOk ? (state.mealLog ?? []).filter((e) => e.memberId === member.id && e.date === date) : []),
    [state.mealLog, member, date, dateOk],
  );
  // Only entries with a sourced amino acid profile and a known weight contribute;
  // the rest stay outside the sum and are reported as uncovered, never as zero.
  const aminoDay = useMemo(() => {
    let totalMg = 0;
    let covered = 0;
    let uncovered = 0;
    for (const entry of dayEntries) {
      const profile = entry.foodId ? FOOD_AMINO_ACID_PROFILES[entry.foodId] ?? null : null;
      const mg = profile && entry.amountGrams !== null ? essentialAminoAcidsForGrams(profile, entry.amountGrams) : null;
      if (mg === null) { uncovered += 1; continue; }
      totalMg += mg;
      covered += 1;
    }
    return { totalMg: covered > 0 ? Math.round(totalMg * 10) / 10 : null, covered, uncovered };
  }, [dayEntries]);
  const foodResults = useMemo(() => {
    const query = normalizeFoodName(search);
    if (!query) return [];
    return FOODS.filter((food) =>
      normalizeFoodName(food.title).includes(query) || normalizeFoodName(food.titleEn).includes(query)).slice(0, 5);
  }, [search]);

  const saveGoals = () => {
    updateProfile({ calorieGoalKcal: parseGoals(calGoalInput), proteinGoalG: parseGoals(proteinGoalInput) });
  };

  const addEntry = () => {
    if (!member || !dateOk) { setBlocked(es ? "Revisa la fecha (AAAA-MM-DD)." : "Check the date (YYYY-MM-DD)."); return; }
    const food = FOODS.find((f) => f.id === selectedFoodId) ?? null;
    const name = (food ? (es ? food.title : food.titleEn) : manualName).trim();
    if (!name) { setBlocked(es ? "Busca un alimento o escribe su nombre." : "Search a food or type its name."); return; }
    const conflicts = findAllergyConflicts(name, [member]);
    if (conflicts.length > 0) { setBlocked(describeAllergyConflicts(conflicts)); return; }
    if (memberIsVegetarian(member) && isMeatName(name)) {
      setBlocked(es ? `${member.name} es vegetariano/a: no se agregó carne.` : `${member.name} is vegetarian: meat was not added.`);
      return;
    }
    const amountValue = Number(amount.replace(",", "."));
    addMealLogEntry({
      memberId: member.id, date, mealType,
      foodId: food?.id ?? null, name,
      amountGrams: amount.trim() !== "" && Number.isFinite(amountValue) && amountValue > 0 ? amountValue : null,
      profile: food ? getPrimaryProfile(getFoodNutrition(FOOD_NUTRITION, food.id)) : null,
    });
    setBlocked(""); setSelectedFoodId(null); setManualName(""); setAmount(""); setSearch("");
  };

  const energyProgress = totals ? goalProgress(totals.totals.energyKcal, state.profile.calorieGoalKcal) : null;
  const proteinProgress = totals ? goalProgress(totals.totals.proteinG, state.profile.proteinGoalG) : null;
  const fmt = (value: number | null) => (value === null ? "N/D" : String(value));

  return (
    <Page>
      <BrandHeader />
      <PageTitle
        title={es ? "Diario de comidas" : "Food diary"}
        subtitle={es ? "Registra lo que comes; lo desconocido se muestra N/D, nunca se inventa." : "Log what you eat; unknown data shows as N/D, never invented."}
        eyebrow={es ? "Tu día" : "Your day"}
      />
      <View style={styles.chipWrap}>
        {members.map((m) => (
          <Chip key={m.id} title={m.name} active={member?.id === m.id} onPress={() => setMemberId(m.id)} />
        ))}
      </View>
      <Text style={styles.label}>{es ? "Fecha (AAAA-MM-DD)" : "Date (YYYY-MM-DD)"}</Text>
      <TextInput style={styles.input} value={date} onChangeText={setDate} placeholder="2026-06-01" placeholderTextColor={C.muted} autoCapitalize="none" />
      {!dateOk ? <Notice title={es ? "Fecha inválida" : "Invalid date"} body={es ? "Usa el formato AAAA-MM-DD para ver el diario." : "Use YYYY-MM-DD format to view the diary."} tone="yellow" icon="calendar-outline" /> : null}

      <Card style={styles.card}>
        <SectionTitle title={es ? "Totales del día" : "Daily totals"} />
        <View style={styles.statGrid}>
          <View style={styles.stat}><Text style={styles.statValue}>{fmt(totals?.totals.energyKcal ?? null)}</Text><Text style={styles.statLabel}>{es ? "Energía (kcal)" : "Energy (kcal)"}</Text></View>
          <View style={styles.stat}><Text style={styles.statValue}>{fmt(totals?.totals.proteinG ?? null)}</Text><Text style={styles.statLabel}>{es ? "Proteína (g)" : "Protein (g)"}</Text></View>
          <View style={styles.stat}><Text style={styles.statValue}>{totals?.count ?? 0}</Text><Text style={styles.statLabel}>{es ? "Registros" : "Entries"}</Text></View>
        </View>
        {energyProgress !== null ? <><Text style={styles.helper}>{es ? "Energía vs objetivo" : "Energy vs goal"}: {fmt(totals?.totals.energyKcal ?? null)} / {state.profile.calorieGoalKcal} kcal</Text><ProgressBar value={energyProgress} /></> : null}
        {proteinProgress !== null ? <><Text style={styles.helper}>{es ? "Proteína vs objetivo" : "Protein vs goal"}: {fmt(totals?.totals.proteinG ?? null)} / {state.profile.proteinGoalG} g</Text><ProgressBar value={proteinProgress} color={C.blue} /></> : null}
        {dayEntries.length > 0 ? (
          <Text style={styles.helper}>
            {es ? "Aminoácidos esenciales (mg, solo alimentos con perfil USDA y gramos conocidos): " : "Essential amino acids (mg, only foods with a USDA profile and known grams): "}
            {aminoDay.totalMg !== null ? `${aminoDay.totalMg} mg` : "N/D"}
            {` · ${es ? "cobertura" : "coverage"} ${aminoDay.covered}/${aminoDay.covered + aminoDay.uncovered}`}
          </Text>
        ) : null}
        {totals && totals.count > 0 && (!totals.complete.energyKcal || !totals.complete.proteinG)
          ? <Text style={styles.helper}>{es ? "Hay alimentos sin datos verificados: esos nutrientes quedan N/D (el total es parcial)." : "Some foods have no verified data: those nutrients stay N/D (the total is partial)."}</Text> : null}
        <View style={styles.twoCol}>
          <View style={styles.flex}><Text style={styles.label}>{es ? "Objetivo kcal/día" : "Goal kcal/day"}</Text>
            <TextInput style={styles.input} value={calGoalInput} onChangeText={setCalGoalInput} keyboardType="decimal-pad" placeholder={es ? "Sin objetivo" : "No goal"} placeholderTextColor={C.muted} /></View>
          <View style={styles.flex}><Text style={styles.label}>{es ? "Objetivo proteína g/día" : "Protein goal g/day"}</Text>
            <TextInput style={styles.input} value={proteinGoalInput} onChangeText={setProteinGoalInput} keyboardType="decimal-pad" placeholder={es ? "Sin objetivo" : "No goal"} placeholderTextColor={C.muted} /></View>
        </View>
        <Button title={es ? "Guardar objetivos" : "Save goals"} icon="flag-outline" variant="secondary" onPress={saveGoals} />
      </Card>

      {dayEntries.length === 0 ? <StateMessage state="empty" title={es ? "Sin registros para este día" : "No entries for this day"} body={es ? "Agrega tu primer alimento arriba para ver los totales y el objetivo diario." : "Add your first food above to see totals and the daily goal."} /> : null}
      {MEAL_TYPES.map((type) => {
        const entries = dayEntries.filter((e) => e.mealType === type);
        if (entries.length === 0) return null;
        return (
          <View key={type}>
            <SectionTitle title={MEAL_LABEL[type][es ? "es" : "en"]} />
            {entries.map((entry) => {
              const nutrients = entryNutrients(entry);
              return (
                <Card key={entry.id} style={styles.entryCard}>
                  <View style={styles.entryRow}>
                    <Text style={styles.entryText}>{entry.name}{entry.amountGrams !== null ? ` · ${entry.amountGrams} g` : ""}</Text>
                    <Pressable onPress={() => removeMealLogEntry(entry.id)} accessibilityLabel={es ? "Eliminar" : "Delete"}>
                      <Ionicons name="trash-outline" size={17} color={C.red} />
                    </Pressable>
                  </View>
                  <Text style={styles.helper}>
                    {es ? "Energía" : "Energy"}: {fmt(nutrients.energyKcal)} kcal · {es ? "Proteína" : "Protein"}: {fmt(nutrients.proteinG)} g
                    {entry.profile?.sourceName ? ` · ${entry.profile.sourceName}${entry.profile.sourceId ? ` #${entry.profile.sourceId}` : ""}` : ""}
                  </Text>
                </Card>
              );
            })}
          </View>
        );
      })}

      <Card style={styles.card}>
        <SectionTitle title={es ? "Agregar al diario" : "Add to diary"} />
        <View style={styles.chipWrap}>
          {MEAL_TYPES.map((type) => (
            <Chip key={type} title={MEAL_LABEL[type][es ? "es" : "en"]} active={mealType === type} onPress={() => setMealType(type)} />
          ))}
        </View>
        <TextInput style={styles.input} value={search} onChangeText={(v) => { setSearch(v); setSelectedFoodId(null); }} placeholder={es ? "Buscar en el catálogo…" : "Search the catalog…"} placeholderTextColor={C.muted} autoCapitalize="none" />
        {foodResults.length > 0 ? (
          <View style={styles.chipWrap}>
            {foodResults.map((food) => (
              <Chip key={food.id} title={`${food.emoji} ${es ? food.title : food.titleEn}`} active={selectedFoodId === food.id} onPress={() => setSelectedFoodId(food.id)} />
            ))}
          </View>
        ) : null}
        <TextInput style={styles.input} value={manualName} onChangeText={setManualName} placeholder={es ? "O escribe el alimento manualmente" : "Or type the food manually"} placeholderTextColor={C.muted} />
        <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder={es ? "Cantidad en gramos (opcional)" : "Amount in grams (optional)"} placeholderTextColor={C.muted} />
        {blocked ? <Notice title={es ? "No se agregó" : "Not added"} body={blocked} tone="red" icon="shield-outline" /> : null}
        <Button title={es ? "Agregar registro" : "Add entry"} icon="add-circle-outline" onPress={addEntry} />
        <Text style={styles.helper}>{es ? "Las alergias y la preferencia vegetariana de la persona seleccionada se aplican siempre. Sin perfil verificado, los nutrientes quedan N/D." : "The selected person's allergies and vegetarian preference always apply. Without a verified profile, nutrients stay N/D."}</Text>
      </Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { gap: 9, backgroundColor: C.glassStrong, borderColor: C.outline },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  label: { color: C.muted, fontSize: 12, fontWeight: "600", marginTop: 3 },
  input: { minHeight: Touch.min, borderWidth: 1, borderColor: C.outline, borderRadius: 13, backgroundColor: C.glass, color: C.text, fontSize: 14, paddingHorizontal: 12 },
  twoCol: { flexDirection: "row", gap: 9 },
  flex: { flex: 1 },
  helper: { color: C.muted, fontSize: 12, lineHeight: 17 },
  statGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: { width: "31%", minWidth: 92, backgroundColor: C.glass, borderWidth: 1, borderColor: C.outline, borderRadius: 14, padding: 10 },
  statValue: { color: C.text, fontSize: 17, fontWeight: "800" },
  statLabel: { color: C.muted, fontSize: 12, fontWeight: "600", marginTop: 2 },
  entryCard: { gap: 4, backgroundColor: C.glass, borderColor: C.outline, marginBottom: 8 },
  entryRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  entryText: { color: C.text, fontSize: 14, fontWeight: "600", lineHeight: 18, flex: 1 },
});
