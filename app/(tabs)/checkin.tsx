import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { router } from "expo-router";
import { useSalud } from "@/components/salud/provider";
import { BrandHeader, Button, C, Card, Chip, Notice, Page, PageTitle, SectionTitle } from "@/components/salud/ui";
import type { HabitId } from "@/lib/salud/model";
import { todayKey } from "@/lib/salud/model";

const habits: { id: HabitId; key: "walk" | "veggies" | "waterHabit" | "sleep"; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: "walk", key: "walk", icon: "walk-outline" },
  { id: "veggies", key: "veggies", icon: "leaf-outline" },
  { id: "water", key: "waterHabit", icon: "water-outline" },
  { id: "sleep", key: "sleep", icon: "moon-outline" },
];

export default function CheckinScreen() {
  const { state, t, setEnergy, setWater, setRest, toggleHabit, saveCheckIn } = useSalud();
  const current = state.checkIn?.date === todayKey() ? state.checkIn : { date: todayKey(), energy: 6, water: 0, rest: "good" as const, habits: [] as HabitId[], savedAt: "" };
  const saved = Boolean(current.savedAt);
  const restSelected = current.rest;
  const onSave = saveCheckIn;

  return (
    <Page>
      <BrandHeader />
      <PageTitle title={t("checkinTitle")} subtitle={t("checkinSubtitle")} eyebrow={state.language === "es" ? "REGISTRO DIARIO · SIN CULPA" : "10-SECOND CHECK-IN · ZERO GUILT"} />
      <Card style={styles.sectionCard}>
        <View style={styles.metricHeader}><Text style={styles.metricTitle}>{t("energy")}</Text><View style={styles.energyValue}><Text style={styles.energyNumber}>{current.energy}</Text><Text style={styles.energyOutOf}>/ 10</Text></View></View>
        <View style={styles.energyScale}>{Array.from({ length: 10 }, (_, i) => i + 1).map((level) => <Pressable key={level} onPress={() => { setEnergy(level) }} style={[styles.energyDot, level <= current.energy && styles.energyDotActive]} accessibilityRole="button" accessibilityLabel={`${t("energy")} ${level}`} accessibilityState={{ selected: current.energy === level }}><Text style={[styles.energyDotText, level <= current.energy && styles.energyDotTextActive]}>{level}</Text></Pressable>)}</View>
        <Text style={styles.helper}>{state.language === "es" ? "1 = poca · 10 = mucha" : "1 = low · 10 = high"}</Text>
      </Card>

      <Card style={styles.sectionCard}>
        <View style={styles.metricHeader}><View style={styles.inlineTitle}><Ionicons name="water-outline" color={C.blue} size={18} /><Text style={styles.metricTitle}>{t("water")}</Text></View><View style={styles.waterValue}><Text style={styles.waterNumber}>{current.water}</Text><Text style={styles.waterUnit}>{t("glasses")}</Text></View></View>
        <View style={styles.waterControls}><Pressable onPress={() => { setWater(-1) }} style={styles.waterButton} accessibilityRole="button" accessibilityLabel={state.language === "es" ? "Restar vaso de agua" : "Decrease water"}><Ionicons name="remove" size={21} color={C.text} /></Pressable><View style={styles.glassDots}>{Array.from({ length: Math.min(Math.max(current.water, 4), 8) }, (_, i) => <View key={i} style={[styles.glassDot, i < current.water && styles.glassDotFilled]} />)}</View><Pressable onPress={() => { setWater(1) }} style={[styles.waterButton, styles.waterAdd]} accessibilityRole="button" accessibilityLabel={state.language === "es" ? "Sumar vaso de agua" : "Add water"}><Ionicons name="add" size={21} color={C.greenText} /></Pressable></View>
      </Card>

      <View style={styles.block}>
        <SectionTitle title={t("rest")} />
        <View style={styles.restRow}><Chip title={t("tired")} icon="moon-outline" active={restSelected === "tired"} onPress={() => { setRest("tired") }} style={styles.restChip} /><Chip title={t("good")} icon="sunny-outline" active={restSelected === "good"} onPress={() => { setRest("good") }} style={styles.restChip} /></View>
      </View>

      <View style={styles.block}>
        <SectionTitle title={t("microHabits")} />
        <View style={styles.habitList}>{habits.map((habit) => {
          const active = current.habits.includes(habit.id);
          return <Pressable key={habit.id} onPress={() => { toggleHabit(habit.id) }} style={[styles.habitRow, active && styles.habitRowActive]} accessibilityRole="checkbox" accessibilityState={{ checked: active }}><View style={[styles.habitIcon, active && styles.habitIconActive]}><Ionicons name={habit.icon} size={17} color={active ? C.green : C.muted} /></View><Text style={[styles.habitText, active && styles.habitTextActive]}>{t(habit.key)}</Text><View style={[styles.checkCircle, active && styles.checkCircleActive]}>{active ? <Ionicons name="checkmark" size={13} color={C.greenText} /> : null}</View></Pressable>;
        })}</View>
      </View>
      <Button title={saved ? t("savedCheckin") : t("saveCheckin")} icon={saved ? "checkmark-circle-outline" : "checkmark"} onPress={onSave} />
      <Button title={state.language === "es" ? "Ver historial y evolución" : "View history and evolution"} icon="analytics-outline" variant="secondary" onPress={() => router.push("/history")} />
      {saved ? <Notice body={t("savedCheckin")} tone="green" icon="checkmark-circle-outline" /> : null}

      <View style={styles.block}><SectionTitle title={t("quickHelp")} /><View style={styles.quickHelpList}><Card style={styles.helpCard}><Ionicons name="heart-outline" color={C.green} size={19} /><Text style={styles.helpTitle}>{t("hardDay")}</Text><Text style={styles.helpBody}>{state.language === "es" ? "Respira un momento y elige una cosa amable para ti." : "Take a breath and choose one kind thing for yourself."}</Text></Card><Card style={styles.helpCard}><Ionicons name="restaurant-outline" color={C.blue} size={19} /><Text style={styles.helpTitle}>{t("restaurant")}</Text><Text style={styles.helpBody}>{state.language === "es" ? "Elige algo que te guste; si lo necesitas, pregunta por ingredientes." : "Choose something you enjoy; ask about ingredients if you need to."}</Text></Card></View></View>
    </Page>
  );
}

