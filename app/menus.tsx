import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import { useSalud } from "@/components/salud/provider";
import { BrandHeader, Button, C, Card, Chip, Notice, Page, PageTitle, SectionTitle } from "@/components/salud/ui";
import { describeAllergyConflicts } from "@/lib/salud/allergy-utils";
import { contextualMembers, hasAiConsent, isMeatName, mealHasMeat, memberIsVegetarian, vegetarianMembers } from "@/lib/salud/family-utils";
import { trpc } from "@/lib/trpc";
import { FOOD_NUTRITION, FOODS, MEALS, SAMPLE_ESTIMATES } from "@/lib/salud/data";
import { getPrimaryProfile } from "@/lib/salud/nutrition";
import { filterFoodsByCountry } from "@/lib/salud/catalog-utils";
import { buildMemberDayPlan, buildWeekPlan, findSubstitutions, findVerifiedSubstitutions, shoppingFromPlans, type MemberDayPlan, type MealPlanRejection } from "@/lib/salud/menu-plan-utils";
import { todayKey } from "@/lib/salud/model";
import { displayFoodName } from "@/lib/salud/i18n";
import type { CopyKey } from "@/lib/salud/i18n";

export default function MenusScreen() {
  const router = useRouter();
  const { state, t, setScale, addToList } = useSalud();
  const [notice, setNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState<"green" | "red">("green");
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const vegMembers = vegetarianMembers(state.profile);
  const menuConsent = hasAiConsent(state.profile, "menuSuggestions");
  const suggestMenus = trpc.ai.suggestMenus.useMutation();
  const [aiSuggestions, setAiSuggestions] = useState<{ mealId: string; reason: string }[]>([]);
  const [aiExcluded, setAiExcluded] = useState<string[]>([]);
  const [aiBusy, setAiBusy] = useState(false);
  const requestAiSuggestions = async () => {
    if (!menuConsent || aiBusy) return;
    setAiBusy(true);
    try {
      const result = await suggestMenus.mutateAsync({
        language: state.language,
        consentGranted: true,
        members: contextualMembers(state.profile).map((m) => ({ name: m.name, allergies: m.allergies, isVegetarian: memberIsVegetarian(m), restrictions: m.restrictions ?? [] })),
        catalog: MEALS.map((m) => ({ id: m.id, title: m.title, titleEn: m.titleEn, ingredients: m.ingredients.map((i) => ({ name: i.name })) })),
      });
      setAiSuggestions(result.available ? result.suggestions : []);
      setAiExcluded(result.available ? result.excludedNames : []);
      if (!result.available) {
        setNoticeTone("green");
        setNotice(state.language === "es" ? "La IA no está disponible en el servidor; los menús locales siguen funcionando." : "AI is not available on the server; local menus keep working.");
      }
    } catch {
      setAiSuggestions([]);
    } finally {
      setAiBusy(false);
    }
  };
  // With a vegetarian in the (active) family, meat-free meals come first.
  const orderedMeals = vegMembers.length > 0
    ? [...MEALS].sort((a, b) => Number(mealHasMeat(a.ingredients.map((i) => i.name))) - Number(mealHasMeat(b.ingredients.map((i) => i.name))))
    : MEALS;

  // Fase 18: personalized day plan per member. Allergy guard always applies;
  // preferences apply only with family context on. Nutrition stays N/D unless
  // a matched catalog food has a profile usable at serving basis.
  const es = state.language === "es";
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const planMembers = contextualMembers(state.profile);
  const activeMember = planMembers.find((m) => m.id === selectedMemberId) ?? planMembers[0];
  const planInput = {
    meals: MEALS,
    foods: filterFoodsByCountry(FOODS, state.profile.country),
    getProfileForFood: (name: string) => {
      const food = FOODS.find((f) => f.id === name || f.title.toLowerCase() === name.toLowerCase() || f.titleEn.toLowerCase() === name.toLowerCase());
      return food ? getPrimaryProfile(FOOD_NUTRITION[food.id] ?? null) : null;
    },
    applyPreferences: state.profile.useFamilyContext,
    country: state.profile.country,
  };
  const weekPlan = activeMember ? buildWeekPlan(activeMember, planInput) : null;
  const addWeekToList = () => {
    const plans = planMembers.flatMap((m) => buildWeekPlan(m, planInput).dayPlans);
    const { toBuy, coveredByPantry } = shoppingFromPlans(plans, state.pantry ?? [], todayKey());
    const result = addToList(toBuy.map((item) => ({ name: item.name, category: item.category, quantity: item.quantity, source: "menu" as const })));
    setNoticeTone(result.blocked.length > 0 ? "red" : "green");
    setNotice(
      result.blocked.length > 0
        ? (es ? "No se agregaron por alergia: " : "Not added due to allergy: ") + result.blocked.map((entry) => `${displayFoodName(state.language, entry.item.name)} (${describeAllergyConflicts(entry.conflicts)})`).join(" · ")
        : `${es ? "Compras semanales del hogar agregadas" : "Household weekly shopping added"} (${result.added})` +
          (coveredByPantry.length ? ` · ${es ? "ya en despensa" : "already in pantry"}: ${coveredByPantry.join(", ")}` : ""),
    );
  };
  const householdPlans: MemberDayPlan[] = planMembers.map((m) => buildMemberDayPlan(m, planInput));
  const selectedPlan = householdPlans.find((p) => p.memberId === activeMember?.id) ?? householdPlans[0];
  const addHouseholdToList = () => {
    const { toBuy, coveredByPantry } = shoppingFromPlans(householdPlans, state.pantry ?? [], todayKey());
    const result = addToList(toBuy.map((item) => ({ name: item.name, category: item.category, quantity: item.quantity, source: "menu" as const })));
    const subs = toBuy.slice(0, 2).flatMap((item) => findSubstitutions(item.name, planInput.foods.filter((f) => !toBuy.some((t) => t.name === f.title))).map((f) => `${item.name} → ${es ? f.title : f.titleEn}`));
    setNoticeTone(result.blocked.length > 0 ? "red" : "green");
    setNotice(
      result.blocked.length > 0
        ? (es ? "No se agregaron por alergia: " : "Not added due to allergy: ") + result.blocked.map((entry) => `${displayFoodName(state.language, entry.item.name)} (${describeAllergyConflicts(entry.conflicts)})`).join(" · ")
        : `${es ? "Compras del hogar agregadas" : "Household shopping added"} (${result.added})` +
          (coveredByPantry.length ? ` · ${es ? "ya en despensa" : "already in pantry"}: ${coveredByPantry.join(", ")}` : "") +
          (subs.length ? ` · ${es ? "sustituciones del catálogo" : "catalog substitutions"}: ${subs.join("; ")}` : ""),
    );
  };
  return (
    <Page>
      <BrandHeader onBack={() => router.back()} />
      <PageTitle title={t("menusTitle")} subtitle={t("menusSubtitle")} eyebrow={t("demoBadge")} />
      <Card style={styles.scaleCard}>
        <View style={styles.scaleIntro}><Ionicons name="people-outline" size={17} color={C.green} /><Text style={styles.scaleTitle}>{t("portions")}</Text></View>
        <View style={styles.scaleRow}>{([1, 2, 4] as const).map((value) => <Chip key={value} title={`${value}×${value > 1 ? ` ${t("people")}` : ""}`} active={state.scale === value} onPress={() => setScale(value)} />)}</View>
      </Card>
      <SectionTitle title={es ? "Plan del día por integrante" : "Daily plan per member"} />
      <Card style={styles.scaleCard}>
        {planMembers.length > 1 ? <View style={styles.scaleRow}>{planMembers.map((m) => <Chip key={m.id} title={m.name} active={selectedPlan?.memberId === m.id} onPress={() => setSelectedMemberId(m.id)} />)}</View> : null}
        <Text style={styles.mealDescription}>
          {selectedPlan?.energyEstimateKcal != null
            ? es ? `Energía estimada (no verificada): ${selectedPlan.energyEstimateKcal} kcal/día · porciones ×${selectedPlan.meals[0]?.portionScale ?? 1}` : `Estimated energy (not verified): ${selectedPlan.energyEstimateKcal} kcal/day · portions ×${selectedPlan.meals[0]?.portionScale ?? 1}`
            : es ? "Sin perfil corporal: porciones estándar (×1). Completa edad/peso/estatura en Perfil para estimar." : "No body profile: standard portions (×1). Fill age/weight/height in Profile to estimate."}
        </Text>
        {selectedPlan?.meals.map((meal) => (
          <View key={meal.meal.id} style={styles.ingredientsBlock}>
            <Text style={styles.ingredientsTitle}>{t(meal.mealType as CopyKey)} · {es ? meal.meal.title : meal.meal.titleEn}</Text>
            {meal.suitable ? (
              <Text style={styles.ingredientsText}>
                {meal.nutrients
                  ? `${meal.nutrients.energyKcal != null ? `${meal.nutrients.energyKcal} kcal` : "N/D"} · ${es ? "prot." : "protein"} ${meal.nutrients.proteinG ?? "N/D"} g · ${es ? "carb." : "carbs"} ${meal.nutrients.carbohydratesG ?? "N/D"} g · ${es ? "grasa" : "fat"} ${meal.nutrients.fatG ?? "N/D"} g · ${es ? "fibra" : "fiber"} ${meal.nutrients.fiberG ?? "N/D"} g`
                  : es ? `Nutrición N/D: sin perfil verificable para ${meal.unmatchedIngredients.join(", ")}.` : `Nutrition N/D: no verifiable profile for ${meal.unmatchedIngredients.join(", ")}.`}
                {meal.nutrients && meal.unmatchedIngredients.length ? ` · ${es ? "sin perfil" : "no profile"}: ${meal.unmatchedIngredients.join(", ")}` : ""}
              </Text>
            ) : null}
            {meal.suitable && meal.unmatchedIngredients.length ? (
              <Text style={styles.ingredientsText}>
                {meal.unmatchedIngredients.slice(0, 2).flatMap((name) =>
                  findVerifiedSubstitutions(name, FOODS, { member: activeMember, country: state.profile.country, applyPreferences: state.profile.useFamilyContext, getProfileForFood: planInput.getProfileForFood }).slice(0, 2).map((sub) => `${es ? "Sustitución segura" : "Safe substitution"}: ${name} → ${es ? sub.food.title : sub.food.titleEn} (${sub.basis === "verified-nutrients" ? `${es ? "similitud verificable" : "verified similarity"} ${sub.similarity}` : es ? "misma categoría del catálogo" : "same catalog category"})`),
                ).join(" · ") || (es ? "Sin sustituto seguro en el catálogo para este integrante." : "No safe catalog substitute for this member.")}
              </Text>
            ) : null}
            {!meal.suitable ? (
              <Text style={styles.vegNote}>{meal.rejections.map((r: MealPlanRejection) => r.type === "allergy" ? `${es ? "Alergia" : "Allergy"}: ${describeAllergyConflicts(r.conflicts)}` : r.type === "vegetarian" ? (es ? "Preferencia vegetariana" : "Vegetarian preference") : `${es ? "Restricción" : "Restriction"}: ${r.restriction}`).join(" · ")}</Text>
            ) : null}
          </View>
        ))}
        <Button title={es ? "Generar compras del hogar (descuenta despensa)" : "Generate household shopping (deducts pantry)"} icon="cart-outline" variant="secondary" onPress={addHouseholdToList} />
        <Pressable style={styles.viewList} onPress={() => router.push({ pathname: "/locator", params: { food: es ? "compras del plan" : "plan shopping" } })}><Text style={styles.viewListText}>{es ? "Establecimientos cercanos (Google Places)" : "Nearby stores (Google Places)"}</Text><Ionicons name="arrow-forward" size={16} color={C.green} /></Pressable>
      </Card>
      <SectionTitle title={es ? "Plan semanal (7 días)" : "Weekly plan (7 days)"} />
      <Card style={styles.scaleCard}>
        <Text style={styles.mealDescription}>{es ? "Rota las comidas adecuadas de cada tipo por día. Los ingredientes repetidos se reutilizan en compras; la despensa se descuenta y la nutrición sin fuente verificada queda N/D." : "Rotates suitable meals of each type by day. Repeated ingredients are reused in shopping; pantry is deducted and nutrition without a verifiable source stays N/D."}</Text>
        {weekPlan?.days.map((day) => (
          <View key={day.dayIndex} style={styles.ingredientsBlock}>
            <Text style={styles.ingredientsTitle}>{es ? `Día ${day.dayIndex + 1}` : `Day ${day.dayIndex + 1}`}</Text>
            <Text style={styles.ingredientsText}>{day.selected.map((planned) => es ? planned.meal.title : planned.meal.titleEn).join(" · ") || "—"}</Text>
          </View>
        ))}
        {weekPlan && weekPlan.reusedIngredients.length ? <Text style={styles.ingredientsText}>{es ? `Ingredientes reutilizados 3+ días: ${weekPlan.reusedIngredients.join(", ")}` : `Ingredients reused 3+ days: ${weekPlan.reusedIngredients.join(", ")}`}</Text> : null}
        <Button title={es ? "Generar compras semanales (descuenta despensa)" : "Generate weekly shopping (deducts pantry)"} icon="cart-outline" variant="secondary" onPress={addWeekToList} />
      </Card>
      {menuConsent ? (
        <Card style={styles.scaleCard}>
          <Text style={styles.scaleTitle}>{state.language === "es" ? "Sugerencias con IA (Gemini)" : "AI suggestions (Gemini)"}</Text>
          <Text style={styles.mealDescription}>{state.language === "es" ? "Elige comidas del catálogo real y respeta alergias y vegetarianismo. Sin valores nutricionales inventados." : "Picks meals from the real catalog and respects allergies and vegetarianism. No invented nutrition values."}</Text>
          <Button title={state.language === "es" ? (aiBusy ? "Consultando…" : "Sugerir menús con IA") : (aiBusy ? "Asking…" : "Suggest menus with AI")} icon="sparkles-outline" variant="secondary" onPress={() => void requestAiSuggestions()} />
          {aiExcluded.length > 0 ? <Text style={styles.vegNote}>{state.language === "es" ? `Descartadas por restricciones familiares: ${aiExcluded.join(", ")}` : `Dropped due to family restrictions: ${aiExcluded.join(", ")}`}</Text> : null}
          {aiSuggestions.map((suggestion) => {
            const meal = MEALS.find((m) => m.id === suggestion.mealId);
            if (!meal) return null;
            return (
              <View key={suggestion.mealId} style={styles.ingredientsBlock}>
                <Text style={styles.mealTitle}>{state.language === "es" ? meal.title : meal.titleEn}</Text>
                {suggestion.reason ? <Text style={styles.mealDescription}>{suggestion.reason}</Text> : null}
                <Button title={t("addIngredients")} icon="add-circle-outline" onPress={() => {
                  const usable = vegMembers.length > 0 ? meal.ingredients.filter((i) => !isMeatName(i.name)) : meal.ingredients;
                  const result = addToList(usable.map((item) => ({ ...item, quantity: item.quantity * state.scale, source: "menu", sampleEstimate: SAMPLE_ESTIMATES[item.name] })));
                  setNoticeTone(result.blocked.length > 0 ? "red" : "green");
                  setNotice(result.blocked.length > 0
                    ? (state.language === "es" ? "Algunos ingredientes no se agregaron por alergia." : "Some ingredients were not added due to allergy.")
                    : (state.language === "es" ? "Ingredientes agregados a Compras." : "Ingredients added to Shopping."));
                }} />
              </View>
            );
          })}
        </Card>
      ) : null}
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
