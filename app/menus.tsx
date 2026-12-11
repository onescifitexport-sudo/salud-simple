import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import { useSalud } from "@/components/salud/provider";
import { BrandHeader, Button, C, Card, Chip, Notice, Page, PageTitle } from "@/components/salud/ui";
import { describeAllergyConflicts } from "@/lib/salud/allergy-utils";
import { isMeatName, mealHasMeat, vegetarianMembers } from "@/lib/salud/family-utils";
import { MEALS, SAMPLE_ESTIMATES } from "@/lib/salud/data";
import { displayFoodName } from "@/lib/salud/i18n";
import type { CopyKey } from "@/lib/salud/i18n";

export default function MenusScreen() {
  const router = useRouter();
  const { state, t, setScale, addToList } = useSalud();
  const [notice, setNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState<"green" | "red">("green");
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const vegMembers = vegetarianMembers(state.profile);
  // With a vegetarian in the (active) family, meat-free meals come first.
  const orderedMeals = vegMembers.length > 0
    ? [...MEALS].sort((a, b) => Number(mealHasMeat(a.ingredients.map((i) => i.name))) - Number(mealHasMeat(b.ingredients.map((i) => i.name))))
    : MEALS;
  return (
    <Page>
      <BrandHeader onBack={() => router.back()} />
      <PageTitle title={t("menusTitle")} subtitle={t("menusSubtitle")} eyebrow={t("demoBadge")} />
      <Card style={styles.scaleCard}>
        <View style={styles.scaleIntro}><Ionicons name="people-outline" size={17} color={C.green} /><Text style={styles.scaleTitle}>{t("portions")}</Text></View>
        <View style={styles.scaleRow}>{([1, 2, 4] as const).map((value) => <Chip key={value} title={`${value}×${value > 1 ? ` ${t("people")}` : ""}`} active={state.scale === value} onPress={() => setScale(value)} />)}</View>
      </Card>
      {notice ? <Notice body={notice} tone={noticeTone} icon={noticeTone === "red" ? "warning-outline" : "checkmark-circle-outline"} /> : null}
      {orderedMeals.map((meal) => (
        <Card key={meal.id} style={styles.mealCard}>
          <View style={styles.imageWrap}>
            {meal.image && !failedImages[meal.id] ? <Image source={meal.image} style={styles.mealImage} resizeMode="cover" accessibilityLabel={meal.title} onError={() => setFailedImages((current) => ({ ...current, [meal.id]: true }))} /> : <View style={styles.illustration}><Text style={styles.illustrationEmoji}>{meal.imageEmoji}</Text><Text style={styles.illustrationLabel}>{t("sampleOnly")}</Text></View>}
            <View style={styles.timeBadge}><Ionicons name="time-outline" size={13} color={C.text} /><Text style={styles.timeText}>{meal.minutes} {t("minutes")}</Text></View>
          </View>
          <View style={styles.mealContent}>
            <Text style={styles.mealType}>{t(meal.mealType as CopyKey)}</Text>
            <Text style={styles.mealTitle}>{state.language === "es" ? meal.title : meal.titleEn}</Text>
            <Text style={styles.mealDescription}>{state.language === "es" ? meal.description : meal.descriptionEn}</Text>
            <View style={styles.ingredientsBlock}>
              <Text style={styles.ingredientsTitle}>{t("ingredients")} · {meal.ingredients.length * state.scale}</Text>
              <Text style={styles.ingredientsText}>{meal.ingredients.map((item) => `${displayFoodName(state.language, item.name)}${state.scale > 1 ? ` ×${item.quantity * state.scale}` : ""}`).join(" · ")}</Text>
            </View>
            {vegMembers.length > 0 && mealHasMeat(meal.ingredients.map((i) => i.name)) ? <Text style={styles.vegNote}>{state.language === "es" ? "Contiene carne: sus ingredientes cárnicos no se agregarán a la lista." : "Contains meat: meat ingredients will not be added to the list."}</Text> : null}
            <Button title={t("addIngredients")} icon="add-circle-outline" onPress={() => {
              const excludedMeat = vegMembers.length > 0 ? meal.ingredients.filter((i) => isMeatName(i.name)) : [];
              const usable = vegMembers.length > 0 ? meal.ingredients.filter((i) => !isMeatName(i.name)) : meal.ingredients;
              const result = addToList(usable.map((item) => ({ ...item, quantity: item.quantity * state.scale, source: "menu", sampleEstimate: SAMPLE_ESTIMATES[item.name] })));
              if (result.blocked.length > 0) {
                const detail = result.blocked.map((entry) => `${displayFoodName(state.language, entry.item.name)} (${describeAllergyConflicts(entry.conflicts)})`).join(" · ");
                setNoticeTone("red");
                setNotice(state.language === "es"
                  ? `No se agregaron por alergia: ${detail}.${result.added > 0 ? ` Sí se agregaron ${result.added} ingrediente(s).` : ""}`
                  : `Not added due to allergy: ${detail}.${result.added > 0 ? ` ${result.added} ingredient(s) were added.` : ""}`);
              } else {
                setNoticeTone("green");
                const meatNote = excludedMeat.length > 0
                  ? (state.language === "es"
                    ? ` No se agregaron por preferencia vegetariana: ${excludedMeat.map((i) => displayFoodName(state.language, i.name)).join(", ")}.`
                    : ` Not added due to vegetarian preference: ${excludedMeat.map((i) => displayFoodName(state.language, i.name)).join(", ")}.`)
                  : "";
                setNotice(`${t("addedIngredients")}${meatNote}`);
              }
            }} />
          </View>
        </Card>
      ))}
      <Notice body={state.language === "es" ? "Las porciones son orientativas y se escalan como una ayuda visual." : "Portions are illustrative and scale as a visual planning aid."} tone="blue" icon="information-circle-outline" />
      <Pressable style={styles.viewList} onPress={() => router.push("/(tabs)/shopping")}><Text style={styles.viewListText}>{t("shoppingHeader")}</Text><Ionicons name="arrow-forward" size={16} color={C.green} /></Pressable>
    </Page>
  );
}

const styles = StyleSheet.create({
  scaleCard: { padding: 14, gap: 10, backgroundColor: "rgba(18, 21, 29, 0.78)", borderColor: "rgba(190, 205, 230, 0.20)" },
  scaleIntro: { flexDirection: "row", alignItems: "center", gap: 8 },
  scaleTitle: { color: C.text, fontWeight: "600", fontSize: 13 },
  scaleRow: { flexDirection: "row", gap: 8 },
  mealCard: { padding: 0, overflow: "hidden", gap: 0, backgroundColor: "rgba(18, 21, 29, 0.82)", borderColor: "rgba(190, 205, 230, 0.20)" },
  imageWrap: { height: 178, position: "relative", backgroundColor: C.surface2 },
  mealImage: { width: "100%", height: "100%" },
  illustration: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#182019" },
  illustrationEmoji: { fontSize: 48 },
  illustrationLabel: { color: C.muted, fontSize: 10, marginTop: 4 },
  timeBadge: { position: "absolute", bottom: 10, right: 10, backgroundColor: "#000000B5", borderRadius: 99, paddingHorizontal: 10, paddingVertical: 6, flexDirection: "row", alignItems: "center", gap: 5 },
  timeText: { color: C.text, fontSize: 11, fontWeight: "600" },
  mealContent: { padding: 15, gap: 9 },
  mealType: { color: C.green, fontSize: 9, letterSpacing: 1.1, fontWeight: "700" },
  vegNote: { color: C.green, fontSize: 11, fontWeight: "600", lineHeight: 16 },
  mealTitle: { color: C.text, fontSize: 18, lineHeight: 23, fontWeight: "700", letterSpacing: -0.3 },
  mealDescription: { color: C.muted, fontSize: 12, lineHeight: 18 },
  ingredientsBlock: { backgroundColor: "rgba(25, 29, 38, 0.78)", padding: 11, borderRadius: 13, gap: 5, marginTop: 2 },
  ingredientsTitle: { color: C.text, fontSize: 11, fontWeight: "700" },
  ingredientsText: { color: C.muted, fontSize: 11, lineHeight: 17 },
  viewList: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 4 },
  viewListText: { color: C.green, fontSize: 13, fontWeight: "700" },
});
