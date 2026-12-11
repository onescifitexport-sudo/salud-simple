import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { RemoteNutritionProfiles } from "@/components/salud/remote-nutrition";
import { useSalud } from "@/components/salud/provider";
import { BrandHeader, Button, C, Card, IconTile, Notice, Page, PageTitle, SectionTitle } from "@/components/salud/ui";
import { describeAllergyConflicts, findAllergyConflicts } from "@/lib/salud/allergy-utils";
import { FOODS } from "@/lib/salud/data";

export default function FoodDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const { state, t, addToList } = useSalud();
  const [blockedMessage, setBlockedMessage] = useState("");
  const food = FOODS.find((item) => item.id === params.id);
  if (!food) {
    return (
      <Page>
        <BrandHeader onBack={() => router.back()} />
        <PageTitle title={state.language === "es" ? "Alimento no encontrado" : "Food not found"} subtitle={state.language === "es" ? "No pudimos identificar el alimento solicitado. Regresa al catálogo y selecciona una ficha válida." : "We could not identify that food. Return to the catalog and select a valid item."} />
        <Notice body={state.language === "es" ? "No se añadió ningún producto a tu lista." : "No product was added to your list."} tone="blue" icon="information-circle-outline" />
        <Button title={state.language === "es" ? "Volver a alimentos" : "Back to foods"} icon="arrow-back" onPress={() => router.replace("/(tabs)/foods" as never)} />
      </Page>
    );
  }
  const category: "dairy" | "proteins" | "staples" = food.id === "greek-yogurt" ? "dairy" : food.id === "lentils" ? "proteins" : "staples";
  const foodConflicts = [...findAllergyConflicts(food.title, state.profile.members), ...findAllergyConflicts(food.titleEn, state.profile.members)]
    .filter((conflict, index, all) => all.findIndex((c) => c.memberId === conflict.memberId && c.allergy === conflict.allergy) === index);
  const status = food.status === "reference" ? t("verified") : food.status === "estimated" ? t("statusEstimated") : t("statusUnavailable");
  return (
    <Page>
      <BrandHeader onBack={() => router.back()} />
      <View style={styles.hero}><View style={styles.foodIcon}><Text style={styles.emoji}>{food.emoji}</Text></View><PageTitle title={state.language === "es" ? food.title : food.titleEn} eyebrow={t("demoBadge")} subtitle={state.language === "es" ? food.category : food.categoryEn} /></View>
      <Card style={styles.infoCard}><View style={styles.statusRow}><Ionicons name="information-circle-outline" size={17} color={C.blue} /><Text style={styles.statusText}>{status}</Text></View><Text style={styles.body}>{state.language === "es" ? food.note : food.noteEn}</Text><Text style={styles.dataLabel}>{state.language === "es" ? "Datos nutricionales detallados" : "Detailed nutrition facts"}</Text><View style={styles.dataUnavailable}><RemoteNutritionProfiles food={food} language={state.language} /></View></Card>
      <View style={styles.block}><SectionTitle title={t("comparisonTitle")} /><Card><Text style={styles.body}>{t("comparisonBody")}</Text><View style={styles.contextRows}><View style={styles.contextRow}><IconTile icon="people-outline" size={34} color={C.blue} background="#13212A" /><Text style={styles.contextText}>{state.profile.familySize} · {t("people")}</Text></View><View style={styles.contextRow}><IconTile icon="wallet-outline" size={34} color={C.green} background="#10251A" /><Text style={styles.contextText}>{state.language === "es" ? "El precio cambia según tienda y región." : "Price varies by store and region."}</Text></View></View></Card></View>
      {foodConflicts.length > 0 ? <Notice body={state.language === "es" ? `Este alimento coincide con una alergia declarada (${describeAllergyConflicts(foodConflicts)}) y no se agregará a tu lista.` : `This food matches a declared allergy (${describeAllergyConflicts(foodConflicts)}) and will not be added to your list.`} tone="red" icon="warning-outline" /> : state.profile.members.some((member) => member.allergies.length > 0) ? <Notice body={t("allergyWarning")} tone="red" icon="warning-outline" /> : <Notice body={state.language === "es" ? "Las alergias confirmadas se gestionan en Perfil y nunca se infieren automáticamente." : "Confirmed allergies are managed in Profile and are never inferred automatically."} tone="blue" icon="shield-checkmark-outline" />}
      {blockedMessage ? <Notice body={blockedMessage} tone="red" icon="warning-outline" /> : null}
      <Button title={state.language === "es" ? "Añadir a mi lista" : "Add to my list"} icon="add" onPress={() => { const result = addToList([{ name: state.language === "es" ? food.title : food.titleEn, category, source: "manual" }]); if (result.blocked.length > 0) { setBlockedMessage(state.language === "es" ? `No se agregó porque coincide con una alergia declarada (${describeAllergyConflicts(result.blocked.flatMap((e) => e.conflicts))}).` : `Not added because it matches a declared allergy (${describeAllergyConflicts(result.blocked.flatMap((e) => e.conflicts))}).`); return; } router.push("/(tabs)/shopping" as never); }} />
      <Button title={t("compare")} icon="git-compare-outline" variant="secondary" onPress={() => router.push({ pathname: "/comparison", params: { id: food.id } })} />
      <Button title={state.language === "es" ? "Dónde comprar" : "Where to buy"} icon="map-outline" variant="secondary" onPress={() => router.push({ pathname: "/locator", params: { food: state.language === "es" ? food.title : food.titleEn } })} />
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 13 }, foodIcon: { width: 70, height: 70, borderRadius: 23, backgroundColor: "rgba(32, 39, 51, 0.62)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.outline2 }, emoji: { fontSize: 38 }, infoCard: { gap: 10 }, statusRow: { flexDirection: "row", alignItems: "center", gap: 7 }, statusText: { color: C.blue, fontWeight: "700", fontSize: 12 }, body: { color: C.muted, fontSize: 13, lineHeight: 20 }, dataLabel: { color: C.text, fontWeight: "700", fontSize: 12, marginTop: 4 }, dataUnavailable: { color: C.muted, fontSize: 11, lineHeight: 17, backgroundColor: "rgba(255,255,255,0.035)", padding: 11, borderRadius: 12, borderWidth: 1, borderColor: C.outline }, block: { gap: 10 }, contextRows: { gap: 10, marginTop: 4 }, contextRow: { flexDirection: "row", alignItems: "center", gap: 9 }, contextText: { color: C.muted, fontSize: 11, flex: 1 },
});
