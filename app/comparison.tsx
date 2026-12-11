import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { BrandHeader, C, Card, Chip, Notice, Page, PageTitle, SectionTitle } from "@/components/salud/ui";
import { NutrientProfileView } from "@/components/salud/nutrition-profile";
import { useSalud } from "@/components/salud/provider";
import { describeAllergyConflicts, findAllergyConflicts } from "@/lib/salud/allergy-utils";
import { FOOD_NUTRITION, FOODS } from "@/lib/salud/data";
import { getFoodNutrition, getPrimaryProfile } from "@/lib/salud/nutrition";

type Slot = 0 | 1 | 2;

export default function ComparisonScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const { state } = useSalud();
  const english = state.language === "en";
  const [selected, setSelected] = useState<[string, string, string]>(() => {
    // Entry from Foods/Detail lands the chosen food in slot A; the remaining
    // slots fill with the next distinct catalog foods.
    const requested = FOODS.find((item) => item.id === params.id);
    const others = FOODS.filter((item) => item.id !== requested?.id).map((item) => item.id);
    return [requested?.id ?? FOODS[0]?.id ?? "", others[0] ?? "", others[1] ?? ""];
  });
  const foods = useMemo(
    () => selected.map((id) => FOODS.find((item) => item.id === id) ?? null),
    [selected],
  );
  const allergyConflicts = foods.map((food) => food
    ? [...findAllergyConflicts(food.title, state.profile.members), ...findAllergyConflicts(food.titleEn, state.profile.members)]
      .filter((conflict, i, all) => all.findIndex((c) => c.memberId === conflict.memberId && c.allergy === conflict.allergy) === i)
    : []);

  const choose = (side: Slot, id: string) => {
    setSelected((current) => {
      const next: [string, string, string] = [...current];
      const previous = next[side];
      const otherSlot = next.findIndex((value, index) => index !== side && value === id);
      next[side] = id;
      if (otherSlot !== -1) next[otherSlot as Slot] = previous;
      return next;
    });
  };

  const labels = english ? ["A", "B", "C"] : ["A", "B", "C"];
  const selector = (side: Slot) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.selector}>
      {FOODS.map((food) => (
        <Chip
          key={food.id}
          title={english ? food.titleEn : food.title}
          active={selected[side] === food.id}
          onPress={() => choose(side, food.id)}
          style={styles.choice}
        />
      ))}
    </ScrollView>
  );

  return (
    <Page>
      <BrandHeader onBack={() => router.back()} />
      <PageTitle
        title={english ? "Compare foods" : "Comparar alimentos"}
        subtitle={english ? "Compare up to three food references side by side." : "Compara hasta tres referencias de alimentos lado a lado."}
        eyebrow={english ? "FOOD INTELLIGENCE" : "INTELIGENCIA ALIMENTARIA"}
      />
      <SectionTitle title={english ? "1 · Choose foods" : "1 · Selecciona los alimentos"} />
      {([0, 1, 2] as Slot[]).map((side) => (
        <Card key={side} style={styles.selectorCard}>
          <View style={styles.slotHeader}>
            <Text style={styles.slotLabel}>{english ? "FOOD" : "ALIMENTO"} {labels[side]}</Text>
            <Text style={styles.slotHint}>{english ? "Select one reference" : "Selecciona una ficha"}</Text>
          </View>
          {selector(side)}
        </Card>
      ))}

      <SectionTitle title={english ? "2 · Side-by-side overview" : "2 · Vista comparativa"} />
      <View style={styles.comparisonGrid}>
        {foods.map((food, index) => food ? (
          <Card key={food.id} style={styles.foodCard}>
            <View style={styles.foodHead}>
              <View style={styles.foodIcon}><Text style={styles.emoji}>{food.emoji}</Text></View>
              <Text style={styles.letter}>{labels[index]}</Text>
            </View>
            <Text style={styles.foodName}>{english ? food.titleEn : food.title}</Text>
            <Text style={styles.foodCategory}>{english ? food.categoryEn : food.category}</Text>
            <Text style={styles.note}>{english ? food.noteEn : food.note}</Text>
            {allergyConflicts[index].length > 0 ? <Text style={styles.allergyAlert}>{english ? "Possible allergy" : "Posible alergia"}: {describeAllergyConflicts(allergyConflicts[index])}</Text> : null}
            <View style={styles.statusRow}>
              <Ionicons name={food.status === "reference" ? "checkmark-circle-outline" : food.status === "estimated" ? "alert-circle-outline" : "help-circle-outline"} size={15} color={food.status === "reference" ? C.green : C.yellow} />
              <Text style={styles.statusText}>
                {food.status === "reference"
                  ? (english ? "Reference data" : "Dato de referencia")
                  : food.status === "estimated"
                    ? (english ? "Estimated data" : "Dato estimado")
                    : (english ? "Data unavailable" : "Dato no disponible")}
              </Text>
            </View>
            <NutrientProfileView profile={getPrimaryProfile(getFoodNutrition(FOOD_NUTRITION, food.id))} language={state.language} />
          </Card>
        ) : null)}
      </View>

      <SectionTitle title={english ? "3 · What can be compared now?" : "3 · ¿Qué podemos comparar hoy?"} />
      <Notice
        tone="yellow"
        icon="analytics-outline"
        body={english
          ? "This repository currently stores food names, categories, notes, and data-status labels only. It does not contain verified per-food nutrient values, serving sizes, or current prices for this comparison. Numeric rankings and protein-per-cost calculations are therefore intentionally disabled."
          : "El catálogo actual guarda nombres, categorías, notas y etiquetas de estado de datos. Todavía no contiene valores nutricionales verificados por alimento, tamaños de porción ni precios vigentes para esta comparación. Por eso no se muestran rankings numéricos ni cálculos de proteína por costo."}
      />
      <SectionTitle title={english ? "4 · Household safety" : "4 · Seguridad familiar"} />
      <Notice
        tone="red"
        icon="shield-checkmark-outline"
        body={english
          ? "Before choosing, check household allergies and the physical package label. Foods matching a declared allergy are flagged on their card, and adding them to your list is blocked."
          : "Antes de elegir, revisa las alergias del hogar y la etiqueta física del empaque. Los alimentos que coinciden con una alergia declarada se marcan en su tarjeta y no pueden agregarse a tu lista."}
      />
      <Card>
        <Text style={styles.conclusionTitle}>{english ? "A comparison doesn't choose for you" : "Una comparación no decide por ti"}</Text>
        <Text style={styles.note}>{english
          ? "The best fit depends on serving size, preparation, preferences, tolerances, package label, and actual store price. No medical or shopping recommendation is generated here."
          : "La opción adecuada depende de la porción, preparación, preferencias, tolerancias, etiqueta del empaque y precio real en tienda. Esta pantalla no genera recomendaciones médicas ni de compra."}</Text>
      </Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  selectorCard: { padding: 13, gap: 9, backgroundColor: "rgba(20, 23, 31, 0.78)", borderColor: "rgba(190, 205, 230, 0.18)" },
  slotHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  slotLabel: { color: C.green, fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  slotHint: { color: C.muted, fontSize: 10 },
  selector: { gap: 7, paddingRight: 8 },
  choice: { minHeight: 34, paddingHorizontal: 10 },
  comparisonGrid: { gap: 10 },
  foodCard: { gap: 9, backgroundColor: "rgba(18, 21, 29, 0.80)", borderColor: "rgba(190, 205, 230, 0.20)" },
  foodHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  foodIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: C.surface2, alignItems: "center", justifyContent: "center" },
  emoji: { fontSize: 22 },
  letter: { color: C.green, fontSize: 12, fontWeight: "800" },
  foodName: { color: C.text, fontSize: 14, fontWeight: "700" },
  foodCategory: { color: C.muted, fontSize: 10 },
  note: { color: C.muted, fontSize: 12, lineHeight: 18 },
  allergyAlert: { color: C.red, fontSize: 11, fontWeight: "700" },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 3 },
  statusText: { color: C.muted, fontSize: 10, fontWeight: "600" },
  conclusionTitle: { color: C.text, fontSize: 14, fontWeight: "700" },
});
