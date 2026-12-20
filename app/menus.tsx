import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useSalud } from "@/components/salud/provider";
import { BrandHeader, Button, C, Card, Chip, Notice, Page, PageTitle, ProgressBar, SectionTitle } from "@/components/salud/ui";
import { DishCard } from "@/components/salud/dish-card";
import { hasBundledMealImage as hasBundled } from "../shared/menu-catalog";
import { useMenuImages } from "@/hooks/use-menu-images";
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

const MENU_PHOTO_IDS = MEALS.map((meal) => meal.id);

export default function MenusScreen() {
  const router = useRouter();
  const { state, t, setScale, addToList } = useSalud();
  const [notice, setNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState<"green" | "red">("green");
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
  const menuImages = useMenuImages(MENU_PHOTO_IDS);
  const photosAvailable = MENU_PHOTO_IDS.filter((id) => {
    const entry = menuImages.images[id];
    return entry?.bundled || entry?.status === "available";
  }).length;
  const photosTotal = MENU_PHOTO_IDS.length;
  const photoProviderMessage = (() => {
    if (!menuImages.signedIn) return es ? "Inicia sesión para generar y ver las fotografías propias de cada plato. Las fotos ya incluidas del catálogo siguen visibles." : "Sign in to generate and see each dish's own photograph. Photos already included in the catalog remain visible.";
    if (menuImages.statusLoading) return es ? "Consultando la disponibilidad del proveedor de imágenes…" : "Checking image provider availability…";
    const reason = menuImages.provider.reason;
    if (reason === "disabled") return es ? "La generación está desactivada en el servidor (MENU_IMAGE_GENERATION_ENABLED=true). Las fotos del catálogo propio siguen visibles; no se simulan imágenes." : "Generation is disabled on the server (MENU_IMAGE_GENERATION_ENABLED=true). Own catalog photos remain visible; no images are simulated.";
    if (reason === "not_configured") return es ? "Falta configurar el proveedor en el servidor (BUILT_IN_FORGE_API_URL y BUILT_IN_FORGE_API_KEY). No se simulan fotografías." : "The provider is not configured on the server (BUILT_IN_FORGE_API_URL and BUILT_IN_FORGE_API_KEY). No photographs are simulated.";
    if (reason === "provider_unavailable") return es ? "El proveedor de imágenes no responde ahora mismo. La generación se reintentará cuando vuelva a estar disponible." : "The image provider is not responding right now. Generation will be retried when it is available again.";
    if (reason === "model_unavailable") return es ? "El modelo de imágenes configurado no está disponible en el proveedor. No se generan imágenes alternativas." : "The configured image model is not available from the provider. No substitute images are generated.";
    if (reason === "daily_limit") return es ? `Se alcanzó el límite diario de generación (${menuImages.provider.usedToday}/${menuImages.provider.dailyLimit}). Las fotos pendientes se reanudan mañana.` : `Daily generation limit reached (${menuImages.provider.usedToday}/${menuImages.provider.dailyLimit}). Pending photos resume tomorrow.`;
    if (!menuImages.provider.ready) return es ? "El proveedor de imágenes todavía no está listo. Las fotos pendientes no se generan hasta que lo esté." : "The image provider is not ready yet. Pending photos will not generate until it is.";
    return null;
  })();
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
      <SectionTitle title={es ? "Fotografías propias de cada plato" : "Each dish's own photograph"} />
      <Card variant="liquid" style={styles.photoStudio}>
        <View style={styles.photoStudioHead}>
          <View style={styles.photoStudioIcon}><Ionicons name="camera-outline" size={18} color={C.green} /></View>
          <View style={styles.photoStudioCopy}>
            <Text style={styles.photoStudioTitle}>{es ? "Una fotografía específica para cada plato" : "A specific photograph for every dish"}</Text>
            <Text style={styles.photoStudioText}>
              {es
                ? "Se generan en el servidor con el nombre, los ingredientes y la presentación del plato, y se guardan en caché persistente para no repetir costes. La lista de menús nunca espera a la generación."
                : "Generated server-side from the dish name, ingredients and plating, then stored in a persistent cache to avoid repeated cost. The menu list never waits for generation."}
            </Text>
          </View>
        </View>
        <View style={styles.photoCounterRow}>
          <Text style={styles.photoCounter}>{es ? "Con foto propia" : "With own photo"}: <Text style={styles.photoCounterStrong}>{photosAvailable}/{photosTotal}</Text></Text>
          {menuImages.signedIn && !menuImages.statusLoading ? (
            <Text style={styles.photoUsage}>{es ? "Generadas hoy" : "Generated today"}: {menuImages.provider.usedToday}/{menuImages.provider.dailyLimit}</Text>
          ) : null}
        </View>
        <ProgressBar value={photosAvailable / photosTotal} />
        {photoProviderMessage ? <Notice body={photoProviderMessage} tone={menuImages.signedIn && menuImages.provider.ready ? "green" : "yellow"} icon={menuImages.signedIn && menuImages.provider.ready ? "checkmark-circle-outline" : "information-circle-outline"} /> : null}
        {menuImages.signedIn && menuImages.provider.ready ? (
          <View style={styles.photoActions}>
            {menuImages.pendingIds.length > 0 ? <Text style={styles.photoStudioText}>{es ? `${menuImages.pendingIds.length} plato(s) esperando fotografía. La generación arranca automáticamente en segundo plano, sin bloquear las recetas.` : `${menuImages.pendingIds.length} dish(es) waiting for a photograph. Generation starts automatically in the background without blocking recipes.`}</Text> : null}
            {menuImages.failedIds.length > 0 ? (
              <Button title={es ? `Reintentar fotografías fallidas (${menuImages.failedIds.length})` : `Retry failed photographs (${menuImages.failedIds.length})`} icon="refresh-outline" variant="secondary" disabled={menuImages.requesting} onPress={menuImages.retryFailed} />
            ) : null}
            {menuImages.pendingIds.length > 0 ? (
              <Button title={es ? `Generar fotografías pendientes (${menuImages.pendingIds.length})` : `Generate pending photographs (${menuImages.pendingIds.length})`} icon="sparkles-outline" disabled={menuImages.requesting} onPress={menuImages.generatePending} />
            ) : null}
            {menuImages.requestError ? <Notice body={es ? "No se pudo solicitar la generación. Comprueba la conexión y vuelve a intentarlo." : "Could not request generation. Check your connection and try again."} tone="red" icon="warning-outline" /> : null}
          </View>
        ) : null}
      </Card>
      {notice ? <Notice body={notice} tone={noticeTone} icon={noticeTone === "red" ? "warning-outline" : "checkmark-circle-outline"} /> : null}
      {orderedMeals.map((meal) => {
        const photo = menuImages.images[meal.id] ?? {
          status: "pending" as const,
          uri: null,
          bundled: hasBundled(meal.id),
          errorCode: null,
        };
        const containMeat = vegMembers.length > 0 && mealHasMeat(meal.ingredients.map((i) => i.name));
        return (
          <DishCard
            key={meal.id}
            meal={meal}
            language={state.language}
            photo={photo}
            scale={state.scale}
            typeLabel={t(meal.mealType as CopyKey)}
            minutesLabel={t("minutes")}
            ingredientsTitle={t("ingredients")}
            ingredientsText={meal.ingredients.map((item) => `${displayFoodName(state.language, item.name)}${state.scale > 1 ? ` ×${item.quantity * state.scale}` : ""}`).join(" · ")}
            vegNote={containMeat ? (es ? "Contiene carne: sus ingredientes cárnicos no se agregarán a la lista." : "Contains meat: meat ingredients will not be added to the list.") : null}
            addTitle={t("addIngredients")}
            canRetryPhoto={menuImages.provider.ready && !menuImages.requesting}
            onRetryPhoto={() => menuImages.retry(meal.id)}
            onAdd={() => {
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
            }}
          />
        );
      })}
      <Notice body={state.language === "es" ? "Las porciones son orientativas y se escalan como una ayuda visual." : "Portions are illustrative and scale as a visual planning aid."} tone="blue" icon="information-circle-outline" />
      <Pressable style={styles.viewList} onPress={() => router.push("/(tabs)/shopping")}><Text style={styles.viewListText}>{t("shoppingHeader")}</Text><Ionicons name="arrow-forward" size={16} color={C.green} /></Pressable>
    </Page>
  );
}

