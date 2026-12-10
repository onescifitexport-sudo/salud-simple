import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { BrandHeader, C, Card, Chip, Notice, Page, PageTitle, SectionTitle } from "@/components/salud/ui";
import { useSalud } from "@/components/salud/provider";
import { FOODS } from "@/lib/salud/data";

export default function ComparisonScreen() {
  const router = useRouter();
  const { state } = useSalud();
  const english = state.language === "en";
  const [selected, setSelected] = useState<[string, string]>([FOODS[0].id, FOODS[1].id]);
  const foods = selected.map((id) => FOODS.find((item) => item.id === id) ?? FOODS[0]);
  const choose = (side: 0 | 1, id: string) => setSelected((current) => {
    if (side === 0) return [id, current[1] === id ? (FOODS.find((food) => food.id !== id)?.id ?? id) : current[1]];
    return [current[0] === id ? (FOODS.find((food) => food.id !== id)?.id ?? id) : current[0], id];
  });
  const selector = (side: 0 | 1) => <View style={styles.selector}>{FOODS.map((food) => <Chip key={`${side}-${food.id}`} title={english ? food.titleEn : food.title} active={selected[side] === food.id} onPress={() => choose(side, food.id)} style={styles.choice} />)}</View>;
  return (
    <Page>
      <BrandHeader onBack={() => router.back()} />
      <PageTitle title={english ? "Compare foods" : "Comparar alimentos"} subtitle={english ? "Useful context, no universal winners." : "Contexto útil, sin ganadores universales."} eyebrow={english ? "LOCAL DEMO" : "DEMO LOCAL"} />
      <View style={styles.selectBlock}><SectionTitle title={english ? "1 · Choose two cards" : "1 · Elige dos fichas"} /><View style={styles.columns}><Card style={styles.column}><Text style={styles.columnLabel}>A</Text>{selector(0)}</Card><Card style={styles.column}><Text style={styles.columnLabel}>B</Text>{selector(1)}</Card></View></View>
      <SectionTitle title={english ? "2 · What to check" : "2 · Qué conviene revisar"} />
      {foods.map((food, index) => <Card key={food.id} style={styles.foodCard}><View style={styles.foodHead}><View style={styles.foodIcon}><Text style={styles.emoji}>{food.emoji}</Text></View><View style={{ flex: 1 }}><Text style={styles.foodName}>{english ? food.titleEn : food.title}</Text><Text style={styles.foodCategory}>{english ? food.categoryEn : food.category}</Text></View><Text style={styles.letter}>{index === 0 ? "A" : "B"}</Text></View><Text style={styles.note}>{english ? food.noteEn : food.note}</Text><View style={styles.reliability}><Ionicons name="help-circle-outline" size={15} color={C.yellow} /><Text style={styles.reliabilityText}>{english ? "Brand-specific and serving data: not available in this demo" : "Datos específicos de marca y porción: no disponibles en esta demo"}</Text></View></Card>)}
      <SectionTitle title={english ? "3 · Household context" : "3 · Contexto familiar"} />
      <Notice body={english ? "Check serving sizes, the actual store price, preferences, and confirmed allergies before choosing. For allergies, always check the physical product label." : "Verifica porciones, precio real en tu tienda, preferencias y alergias confirmadas antes de elegir. Para una alergia, revisa siempre la etiqueta física del fabricante."} tone="red" icon="shield-checkmark-outline" />
      <Card><Text style={styles.conclusionTitle}>{english ? "A comparison doesn't choose for you" : "Una comparación no decide por ti"}</Text><Text style={styles.note}>{english ? "The right fit depends on your needs, tolerances, taste, package, and current budget. This screen does not provide medical advice or live prices." : "El alimento que encaja depende de tus necesidades, tolerancias, gustos, empaque y presupuesto del momento. Esta pantalla no genera recomendaciones médicas ni precios."}</Text></Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  selectBlock: { gap: 10 }, columns: { flexDirection: "row", gap: 9 }, column: { flex: 1, padding: 10, gap: 8, backgroundColor: "rgba(20, 23, 31, 0.78)", borderColor: "rgba(190, 205, 230, 0.18)" }, columnLabel: { color: C.green, fontWeight: "700", fontSize: 11 }, selector: { gap: 6 }, choice: { minHeight: 33, justifyContent: "flex-start", paddingHorizontal: 8 },
  foodCard: { gap: 10, backgroundColor: "rgba(18, 21, 29, 0.78)", borderColor: "rgba(190, 205, 230, 0.20)" }, foodHead: { flexDirection: "row", alignItems: "center", gap: 10 }, foodIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: C.surface2, alignItems: "center", justifyContent: "center" }, emoji: { fontSize: 22 }, foodName: { color: C.text, fontSize: 13, fontWeight: "700" }, foodCategory: { color: C.muted, fontSize: 10, marginTop: 3 }, letter: { color: C.green, fontSize: 12, fontWeight: "700" }, note: { color: C.muted, fontSize: 12, lineHeight: 18 }, reliability: { flexDirection: "row", alignItems: "flex-start", gap: 6, padding: 9, borderRadius: 11, backgroundColor: "#1E1A0B" }, reliabilityText: { flex: 1, color: C.yellow, fontSize: 10, lineHeight: 15 }, conclusionTitle: { color: C.text, fontSize: 14, fontWeight: "700" },
});
