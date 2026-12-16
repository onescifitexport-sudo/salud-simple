import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useSalud } from "@/components/salud/provider";
import { BrandHeader, Button, C, Card, Chip, IconTile, Notice, Page, PageTitle, SectionTitle } from "@/components/salud/ui";
import { FOODS, FOOD_NUTRITION } from "@/lib/salud/data";
import { filterFoodsByCountry, normalizeCountryCode, profileProvenance, searchNamesForFood } from "@/lib/salud/catalog-utils";
import { getFoodNutrition, getPrimaryProfile } from "@/lib/salud/nutrition";
import { normalizeFoodName } from "@/lib/salud/model";

export default function FoodsScreen() {
  const router = useRouter();
  const { state, t } = useSalud();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [myCountryOnly, setMyCountryOnly] = useState(false);
  const homeCountry = normalizeCountryCode(state.profile.country);
  const scopedFoods = useMemo(() => (myCountryOnly && homeCountry ? filterFoodsByCountry(FOODS, homeCountry) : FOODS), [myCountryOnly, homeCountry]);
  const filtered = useMemo(() => scopedFoods.filter((food) => {
    const haystack = normalizeFoodName(`${searchNamesForFood(food).join(" ")} ${food.category} ${food.categoryEn} ${food.note} ${food.noteEn}`);
    const matchesQuery = haystack.includes(normalizeFoodName(query));
    const matchesFilter = filter === "all" || food.category === filter;
    return matchesQuery && matchesFilter;
  }), [filter, query, scopedFoods]);
  const statusLabel = (status: string) => status === "reference" ? t("verified") : status === "estimated" ? t("statusEstimated") : t("statusUnavailable");
  return (
    <Page>
      <BrandHeader />
      <PageTitle title={t("foodsTitle")} subtitle={t("foodsSubtitle")} eyebrow={t("demoBadge")} />
      {(() => {
        const residence = state.profile.residenceCountry ?? state.profile.country;
        const market = state.profile.marketCountry ?? state.profile.country;
        return (
          <Card style={styles.contextCard}>
            <Text style={styles.foodCategory}>
              {state.language === "es"
                ? `País de residencia: ${residence || "sin definir"} · Mercado de compra: ${market || "sin definir"}${residence && market && normalizeCountryCode(residence) !== normalizeCountryCode(market) ? " (pueden diferir)" : ""} · ${FOODS.length} alimentos del catálogo`
                : `Country of residence: ${residence || "not set"} · Purchase market: ${market || "not set"}${residence && market && normalizeCountryCode(residence) !== normalizeCountryCode(market) ? " (may differ)" : ""} · ${FOODS.length} catalog foods`}
            </Text>
          </Card>
        );
      })()}
      <View style={styles.searchWrap}><Ionicons name="search-outline" size={18} color={C.muted} /><TextInput value={query} onChangeText={setQuery} placeholder={t("searchFood")} placeholderTextColor={C.muted} style={styles.searchInput} accessibilityLabel={t("searchFood")} /><Pressable onPress={() => setQuery("")}><Ionicons name="close-circle" size={17} color={C.muted} /></Pressable></View>
      <View style={styles.filters}><Chip title={state.language === "es" ? "Todos" : "All"} active={filter === "all"} onPress={() => setFilter("all")} />{[...new Set(FOODS.map((food) => food.category))].map((item) => { const food = FOODS.find((entry) => entry.category === item)!; const label = state.language === "es" ? food.category : food.categoryEn; return <Chip key={item} title={label} active={filter === item} onPress={() => setFilter(item)} />; })}</View>
      {homeCountry ? <View style={styles.filters}><Chip title={state.language === "es" ? `Solo mi país (${homeCountry})` : `Only my country (${homeCountry})`} active={myCountryOnly} onPress={() => setMyCountryOnly((v) => !v)} /></View> : null}
      <SectionTitle title={t("exploreFoods")} action={<Text style={styles.count}>{filtered.length}</Text>} />
      {filtered.map((food) => (
        <Card key={food.id} style={styles.foodCard}>
          <View style={styles.foodHead}><View style={styles.foodEmoji}><Text style={styles.emoji}>{food.emoji}</Text></View><View style={styles.foodTitleWrap}><Text style={styles.foodTitle}>{state.language === "es" ? food.title : food.titleEn}</Text><Text style={styles.foodCategory}>{state.language === "es" ? food.category : food.categoryEn}{food.countries?.length ? ` · ${food.countries.join(", ")}` : ` · ${state.language === "es" ? "genérico" : "generic"}`}</Text></View><View style={[styles.statusDot, food.status === "reference" ? styles.greenDot : food.status === "estimated" ? styles.yellowDot : styles.grayDot]} /></View>
          <View style={styles.statusPill}><Ionicons name={food.status === "reference" ? "checkmark-circle-outline" : food.status === "estimated" ? "time-outline" : "help-circle-outline"} size={14} color={food.status === "reference" ? C.green : food.status === "estimated" ? C.yellow : C.muted} /><Text style={[styles.statusText, { color: food.status === "reference" ? C.green : food.status === "estimated" ? C.yellow : C.muted }]}>{statusLabel(food.status)}</Text></View>
          {food.regionalNames && Object.keys(food.regionalNames).length > 0 ? <Text style={styles.foodNote}>{state.language === "es" ? "Nombre regional: " : "Regional name: "}{Object.entries(food.regionalNames).map(([code, name]) => `${name} (${code.toUpperCase()})`).join(" · ")}</Text> : null}
          <Text style={styles.foodNote}>{state.language === "es" ? food.note : food.noteEn}</Text>
          {(() => { const prov = profileProvenance(getPrimaryProfile(getFoodNutrition(FOOD_NUTRITION, food.id))); return <Text style={styles.foodNote}>{prov.verifiable ? `${state.language === "es" ? "Fuente" : "Source"}: ${prov.sourceName}${prov.sourceId ? ` #${prov.sourceId}` : ""}${prov.accessedAt ? ` · ${prov.accessedAt}` : ""}` : state.language === "es" ? "Sin perfil nutricional verificado todavía (nutrientes N/D)." : "No verified nutrient profile yet (nutrients N/D)."}</Text>; })()}
          <View style={styles.actions}><Button title={t("viewDetail")} icon="document-text-outline" variant="secondary" style={styles.actionButton} onPress={() => router.push({ pathname: "/food-detail", params: { id: food.id } })} /><Button title={t("compare")} icon="git-compare-outline" variant="ghost" style={styles.actionButton} onPress={() => router.push({ pathname: "/comparison", params: { id: food.id } })} /><Button title={state.language === "es" ? "Dónde comprar" : "Where to buy"} icon="map-outline" variant="ghost" style={styles.actionButton} onPress={() => router.push({ pathname: "/locator", params: { food: state.language === "es" ? food.title : food.titleEn } })} /></View>
        </Card>
      ))}
      {filtered.length === 0 ? <Card><Text style={styles.foodNote}>{state.language === "es" ? "No encontramos coincidencias." : "No matches found."}</Text></Card> : null}
      <Notice body={t("sourceNote")} tone="blue" icon="information-circle-outline" />
      <Card style={styles.scannerCard}>
        <View style={styles.scannerHead}><IconTile icon="scan-outline" color={C.blue} background="#13212A" /><View style={styles.foodTitleWrap}><Text style={styles.foodTitle}>{t("scanner")}</Text><Text style={styles.foodCategory}>{t("scannerDemo")}</Text></View></View>
        <Button title={state.language === "es" ? "Abrir demostración" : "Open demo"} icon="arrow-forward" variant="secondary" onPress={() => router.push("/scanner")} />
      </Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  searchWrap: { minHeight: 48, borderRadius: 15, backgroundColor: "rgba(24, 28, 37, 0.72)", borderWidth: 1, borderColor: C.outline2, paddingHorizontal: 13, flexDirection: "row", alignItems: "center", gap: 9 },
  searchInput: { flex: 1, color: C.text, fontSize: 13, paddingVertical: 10 }, filters: { flexDirection: "row", flexWrap: "wrap", gap: 7 }, count: { color: C.green, backgroundColor: "#10251A", overflow: "hidden", borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3, fontSize: 10, fontWeight: "700" },
  foodCard: { gap: 10, backgroundColor: "rgba(19, 22, 30, 0.78)", borderColor: "rgba(190, 205, 230, 0.20)" }, foodHead: { flexDirection: "row", alignItems: "center", gap: 12 }, foodEmoji: { width: 45, height: 45, borderRadius: 15, backgroundColor: C.surface2, alignItems: "center", justifyContent: "center" }, emoji: { fontSize: 23 }, foodTitleWrap: { flex: 1, gap: 4 }, foodTitle: { color: C.text, fontSize: 14, fontWeight: "700" }, foodCategory: { color: C.muted, fontSize: 11 }, statusDot: { width: 8, height: 8, borderRadius: 99 }, greenDot: { backgroundColor: C.green }, yellowDot: { backgroundColor: C.yellow }, grayDot: { backgroundColor: C.muted },
  statusPill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: C.surface2, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 5 }, statusText: { fontSize: 10, fontWeight: "700" }, foodNote: { color: C.muted, fontSize: 12, lineHeight: 18 }, actions: { flexDirection: "row", gap: 8 }, actionButton: { flex: 1, minHeight: 42, paddingHorizontal: 8 },
  contextCard: { gap: 4, backgroundColor: "rgba(15, 25, 20, 0.72)", borderColor: "rgba(48, 209, 88, 0.22)" },
  scannerCard: { backgroundColor: "rgba(14, 25, 33, 0.78)", borderColor: "rgba(100, 210, 255, 0.25)", shadowColor: C.blue, shadowOpacity: 0.08, shadowRadius: 18, elevation: 3 }, scannerHead: { flexDirection: "row", alignItems: "center", gap: 12 },
});