const styles = StyleSheet.create({
  scaleCard: { padding: 14, gap: 10, backgroundColor: C.glassStrong, borderColor: C.outline },
  scaleIntro: { flexDirection: "row", alignItems: "center", gap: 8 },
  scaleTitle: { color: C.text, fontWeight: "600", fontSize: 14 },
  scaleRow: { flexDirection: "row", gap: 8 },
  photoStudio: { gap: 12 },
  photoStudioHead: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  photoStudioIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: C.greenTintSoft, borderWidth: 1, borderColor: C.greenBorder },
  photoStudioCopy: { flex: 1, gap: 5 },
  photoStudioTitle: { color: C.text, fontSize: 16, lineHeight: 21, fontWeight: "700", letterSpacing: -0.2 },
  photoStudioText: { color: C.textSecondary, fontSize: 13, lineHeight: 19 },
  photoCounterRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  photoCounter: { color: C.textSecondary, fontSize: 13 },
  photoCounterStrong: { color: C.green, fontWeight: "800" },
  photoUsage: { color: C.muted, fontSize: 12 },
  photoActions: { gap: 10 },
  vegNote: { color: C.green, fontSize: 12, fontWeight: "600", lineHeight: 16 },
  mealTitle: { color: C.text, fontSize: 18, lineHeight: 23, fontWeight: "700", letterSpacing: -0.3 },
  mealDescription: { color: C.muted, fontSize: 12, lineHeight: 18 },
  ingredientsBlock: { backgroundColor: C.glassStrong, padding: 11, borderRadius: 13, gap: 5, marginTop: 2 },
  ingredientsTitle: { color: C.text, fontSize: 12, fontWeight: "700" },
  ingredientsText: { color: C.muted, fontSize: 12, lineHeight: 17 },
  viewList: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 4 },
  viewListText: { color: C.green, fontSize: 14, fontWeight: "700" },
});
