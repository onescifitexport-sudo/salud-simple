import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useSalud } from "@/components/salud/provider";
import { Button, BrandHeader, C, Card, Chip, Notice, Page, PageTitle, ProgressBar, SectionTitle } from "@/components/salud/ui";
import { describeAllergyConflicts, findAllergyConflicts } from "@/lib/salud/allergy-utils";
import { CATEGORY_ORDER, CATEGORY_TRANSLATION, formatHouseholdMoney, todayKey } from "@/lib/salud/model";
import { expiringPantryItems } from "@/lib/salud/diary-utils";
import { contextualMembers, hasAiConsent, isMeatName, memberIsVegetarian, vegetarianMembers } from "@/lib/salud/family-utils";
import { FOODS } from "@/lib/salud/data";
import { trpc } from "@/lib/trpc";
import type { GroceryCategory } from "@/lib/salud/model";
import { displayFoodName } from "@/lib/salud/i18n";

function formatAmount(amount: number, language: "es" | "en", currency: string) {
  return formatHouseholdMoney(amount, currency, language);
}

export default function ShoppingScreen() {
  const { state, t, setScale, addManualItem, addToList, toggleListItem, undoListChange, moveListItemToPantry, applyPantryToList } = useSalud();
  const router = useRouter();
  const [newItem, setNewItem] = useState("");
  const [category, setCategory] = useState<GroceryCategory>("other");
  const [showOptimize, setShowOptimize] = useState(false);
  const [blockedMessage, setBlockedMessage] = useState("");
  const [pantryMessage, setPantryMessage] = useState("");
  const shoppingConsent = hasAiConsent(state.profile, "shoppingOptimization");
  const shoppingAi = trpc.ai.shoppingSuggestions.useMutation();
  const [aiBusy, setAiBusy] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<{ foodId: string; reason: string }[]>([]);
  const requestShoppingAi = async () => {
    if (!shoppingConsent || aiBusy) return;
    setAiBusy(true);
    try {
      const result = await shoppingAi.mutateAsync({
        language: state.language,
        consentGranted: true,
        members: contextualMembers(state.profile).map((m) => ({ name: m.name, allergies: m.allergies, isVegetarian: memberIsVegetarian(m), restrictions: m.restrictions ?? [] })),
        catalog: FOODS.map((f) => ({ id: f.id, nameEs: f.title, nameEn: f.titleEn })),
        currentListNames: state.list.map((i) => i.name),
      });
      setAiSuggestions(result.available ? result.suggestions : []);
      if (!result.available) {
        setBlockedMessage(state.language === "es" ? "La IA no está disponible en el servidor; puedes agregar alimentos manualmente." : "AI is not available on the server; you can add items manually.");
      }
    } catch {
      setAiSuggestions([]);
    } finally {
      setAiBusy(false);
    }
  };
  const estimatedTotal = useMemo(() => state.list.reduce((sum, item) => sum + (item.sampleEstimate ?? 0) * item.quantity, 0), [state.list]);
  const boughtTotal = useMemo(() => state.list.filter((item) => item.checked).reduce((sum, item) => sum + (item.sampleEstimate ?? 0) * item.quantity, 0), [state.list]);
  const uncheckedTotal = Math.max(0, estimatedTotal - boughtTotal);
  const percent = state.profile.budget ? (estimatedTotal / state.profile.budget) * 100 : 0;
  const addItem = () => {
    const result = addManualItem(newItem, category);
    if (result.blocked.length > 0) {
      const detail = result.blocked.map((entry) => describeAllergyConflicts(entry.conflicts)).join(", ");
      setBlockedMessage(state.language === "es"
        ? `No se agregó "${newItem.trim()}" porque coincide con una alergia declarada (${detail}).`
        : `"${newItem.trim()}" was not added because it matches a declared allergy (${detail}).`);
      return;
    }
    setBlockedMessage("");
    setNewItem("");
  };

  return (
    <Page>
      <BrandHeader />
      <PageTitle title={t("shoppingHeader")} subtitle={t("shoppingSubtitle")} eyebrow={t("demoBadge")} />
      <Notice body={t("sampleData")} tone="yellow" icon="pricetag-outline" />
      <Card style={styles.budgetCard}>
        <View style={styles.budgetTop}>
          <View><Text style={styles.metricLabel}>{t("budget")}</Text><Text style={styles.budgetValue}>{formatAmount(state.profile.budget, state.language, state.profile.currency)}</Text></View>
          <View style={styles.rightMetric}><Text style={styles.metricLabel}>{t("estimated")}</Text><Text style={styles.estimateValue}>{formatAmount(estimatedTotal, state.language, state.profile.currency)}</Text></View>
        </View>
        <ProgressBar value={percent} color={percent > 100 ? C.yellow : C.green} />
        <View style={styles.budgetBottom}><Text style={styles.smallStat}>{t("bought")}: {formatAmount(boughtTotal, state.language, state.profile.currency)}</Text><Text style={styles.smallStat}>{t("remaining")}: {formatAmount(uncheckedTotal, state.language, state.profile.currency)}</Text></View>
      </Card>

      <Card style={styles.scaleCard}>
        <View style={styles.rowBetween}><Text style={styles.sectionSmall}>{t("familySize")}</Text><View style={styles.scaleRow}>{([1, 2, 4] as const).map((value) => <Chip key={value} title={`${value}×`} active={state.scale === value} onPress={() => setScale(value)} style={styles.scaleChip} />)}</View></View>
      </Card>

      <View style={styles.addWrap}>
        <TextInput value={newItem} onChangeText={setNewItem} onSubmitEditing={addItem} placeholder={t("addItemPlaceholder")} placeholderTextColor={C.muted} returnKeyType="done" style={styles.input} accessibilityLabel={t("addItemPlaceholder")} />
        <Pressable onPress={addItem} disabled={!newItem.trim()} style={({ pressed }) => [styles.addButton, pressed && { opacity: 0.75 }, !newItem.trim() && { opacity: 0.45 }]} accessibilityRole="button" accessibilityLabel={t("add")}><Ionicons name="add" size={22} color={C.greenText} /></Pressable>
      </View>
      <View style={styles.categoryPicker}>{CATEGORY_ORDER.map((item) => <Chip key={item} title={t(CATEGORY_TRANSLATION[item] as never)} active={category === item} onPress={() => setCategory(item)} style={styles.categoryChip} />)}</View>
      {blockedMessage ? <Notice body={blockedMessage} tone="red" icon="warning-outline" /> : null}

      {(() => {
        const expiring = expiringPantryItems(state.pantry ?? [], todayKey());
        if (expiring.length === 0) return null;
        const es = state.language === "es";
        return (
          <View>
            <SectionTitle title={es ? "Despensa por vencer" : "Pantry expiring soon"} />
            {expiring.map((item) => (
              <Card key={item.id}>
                <Text style={styles.emptyText}>{item.name}{item.expiresOn ? ` · ${item.expiresOn}` : ""}</Text>
                <Chip title={es ? "Agregar a la lista" : "Add to list"} icon="cart-outline" onPress={() => { const r = addToList([{ name: item.name, category: item.category, quantity: 1, source: "manual" }]); if (r.blocked.length > 0) setBlockedMessage(describeAllergyConflicts(r.blocked.flatMap((b) => b.conflicts))); }} />
              </Card>
            ))}
          </View>
        );
      })()}
      {state.list.length > 0 ? (
        <View style={styles.pantryRow}>
          <Button
            title={state.language === "es" ? "Descontar lo que ya tengo" : "Deduct what I already have"}
            icon="cube-outline"
            variant="secondary"
            onPress={() => {
              const result = applyPantryToList();
              setPantryMessage(
                result.covered.length === 0
                  ? state.language === "es" ? "La despensa no cubre ningún artículo con nombre y unidad compatibles. No se descontó nada." : "The pantry covers no item with a compatible name and unit. Nothing was deducted."
                  : state.language === "es" ? `Descontado de la despensa: ${result.covered.join(", ")}.` : `Deducted from pantry: ${result.covered.join(", ")}.`,
              );
            }}
          />
        </View>
      ) : null}
      {pantryMessage ? <Notice body={pantryMessage} tone="blue" icon="cube-outline" /> : null}
      <View style={styles.listHeader}><SectionTitle title={t("listDemo")} /><Text style={styles.itemCount}>{state.list.length}</Text></View>
      {state.list.length === 0 ? <Card><Text style={styles.emptyText}>{t("emptyList")}</Text></Card> : CATEGORY_ORDER.map((group) => {
        const items = state.list.filter((item) => item.category === group);
        if (!items.length) return null;
        return (
          <View key={group} style={styles.group}>
            <Text style={styles.groupTitle}>{t(CATEGORY_TRANSLATION[group] as never)}</Text>
            <Card style={styles.groupCard}>
              {items.map((item, index) => (
                <View key={item.id}>
                  <Pressable style={styles.itemRow} onPress={() => toggleListItem(item.id)} accessibilityRole="checkbox" accessibilityState={{ checked: item.checked }}>
                    <View style={[styles.checkbox, item.checked && styles.checkboxChecked]}>{item.checked ? <Ionicons name="checkmark" size={15} color={C.greenText} /> : null}</View>
                    <View style={styles.itemNameWrap}><Text style={[styles.itemName, item.checked && styles.itemChecked]}>{displayFoodName(state.language, item.name)}</Text><Text style={styles.itemQty}>{item.quantity} · {state.language === "es" ? (item.source === "menu" ? "desde menú" : "artículo local") : (item.source === "menu" ? "from menu" : "local item")}</Text>{(() => { const conflicts = findAllergyConflicts(item.name, state.profile.members); return conflicts.length > 0 ? <Text style={styles.itemAllergy}>{state.language === "es" ? "Posible alergia" : "Possible allergy"}: {describeAllergyConflicts(conflicts)}</Text> : null; })()}{vegetarianMembers(state.profile).length > 0 && isMeatName(item.name) ? <Text style={styles.itemVegetarian}>{state.language === "es" ? "No vegetariano" : "Not vegetarian"}</Text> : null}</View>
                    <Text style={styles.itemPrice}>{item.sampleEstimate ? formatAmount(item.sampleEstimate * item.quantity, state.language, state.profile.currency) : "—"}</Text>
                  </Pressable>
                  <Pressable
                    style={styles.locateRow}
                    accessibilityRole="button"
                    accessibilityLabel={state.language === "es" ? `Guardar ${item.name} en la despensa` : `Store ${item.name} in the pantry`}
                    onPress={() => {
                      const result = moveListItemToPantry(item.id);
                      if (!result.moved && result.blocked.length > 0) {
                        setPantryMessage(
                          state.language === "es"
                            ? `No se guardó en la despensa: coincide con una alergia declarada (${describeAllergyConflicts(result.blocked.flatMap((b) => b.conflicts))}).`
                            : `Not stored in the pantry: it matches a declared allergy (${describeAllergyConflicts(result.blocked.flatMap((b) => b.conflicts))}).`,
                        );
                        return;
                      }
                      setPantryMessage(state.language === "es" ? `${item.name} pasó a la despensa. Puedes añadirle la fecha de vencimiento allí.` : `${item.name} moved to the pantry. You can add its expiry date there.`);
                    }}
                  >
                    <Ionicons name="cube-outline" color={C.green} size={14} />
                    <Text style={styles.locateText}>{state.language === "es" ? "Ya lo compré · guardar en despensa" : "Bought it · store in pantry"}</Text>
                  </Pressable>
                  {!item.checked ? (
                    <Pressable
                      style={styles.locateRow}
                      accessibilityRole="button"
                      accessibilityLabel={state.language === "es" ? `Dónde comprar ${item.name}` : `Where to buy ${item.name}`}
                      onPress={() => router.push({ pathname: "/locator", params: { food: displayFoodName(state.language, item.name) } })}
                    >
                      <Ionicons name="map-outline" color={C.green} size={14} />
                      <Text style={styles.locateText}>{state.language === "es" ? "Dónde comprar" : "Where to buy"}</Text>
                    </Pressable>
                  ) : null}
                  {index < items.length - 1 ? <View style={styles.itemDivider} /> : null}
                </View>
              ))}
            </Card>
          </View>
        );
      })}

      {state.lastListUndo ? <Button title={t("undo")} icon="arrow-undo-outline" variant="secondary" onPress={undoListChange} /> : null}
      <Button title={t("optimize")} icon="sparkles-outline" variant="secondary" onPress={() => setShowOptimize((current) => !current)} />
            {showOptimize ? <Notice body={t("optimizeBody")} tone="blue" icon="bulb-outline" /> : null}
      {showOptimize && shoppingConsent ? (
        <Card style={styles.scaleCard}>
          <Text style={styles.sectionSmall}>{state.language === "es" ? "Sugerencias con IA (Gemini)" : "AI suggestions (Gemini)"}</Text>
          <Text style={styles.smallStat}>{state.language === "es" ? "Solo alimentos del catálogo real; las alergias se vuelven a comprobar. Sin precios ni valores inventados." : "Real catalog foods only; allergies are re-checked. No invented prices or values."}</Text>
          <Button title={state.language === "es" ? (aiBusy ? "Consultando…" : "Sugerir compras con IA") : (aiBusy ? "Asking…" : "Suggest shopping with AI")} icon="sparkles-outline" variant="secondary" onPress={() => void requestShoppingAi()} />
          {aiSuggestions.map((suggestion) => {
            const food = FOODS.find((f) => f.id === suggestion.foodId);
            if (!food) return null;
            const label = displayFoodName(state.language, food.title);
            return (
              <View key={suggestion.foodId} style={styles.addWrap}>
                <Text style={styles.smallStat}>{label}{suggestion.reason ? ` — ${suggestion.reason}` : ""}</Text>
                <Button title={state.language === "es" ? "Agregar" : "Add"} icon="add-circle-outline" onPress={() => {
                  const result = addManualItem(label, "other");
                  if (result.blocked.length > 0) {
                    setBlockedMessage(state.language === "es" ? "No se agregó por alergia declarada." : "Not added due to a declared allergy.");
                  }
                }} />
              </View>
            );
          })}
        </Card>
      ) : null}
      <View style={styles.syncNote}><Ionicons name="phone-portrait-outline" size={15} color={C.green} /><Text style={styles.syncText}>{t("localSaved")}</Text></View>
    </Page>
  );
}