const styles = StyleSheet.create({
  sectionCard: { gap: 14, backgroundColor: "rgba(18, 21, 29, 0.76)", borderColor: "rgba(190, 205, 230, 0.20)" }, metricHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, metricTitle: { color: C.text, fontSize: 14, fontWeight: "600" },
  energyValue: { flexDirection: "row", alignItems: "baseline", gap: 4 }, energyNumber: { color: C.green, fontSize: 24, fontWeight: "700" }, energyOutOf: { color: C.muted, fontSize: 12 }, energyScale: { flexDirection: "row", justifyContent: "space-between", gap: 4 },
  energyDot: { width: 26, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.outline }, energyDotActive: { backgroundColor: C.green, borderColor: C.green }, energyDotText: { color: C.muted, fontSize: 11, fontWeight: "600" }, energyDotTextActive: { color: C.greenText }, helper: { color: C.muted, fontSize: 10 },
  inlineTitle: { flexDirection: "row", alignItems: "center", gap: 7 }, waterValue: { flexDirection: "row", alignItems: "baseline", gap: 5 }, waterNumber: { color: C.blue, fontSize: 24, fontWeight: "700" }, waterUnit: { color: C.muted, fontSize: 11 }, waterControls: { flexDirection: "row", alignItems: "center", gap: 14 },
  waterButton: { width: 40, height: 40, borderRadius: 14, backgroundColor: C.surface3, alignItems: "center", justifyContent: "center" }, waterAdd: { backgroundColor: C.green }, glassDots: { flex: 1, flexDirection: "row", justifyContent: "center", gap: 8 }, glassDot: { width: 10, height: 18, borderRadius: 4, borderWidth: 1, borderColor: "#3D6473" }, glassDotFilled: { backgroundColor: C.blue, borderColor: C.blue },
  block: { gap: 10 }, restRow: { flexDirection: "row", gap: 9 }, restChip: { flex: 1, minHeight: 46 }, habitList: { gap: 8 }, habitRow: { minHeight: 60, borderWidth: 1, borderColor: "rgba(190, 205, 230, 0.18)", borderRadius: 16, backgroundColor: "rgba(19, 22, 30, 0.76)", paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 11 }, habitRowActive: { borderColor: "#276A3B", backgroundColor: "#0D1510" },
  habitIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: C.surface2, alignItems: "center", justifyContent: "center" }, habitIconActive: { backgroundColor: "#10251A" }, habitText: { flex: 1, color: C.text, fontSize: 13, fontWeight: "500" }, habitTextActive: { color: C.green }, checkCircle: { width: 20, height: 20, borderRadius: 99, borderWidth: 1, borderColor: C.outline2, alignItems: "center", justifyContent: "center" }, checkCircleActive: { backgroundColor: C.green, borderColor: C.green },
  quickHelpList: { gap: 9 }, helpCard: { gap: 7, padding: 14, backgroundColor: "rgba(18, 21, 29, 0.72)", borderColor: "rgba(190, 205, 230, 0.18)" }, helpTitle: { color: C.text, fontSize: 13, fontWeight: "700" }, helpBody: { color: C.muted, fontSize: 12, lineHeight: 18 },
});
