import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Share, StyleSheet, Text, TextInput, View } from "react-native";

import { useSalud } from "@/components/salud/provider";
import { BrandHeader, Button, C, Card, Chip, Notice, Page, PageTitle, ProgressBar, SectionTitle } from "@/components/salud/ui";
import type { WellbeingEntry, WellbeingGoalKind } from "@/lib/salud/model";
import { todayKey } from "@/lib/salud/model";
import {
  buildWellbeingReport,
  dateRangeKeys,
  entriesForMember,
  goalProgress,
  isValidDateKey,
  summarizeWellbeing,
  weightSeries,
} from "@/lib/salud/wellbeing-utils";

const HABITS = [
  { id: "walk", es: "Caminar", en: "Walk" },
  { id: "veggies", es: "Verduras", en: "Veggies" },
  { id: "water", es: "Agua", en: "Water" },
  { id: "sleep", es: "Dormir bien", en: "Sleep well" },
] as const;

function numOrNull(v: number | null): string {
  return v === null ? "N/D" : String(v);
}

function parseDecimal(v: string): number | undefined {
  const n = Number(v.trim().replace(",", "."));
  return Number.isFinite(n) && v.trim() !== "" ? n : undefined;
}

export default function HistoryScreen() {
  const { state, upsertWellbeingEntry, removeWellbeingEntry, upsertWellbeingGoal, removeWellbeingGoal } = useSalud();
  const es = state.language === "es";
  const members = state.profile.members;
  const [memberId, setMemberId] = useState<string>(members[0]?.id ?? "");
  const [days, setDays] = useState<7 | 30>(7);
  const [date, setDate] = useState(todayKey());
  const [weight, setWeight] = useState("");
  const [waist, setWaist] = useState("");
  const [minutes, setMinutes] = useState("");
  const [activityType, setActivityType] = useState("");
  const [note, setNote] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [goalLabel, setGoalLabel] = useState("");
  const [goalKind, setGoalKind] = useState<WellbeingGoalKind>("activityMinutesWeek");
  const [goalTarget, setGoalTarget] = useState("");
  const [confirmGoalId, setConfirmGoalId] = useState<string | null>(null);
  const [report, setReport] = useState<string | null>(null);

  const today = todayKey();
  const selected = members.find((m) => m.id === memberId) ?? members[0];
  const entries = useMemo(() => entriesForMember(state.wellbeing ?? [], selected?.id ?? ""), [state.wellbeing, selected?.id]);
  const summary = useMemo(
    () => summarizeWellbeing(state.wellbeing ?? [], selected?.id ?? "", today, days),
    [state.wellbeing, selected?.id, today, days],
  );
  const rangeKeys = useMemo(() => dateRangeKeys(today, days), [today, days]);
  const weights = useMemo(() => weightSeries(state.wellbeing ?? [], selected?.id ?? ""), [state.wellbeing, selected?.id]);
  const goals = (state.goals ?? []).filter((g) => g.memberId === selected?.id);
  const inRange = [...entries].filter((e) => rangeKeys.includes(e.date)).sort((a, b) => (a.date < b.date ? 1 : -1));

  const perDay = rangeKeys.map((key) => {
    const dayEntries = entries.filter((e) => e.date === key);
    return {
      key,
      minutes: dayEntries.filter((e) => e.kind === "activity").reduce((s, e) => s + (e.activityMinutes ?? 0), 0),
      energy: dayEntries.find((e) => e.kind === "checkin")?.energy ?? null,
    };
  });
  const maxMinutes = Math.max(1, ...perDay.map((d) => d.minutes));
  const weightMin = weights.length ? Math.min(...weights.map((w) => w.weightKg)) : 0;
  const weightMax = weights.length ? Math.max(...weights.map((w) => w.weightKg)) : 1;

  function resetForm() {
    setEditingId(null);
    setError(null);
    setWeight("");
    setWaist("");
    setMinutes("");
    setActivityType("");
    setNote("");
    setDate(todayKey());
  }

  function saveBody() {
    if (!selected) return;
    if (!isValidDateKey(date)) return setError(es ? "La fecha debe tener formato AAAA-MM-DD." : "Date must use YYYY-MM-DD format.");
    const weightKg = parseDecimal(weight);
    const waistCm = parseDecimal(waist);
    if (weightKg === undefined && waistCm === undefined) return setError(es ? "Escribe al menos el peso o la cintura." : "Enter at least weight or waist.");
    upsertWellbeingEntry({
      ...(editingId ? { id: editingId } : {}),
      memberId: selected.id, date, kind: "body", weightKg, waistCm, note: note.trim() || undefined,
    });
    resetForm();
  }

  function saveActivity() {
    if (!selected) return;
    if (!isValidDateKey(date)) return setError(es ? "La fecha debe tener formato AAAA-MM-DD." : "Date must use YYYY-MM-DD format.");
    const activityMinutes = parseDecimal(minutes);
    if (activityMinutes === undefined && !activityType.trim()) return setError(es ? "Escribe los minutos o el tipo de actividad." : "Enter minutes or the activity type.");
    upsertWellbeingEntry({
      ...(editingId ? { id: editingId } : {}),
      memberId: selected.id, date, kind: "activity", activityMinutes, activityType: activityType.trim() || undefined, note: note.trim() || undefined,
    });
    resetForm();
  }

  function startEdit(entry: WellbeingEntry) {
    setEditingId(entry.id);
    setDate(entry.date);
    setWeight(entry.weightKg !== undefined ? String(entry.weightKg) : "");
    setWaist(entry.waistCm !== undefined ? String(entry.waistCm) : "");
    setMinutes(entry.activityMinutes !== undefined ? String(entry.activityMinutes) : "");
    setActivityType(entry.activityType ?? "");
    setNote(entry.note ?? "");
    setError(null);
  }

  function saveGoal() {
    if (!selected) return;
    const target = parseDecimal(goalTarget);
    if (!goalLabel.trim() || target === undefined) {
      return setError(es ? "El objetivo necesita un nombre y una cantidad." : "The goal needs a label and an amount.");
    }
    upsertWellbeingGoal({ memberId: selected.id, label: goalLabel.trim(), kind: goalKind, target, createdAt: todayKey() });
    setGoalLabel("");
    setGoalTarget("");
    setError(null);
  }

  async function exportReport() {
    if (!selected) return;
    const text = buildWellbeingReport({
      language: state.language, memberId: selected.id, memberName: selected.name,
      entries: state.wellbeing ?? [], goals: state.goals ?? [], endKey: todayKey(), days,
    });
    setReport(text);
    try {
      await Share.share({ message: text, title: es ? "Informe de bienestar" : "Wellbeing report" });
    } catch {
      // The text stays visible in the card below if sharing is unavailable.
    }
  }

  function entryLine(e: WellbeingEntry): string {
    const parts: string[] = [e.date];
    if (e.energy !== undefined) parts.push(`${es ? "energía" : "energy"} ${e.energy}/10`);
    if (e.water !== undefined) parts.push(`${e.water} ${es ? "vasos" : "glasses"}`);
    if (e.rest) parts.push(e.rest);
    if (e.habits?.length) parts.push(e.habits.join(", "));
    if (e.weightKg !== undefined) parts.push(`${e.weightKg} kg`);
    if (e.waistCm !== undefined) parts.push(`${e.waistCm} cm`);
    if (e.activityMinutes !== undefined) parts.push(`${e.activityMinutes} min`);
    if (e.activityType) parts.push(e.activityType);
    if (e.note) parts.push(e.note);
    return parts.join(" · ");
  }

  return (
    <Page>
      <BrandHeader />
      <PageTitle
        title={es ? "Historial de bienestar" : "Wellbeing history"}
        subtitle={es ? "Solo lo que registras tú. Sin datos inventados ni estimaciones." : "Only what you record. No invented data or estimates."}
        eyebrow={es ? "EVOLUCIÓN · DÍA A DÍA" : "EVOLUTION · DAY BY DAY"}
      />
      {!selected ? (
        <Notice body={es ? "Añade integrantes en tu perfil para llevar el historial." : "Add members in your profile to track history."} tone="yellow" icon="people-outline" />
      ) : null}

      <View style={styles.chipWrap}>
        {members.map((m) => (
          <Chip key={m.id} title={m.name} active={selected?.id === m.id} onPress={() => { setMemberId(m.id); resetForm(); }} />
        ))}
      </View>
      <View style={styles.chipWrap}>
        <Chip title={es ? "Semana (7 días)" : "Week (7 days)"} active={days === 7} onPress={() => setDays(7)} icon="calendar-outline" />
        <Chip title={es ? "Mes (30 días)" : "Month (30 days)"} active={days === 30} onPress={() => setDays(30)} icon="calendar-outline" />
      </View>

      <Card style={styles.card}>
        <SectionTitle title={es ? "Resumen del periodo" : "Period summary"} />
        <View style={styles.statGrid}>
          <View style={styles.stat}><Text style={styles.statValue}>{summary.checkinDays}/{summary.days}</Text><Text style={styles.statLabel}>{es ? "días con check-in" : "check-in days"}</Text></View>
          <View style={styles.stat}><Text style={styles.statValue}>{numOrNull(summary.avgEnergy)}</Text><Text style={styles.statLabel}>{es ? "energía promedio" : "average energy"}</Text></View>
          <View style={styles.stat}><Text style={styles.statValue}>{summary.totalActivityMinutes}</Text><Text style={styles.statLabel}>{es ? "min de actividad" : "activity min"}</Text></View>
          <View style={styles.stat}><Text style={styles.statValue}>{numOrNull(summary.latestWeightKg)}</Text><Text style={styles.statLabel}>{es ? "peso reciente (kg)" : "latest weight (kg)"}</Text></View>
          <View style={styles.stat}><Text style={styles.statValue}>{numOrNull(summary.weightChangeKg)}</Text><Text style={styles.statLabel}>{es ? "cambio de peso (kg)" : "weight change (kg)"}</Text></View>
          <View style={styles.stat}><Text style={styles.statValue}>{numOrNull(summary.latestWaistCm)}</Text><Text style={styles.statLabel}>{es ? "cintura reciente (cm)" : "latest waist (cm)"}</Text></View>
        </View>
        <Text style={styles.helper}>{es ? "N/D = todavía no lo registraste. Nunca se rellena con estimaciones." : "N/D = not recorded yet. Never filled with estimates."}</Text>
        <View style={styles.habitRow}>
          {HABITS.map((h) => (
            <Text key={h.id} style={styles.habitCount}>{es ? h.es : h.en}: {summary.habitCounts[h.id]}</Text>
          ))}
        </View>
      </Card>

      <Card style={styles.card}>
        <SectionTitle title={es ? "Actividad por día (min)" : "Activity per day (min)"} />
        {perDay.every((d) => d.minutes === 0) ? (
          <Text style={styles.helper}>N/D</Text>
        ) : (
          <View style={styles.chart}>
            {perDay.map((d) => (
              <View key={d.key} style={styles.barCol}>
                <Text style={styles.barValue}>{d.minutes || ""}</Text>
                <View style={[styles.bar, { height: Math.max(3, (d.minutes / maxMinutes) * 70) }]} />
                <Text style={styles.barDay}>{d.key.slice(8)}</Text>
              </View>
            ))}
          </View>
        )}
        <SectionTitle title={es ? "Energía por día (1–10)" : "Energy per day (1–10)"} />
        <View style={styles.chipWrap}>
          {perDay.map((d) => (
            <Text key={d.key} style={styles.energyChip}>{d.key.slice(5)}: {numOrNull(d.energy)}</Text>
          ))}
        </View>
        <SectionTitle title={es ? "Peso registrado (kg)" : "Recorded weight (kg)"} />
        {weights.length === 0 ? (
          <Text style={styles.helper}>N/D</Text>
        ) : (
          <View style={styles.chart}>
            {weights.slice(-days).map((w) => {
              const span = weightMax - weightMin || 1;
              return (
                <View key={w.date} style={styles.barCol}>
                  <Text style={styles.barValue}>{w.weightKg}</Text>
                  <View style={[styles.barBlue, { height: 12 + ((w.weightKg - weightMin) / span) * 58 }]} />
                  <Text style={styles.barDay}>{w.date.slice(5)}</Text>
                </View>
              );
            })}
          </View>
        )}
      </Card>
      <Card style={styles.card}>
        <SectionTitle title={editingId ? (es ? "Corregir registro" : "Correct entry") : (es ? "Registrar medida o actividad" : "Record a measurement or activity")} />
        <Text style={styles.label}>{es ? "Fecha (AAAA-MM-DD)" : "Date (YYYY-MM-DD)"}</Text>
        <TextInput value={date} onChangeText={setDate} style={styles.input} placeholder="2026-12-10" placeholderTextColor={C.muted} autoCapitalize="none" />
        <View style={styles.twoCol}>
          <View style={styles.flex}>
            <Text style={styles.label}>{es ? "Peso (kg)" : "Weight (kg)"}</Text>
            <TextInput value={weight} onChangeText={setWeight} style={styles.input} placeholder="N/D" placeholderTextColor={C.muted} keyboardType="decimal-pad" />
          </View>
          <View style={styles.flex}>
            <Text style={styles.label}>{es ? "Cintura (cm)" : "Waist (cm)"}</Text>
            <TextInput value={waist} onChangeText={setWaist} style={styles.input} placeholder="N/D" placeholderTextColor={C.muted} keyboardType="decimal-pad" />
          </View>
        </View>
        <View style={styles.twoCol}>
          <View style={styles.flex}>
            <Text style={styles.label}>{es ? "Actividad (min)" : "Activity (min)"}</Text>
            <TextInput value={minutes} onChangeText={setMinutes} style={styles.input} placeholder="N/D" placeholderTextColor={C.muted} keyboardType="decimal-pad" />
          </View>
          <View style={styles.flex}>
            <Text style={styles.label}>{es ? "Tipo de actividad" : "Activity type"}</Text>
            <TextInput value={activityType} onChangeText={setActivityType} style={styles.input} placeholder={es ? "caminar, correr…" : "walk, run…"} placeholderTextColor={C.muted} />
          </View>
        </View>
        <Text style={styles.label}>{es ? "Nota (opcional)" : "Note (optional)"}</Text>
        <TextInput value={note} onChangeText={setNote} style={styles.input} placeholder={es ? "Cómo te sentiste…" : "How it felt…"} placeholderTextColor={C.muted} />
        {error ? <Notice body={error} tone="yellow" icon="warning-outline" /> : null}
        <View style={styles.actionRow}>
          <Button title={es ? "Guardar medida" : "Save measurement"} icon="body-outline" onPress={saveBody} style={styles.flex} />
          <Button title={es ? "Guardar actividad" : "Save activity"} icon="fitness-outline" variant="secondary" onPress={saveActivity} style={styles.flex} />
        </View>
        {editingId ? <Button title={es ? "Cancelar corrección" : "Cancel correction"} variant="ghost" icon="close-outline" onPress={resetForm} /> : null}
      </Card>

      <SectionTitle title={es ? "Registros anteriores" : "Past entries"} />
      {inRange.length === 0 ? (
        <Text style={styles.helper}>{es ? "Sin registros en este periodo. Tu check-in diario guardado también aparece aquí." : "No entries in this period. Your saved daily check-in also appears here."}</Text>
      ) : (
        inRange.map((e) => (
          <Card key={e.id} style={styles.entryCard}>
            <Text style={styles.entryText}>{entryLine(e)}</Text>
            {confirmDeleteId === e.id ? (
              <View style={styles.actionRow}>
                <Button title={es ? "Confirmar borrado" : "Confirm delete"} icon="trash-outline" variant="danger" onPress={() => { removeWellbeingEntry(e.id); setConfirmDeleteId(null); if (editingId === e.id) resetForm(); }} style={styles.flex} />
                <Button title={es ? "Cancelar" : "Cancel"} variant="ghost" onPress={() => setConfirmDeleteId(null)} style={styles.flex} />
              </View>
            ) : (
              <View style={styles.actionRow}>
                <Button title={es ? "Corregir" : "Correct"} icon="create-outline" variant="ghost" onPress={() => startEdit(e)} style={styles.flex} />
                <Button title={es ? "Borrar" : "Delete"} icon="trash-outline" variant="ghost" onPress={() => setConfirmDeleteId(e.id)} style={styles.flex} />
              </View>
            )}
          </Card>
        ))
      )}

      <Card style={styles.card}>
        <SectionTitle title={es ? "Objetivos personales" : "Personal goals"} />
        <Text style={styles.label}>{es ? "Nombre" : "Label"}</Text>
        <TextInput value={goalLabel} onChangeText={setGoalLabel} style={styles.input} placeholder={es ? "Ej. 150 min de actividad" : "E.g. 150 activity minutes"} placeholderTextColor={C.muted} />
        <View style={styles.chipWrap}>
          <Chip title={es ? "Peso (kg o menos)" : "Weight (kg or less)"} active={goalKind === "weightKg"} onPress={() => setGoalKind("weightKg")} />
          <Chip title={es ? "Actividad semanal (min)" : "Weekly activity (min)"} active={goalKind === "activityMinutesWeek"} onPress={() => setGoalKind("activityMinutesWeek")} />
          <Chip title={es ? "Check-ins/semana" : "Check-ins/week"} active={goalKind === "checkinsWeek"} onPress={() => setGoalKind("checkinsWeek")} />
        </View>
        <Text style={styles.label}>{es ? "Cantidad objetivo" : "Target amount"}</Text>
        <TextInput value={goalTarget} onChangeText={setGoalTarget} style={styles.input} placeholder="N/D" placeholderTextColor={C.muted} keyboardType="decimal-pad" />
        <Button title={es ? "Añadir objetivo" : "Add goal"} icon="flag-outline" onPress={saveGoal} />
        {goals.length === 0 ? <Text style={styles.helper}>{es ? "Sin objetivos todavía." : "No goals yet."}</Text> : null}
        {goals.map((g) => {
          const p = goalProgress(g, state.wellbeing ?? [], today);
          const ratio = p.current === null ? 0 : g.kind === "weightKg" ? Math.min(1, Math.max(0, 1 - (p.current - g.target) / 30)) : Math.min(1, p.current / Math.max(1, g.target));
          return (
            <View key={g.id} style={styles.goalBlock}>
              <Text style={styles.entryText}>{g.label} · {es ? "meta" : "target"} {g.target} · {p.current === null ? "N/D" : `${es ? "actual" : "now"} ${p.current}`} {p.met ? "✓" : ""}</Text>
              <ProgressBar value={ratio} />
              <View style={styles.actionRow}>
                <Button title={g.completedAt ? (es ? "Reabrir" : "Reopen") : (es ? "Marcar cumplido" : "Mark done")} icon="checkmark-circle-outline" variant="ghost" onPress={() => upsertWellbeingGoal({ ...g, completedAt: g.completedAt ? undefined : today })} style={styles.flex} />
                {confirmGoalId === g.id ? (
                  <Button title={es ? "Confirmar borrado" : "Confirm delete"} icon="trash-outline" variant="danger" onPress={() => { removeWellbeingGoal(g.id); setConfirmGoalId(null); }} style={styles.flex} />
                ) : (
                  <Button title={es ? "Borrar" : "Delete"} icon="trash-outline" variant="ghost" onPress={() => setConfirmGoalId(g.id)} style={styles.flex} />
                )}
              </View>
            </View>
          );
        })}
      </Card>

      <Card style={styles.card}>
        <SectionTitle title={es ? "Panel familiar" : "Family panel"} />
        {state.profile.useFamilyContext ? (
          members.map((m) => {
            const s = summarizeWellbeing(state.wellbeing ?? [], m.id, today, 7);
            return (
              <Text key={m.id} style={styles.familyLine}>
                <Ionicons name="person-outline" size={13} color={C.muted} /> {m.name}: {s.checkinDays}/7 {es ? "check-ins" : "check-ins"} · {s.totalActivityMinutes} min · {es ? "energía" : "energy"} {numOrNull(s.avgEnergy)} · {es ? "peso" : "weight"} {numOrNull(s.latestWeightKg)} kg
              </Text>
            );
          })
        ) : (
          <Text style={styles.helper}>{es ? "El panel familiar está desactivado. Activa «contexto familiar» en el perfil para ver el resumen de cada integrante." : "The family panel is off. Enable “family context” in your profile to see each member's summary."}</Text>
        )}
      </Card>

      <Card style={styles.card}>
        <SectionTitle title={es ? "Informe" : "Report"} />
        <Text style={styles.helper}>{es ? "El informe recoge solo datos registrados (con N/D cuando falta algo). El análisis con IA no se activa: este historial no se envía a Gemini." : "The report includes only recorded data (N/D where something is missing). AI analysis is not activated: this history is never sent to Gemini."}</Text>
        <Button title={es ? "Exportar informe" : "Export report"} icon="share-outline" onPress={() => void exportReport()} />
        {report ? <Text selectable style={styles.reportText}>{report}</Text> : null}
        <Notice body={es ? "Tus datos se quedan en este dispositivo. Solo se sincronizan si activaste la sincronización en el perfil." : "Your data stays on this device. It only syncs if you enabled sync in your profile."} tone="blue" icon="lock-closed-outline" />
      </Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { gap: 9, backgroundColor: "rgba(18, 21, 29, 0.78)", borderColor: "rgba(190, 205, 230, 0.20)" },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  label: { color: C.muted, fontSize: 11, fontWeight: "600", marginTop: 3 },
  input: { minHeight: 46, borderWidth: 1, borderColor: C.outline, borderRadius: 13, backgroundColor: "rgba(25, 29, 38, 0.76)", color: C.text, fontSize: 14, paddingHorizontal: 12 },
  twoCol: { flexDirection: "row", gap: 9 },
  flex: { flex: 1 },
  actionRow: { flexDirection: "row", gap: 9, marginTop: 4 },
  helper: { color: C.muted, fontSize: 12, lineHeight: 17 },
  statGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: { width: "31%", minWidth: 92, backgroundColor: "rgba(25, 29, 38, 0.70)", borderWidth: 1, borderColor: "rgba(190, 205, 230, 0.16)", borderRadius: 14, padding: 10 },
  statValue: { color: C.text, fontSize: 17, fontWeight: "800" },
  statLabel: { color: C.muted, fontSize: 10, fontWeight: "600", marginTop: 2 },
  habitRow: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  habitCount: { color: C.text, fontSize: 12, fontWeight: "700" },
  chart: { flexDirection: "row", alignItems: "flex-end", gap: 3, minHeight: 104, paddingTop: 4 },
  barCol: { flex: 1, alignItems: "center", justifyContent: "flex-end", minWidth: 10 },
  barValue: { color: C.muted, fontSize: 9, fontWeight: "700", minHeight: 12 },
  bar: { width: "72%", borderRadius: 4, backgroundColor: "#30D158" },
  barBlue: { width: "72%", borderRadius: 4, backgroundColor: "#64D2FF" },
  barDay: { color: C.muted, fontSize: 9, marginTop: 3 },
  energyChip: { color: C.text, fontSize: 11, fontWeight: "600", backgroundColor: "rgba(25, 29, 38, 0.70)", borderWidth: 1, borderColor: "rgba(190, 205, 230, 0.16)", borderRadius: 99, paddingHorizontal: 9, paddingVertical: 5 },
  entryCard: { gap: 6, backgroundColor: "rgba(18, 21, 29, 0.70)", borderColor: "rgba(190, 205, 230, 0.16)" },
  entryText: { color: C.text, fontSize: 13, fontWeight: "600", lineHeight: 18 },
  goalBlock: { gap: 7, borderTopWidth: 1, borderTopColor: "rgba(190, 205, 230, 0.12)", paddingTop: 10 },
  familyLine: { color: C.text, fontSize: 13, fontWeight: "600", lineHeight: 19 },
  reportText: { color: C.text, fontSize: 12, lineHeight: 18, backgroundColor: "rgba(25, 29, 38, 0.70)", borderWidth: 1, borderColor: "rgba(190, 205, 230, 0.16)", borderRadius: 13, padding: 12 },
});