const styles = StyleSheet.create({
  budgetCard: { gap: 12, backgroundColor: "rgba(15, 25, 20, 0.78)", borderColor: "rgba(48, 209, 88, 0.24)", shadowColor: C.green, shadowOpacity: 0.08, shadowRadius: 20, elevation: 4 },
  budgetTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  metricLabel: { color: C.muted, fontSize: 11 },
  budgetValue: { color: C.text, fontSize: 23, fontWeight: "700", letterSpacing: -0.5, marginTop: 4 },
  estimateValue: { color: C.green, fontSize: 18, fontWeight: "700", marginTop: 5 },
  rightMetric: { alignItems: "flex-end" },
  budgetBottom: { flexDirection: "row", justifyContent: "space-between" },
  smallStat: { color: C.muted, fontSize: 11 },
  scaleCard: { padding: 12, backgroundColor: "rgba(22, 25, 34, 0.76)", borderColor: "rgba(190, 205, 230, 0.18)" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  sectionSmall: { color: C.text, fontWeight: "600", fontSize: 12 },
  scaleRow: { flexDirection: "row", gap: 6 },
  scaleChip: { minHeight: 32, paddingHorizontal: 10 },
  addWrap: { flexDirection: "row", gap: 8 },
  input: { flex: 1, minHeight: 48, backgroundColor: "rgba(24, 28, 37, 0.76)", color: C.text, borderRadius: 15, paddingHorizontal: 14, borderWidth: 1, borderColor: C.outline, fontSize: 14 },
  addButton: { width: 48, height: 48, borderRadius: 15, backgroundColor: C.green, alignItems: "center", justifyContent: "center" },
  categoryPicker: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  categoryChip: { minHeight: 31, paddingHorizontal: 10 },
  listHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  itemCount: { color: C.green, backgroundColor: "#10251A", borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3, fontSize: 11, fontWeight: "700" },
  group: { gap: 8 },
  groupTitle: { color: C.muted, fontSize: 11, fontWeight: "700", letterSpacing: 0.5, paddingHorizontal: 2 },
  groupCard: { gap: 0, paddingVertical: 2, backgroundColor: "rgba(18, 21, 29, 0.78)", borderColor: "rgba(190, 205, 230, 0.18)" },
  itemRow: { minHeight: 58, flexDirection: "row", alignItems: "center", gap: 11 },
  checkbox: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: C.outline2, alignItems: "center", justifyContent: "center" },
  checkboxChecked: { backgroundColor: C.green, borderColor: C.green },
  itemNameWrap: { flex: 1, gap: 3 },
  itemName: { color: C.text, fontWeight: "600", fontSize: 13 },
  itemChecked: { color: C.muted, textDecorationLine: "line-through" },
  itemQty: { color: C.muted, fontSize: 10 },
  itemAllergy: { color: C.red, fontSize: 10, fontWeight: "700" },
  itemVegetarian: { color: C.green, fontSize: 10, fontWeight: "700" },
  pantryRow: { gap: 8 },
  locateRow: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 14, paddingBottom: 8 },
  locateText: { color: C.green, fontSize: 12, fontWeight: "700" },
  itemPrice: { color: C.muted, fontSize: 12, fontWeight: "600" },
  itemDivider: { height: 1, backgroundColor: C.outline, marginLeft: 33 },
  emptyText: { color: C.muted, fontSize: 13, lineHeight: 20, textAlign: "center" },
  syncNote: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  syncText: { color: C.muted, fontSize: 11, textAlign: "center" },
});
