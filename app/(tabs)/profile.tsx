import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useSalud } from "@/components/salud/provider";
import { AI_CONSENT_KEYS } from "@/lib/salud/model";
import type { AiConsentKey, FamilyMember } from "@/lib/salud/model";
import { memberIsVegetarian } from "@/lib/salud/family-utils";
import { trpc } from "@/lib/trpc";
import type { ServiceState } from "@/server/_core/diagnostics";
import { BrandHeader, Button, C, Card, Chip, Notice, Page, PageTitle, SectionTitle } from "@/components/salud/ui";

const CONSENT_LABELS: Record<AiConsentKey, { es: string; en: string }> = {
  assistant: { es: "Asistente con IA", en: "AI assistant" },
  labelReading: { es: "Lectura de etiquetas", en: "Label reading" },
  menuSuggestions: { es: "Sugerencias de menús", en: "Menu suggestions" },
  shoppingOptimization: { es: "Optimización de compras", en: "Shopping optimization" },
  wellbeingAnalysis: { es: "Análisis de bienestar", en: "Wellbeing analysis" },
};

const SERVICE_STATE_LABELS: Record<ServiceState, { es: string; en: string; color: string }> = {
  connected: { es: "Conectado", en: "Connected", color: C.green },
  not_configured: { es: "Sin configuración en el servidor", en: "Not configured on the server", color: C.yellow },
  error: { es: "Error del servicio", en: "Service error", color: C.red },
  offline: { es: "Sin conexión", en: "Offline", color: C.muted },
};

const SERVICE_ROWS: { id: "usda" | "places" | "openFoodFacts"; es: string; en: string }[] = [
  { id: "usda", es: "USDA FoodData Central (nutrición verificada)", en: "USDA FoodData Central (verified nutrition)" },
  { id: "places", es: "Google Places (localizador)", en: "Google Places (locator)" },
  { id: "openFoodFacts", es: "Open Food Facts (escáner)", en: "Open Food Facts (scanner)" },
];

export default function ProfileScreen() {
  const { state, t, setLanguage, updateProfile, addAllergy, removeAllergy, resetLocalData } = useSalud();
  const services = trpc.services.status.useQuery(undefined, { retry: false, staleTime: 30_000 });
  const [allergyText, setAllergyText] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState(state.profile.members[0]?.id ?? "");
  const member = state.profile.members.find((item) => item.id === selectedMemberId) ?? state.profile.members[0];
  const vegetarian = member ? memberIsVegetarian(member) : false;

  const togglePreference = () => {
    if (!member) return;
    updateProfile({ members: state.profile.members.map((item) => item.id === member.id ? { ...item, preferences: vegetarian ? item.preferences.filter((value) => !["vegetariana", "vegetarian"].includes(value.trim().toLowerCase())) : [...item.preferences, "Vegetariana"] } : item) });
  };
  const toggleFamilyContext = () => updateProfile({ useFamilyContext: !state.profile.useFamilyContext });
  const toggleAiConsent = (key: AiConsentKey) => updateProfile({ aiConsents: { ...state.profile.aiConsents, [key]: !state.profile.aiConsents[key] } });
  const addCurrentAllergy = () => {
    if (member && allergyText.trim()) addAllergy(member.id, allergyText);
    setAllergyText("");
  };
  const changeFamilySize = (nextSize: number) => {
    const next = Math.max(1, Math.min(10, nextSize));
    const members = [...state.profile.members];
    while (members.length < next) {
      const number = members.length + 1;
      members.push({ id: `member-${Date.now()}-${number}`, name: state.language === "es" ? `Integrante ${number}` : `Member ${number}`, allergies: [], preferences: [] } satisfies FamilyMember);
    }
    while (members.length > next) members.pop();
    updateProfile({ familySize: next, members });
    if (!members.some((item) => item.id === selectedMemberId)) setSelectedMemberId(members[0]?.id ?? "");
  };

  return (
    <Page>
      <BrandHeader />
      <PageTitle title={t("profileTitle")} subtitle={t("profileSubtitle")} eyebrow={t("demoBadge")} />
      <Card style={styles.profileCard}>
        <Text style={styles.label}>{t("yourName")}</Text>
        <TextInput value={state.profile.name} onChangeText={(value) => updateProfile({ name: value })} style={styles.input} placeholderTextColor={C.muted} accessibilityLabel={t("yourName")} />
        <Text style={styles.label}>{t("yourCity")}</Text>
        <TextInput value={state.profile.city} onChangeText={(value) => updateProfile({ city: value })} style={styles.input} placeholderTextColor={C.muted} accessibilityLabel={t("yourCity")} />
        <View style={styles.fieldBlock}><Text style={styles.label}>{t("members")}</Text><View style={styles.stepper}><Pressable onPress={() => changeFamilySize(state.profile.familySize - 1)} style={styles.stepButton} accessibilityRole="button" accessibilityLabel={state.language === "es" ? "Reducir integrantes" : "Remove household member"}><Ionicons name="remove" size={18} color={C.text} /></Pressable><Text style={styles.stepValue}>{state.profile.familySize}</Text><Pressable onPress={() => changeFamilySize(state.profile.familySize + 1)} style={styles.stepButton} accessibilityRole="button" accessibilityLabel={state.language === "es" ? "Añadir integrante" : "Add household member"}><Ionicons name="add" size={18} color={C.green} /></Pressable></View></View>
        <Text style={styles.label}>{state.language === "es" ? "Moneda del hogar (código ISO, ej. MXN)" : "Household currency (ISO code, e.g. MXN)"}</Text>
        <TextInput value={state.profile.currency} onChangeText={(value) => updateProfile({ currency: value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3) })} autoCapitalize="characters" maxLength={3} style={styles.input} accessibilityLabel={state.language === "es" ? "Moneda del hogar" : "Household currency"} />
        <Text style={styles.label}>{state.language === "es" ? `Presupuesto semanal de ejemplo (${state.profile.currency})` : `Sample weekly budget (${state.profile.currency})`}</Text>
        <TextInput value={String(state.profile.budget)} onChangeText={(value) => updateProfile({ budget: Math.max(0, Number(value.replace(/[^0-9]/g, "")) || 0) })} keyboardType="number-pad" style={styles.input} accessibilityLabel={t("budget")} />
      </Card>

      <View style={styles.sectionBlock}>
        <SectionTitle title={t("allergies")} />
        <Text style={styles.helper}>{t("allergiesHint")}</Text>
        <View style={styles.memberPicker}>{state.profile.members.map((item, index) => <Chip key={item.id} title={item.id === state.profile.members[0]?.id ? (state.profile.name || item.name) : item.name} active={item.id === member?.id} onPress={() => setSelectedMemberId(item.id)} style={styles.memberChip} />)}</View>
        <Card style={styles.innerCard}>
          <Text style={styles.memberName}>{member?.id === state.profile.members[0]?.id ? (state.profile.name || member.name) : (member?.name ?? state.profile.name)}</Text>
          {member?.allergies.length ? <View style={styles.chipWrap}>{member.allergies.map((allergy) => <Pressable key={allergy} onPress={() => removeAllergy(member.id, allergy)} style={styles.allergyChip} accessibilityRole="button" accessibilityLabel={`${allergy}, ${state.language === "es" ? "quitar" : "remove"}`}><Text style={styles.allergyText}>{allergy}</Text><Ionicons name="close" size={13} color={C.red} /></Pressable>)}</View> : <Text style={styles.noAllergy}>{state.language === "es" ? "No hay alergias registradas en esta demo." : "No allergies are recorded in this demo."}</Text>}
          <View style={styles.addAllergyRow}><TextInput value={allergyText} onChangeText={setAllergyText} onSubmitEditing={addCurrentAllergy} placeholder={t("allergyPlaceholder")} placeholderTextColor={C.muted} style={styles.allergyInput} accessibilityLabel={t("allergyPlaceholder")} /><Button title={t("addAllergy")} icon="add" variant="secondary" onPress={addCurrentAllergy} style={styles.smallAdd} /></View>
        </Card>
        <SectionTitle title={t("preferences")} />
        <Chip title={t("vegetarian")} icon="leaf-outline" active={vegetarian} onPress={togglePreference} style={styles.preferenceChip} />
        <Text style={styles.helper}>{state.language === "es" ? "Contexto familiar: aplica preferencias del hogar en menús, lista y recomendaciones. Las alergias se protegen siempre." : "Family context: applies household preferences in menus, list and recommendations. Allergies are always protected."}</Text>
        <Chip title={state.language === "es" ? "Usar contexto familiar" : "Use family context"} icon="people-outline" active={state.profile.useFamilyContext} onPress={toggleFamilyContext} style={styles.preferenceChip} />
      </View>

      <View style={styles.sectionBlock}>
        <SectionTitle title={t("language")} />
        <View style={styles.languageRow}><Chip title="Español" icon="language-outline" active={state.language === "es"} onPress={() => setLanguage("es")} style={styles.languageChip} /><Chip title="English" icon="language-outline" active={state.language === "en"} onPress={() => setLanguage("en")} style={styles.languageChip} /></View>
      </View>

      <View style={styles.sectionBlock}>
        <SectionTitle title={t("privacy")} />
        <Notice title={t("localOnly")} body={t("localOnlyBody")} tone="green" icon="phone-portrait-outline" />
        <Text style={styles.helper}>{state.language === "es" ? "Consentimientos de IA: independientes. Cada uno se activa por separado y ninguno viene activado." : "AI consents: independent. Each one is enabled separately and none comes enabled."}</Text>
        <View style={styles.chipWrap}>{AI_CONSENT_KEYS.map((key) => <Chip key={key} title={CONSENT_LABELS[key][state.language]} icon="sparkles-outline" active={state.profile.aiConsents[key]} onPress={() => toggleAiConsent(key)} style={styles.preferenceChip} />)}</View>
        <SectionTitle title={state.language === "es" ? "Estado de los servicios" : "Service status"} />
        <Text style={styles.helper}>{state.language === "es" ? "Diagnóstico independiente por servicio. «Sin configuración» significa que falta la clave solo-servidor en el despliegue; los datos de ese servicio se muestran como N/D o no disponibles, nunca inventados." : "Independent per-service diagnostics. \"Not configured\" means the server-only key is missing from the deployment; that service's data is shown as N/D or unavailable, never invented."}</Text>
        <Card style={styles.serviceCard}>
          {services.isPending ? <Text style={styles.helper}>{state.language === "es" ? "Comprobando…" : "Checking…"}</Text> : null}
          {services.isError ? <Text style={[styles.helper, { color: C.red }]}>{state.language === "es" ? "No se pudo contactar con el servidor de diagnóstico." : "Could not reach the diagnostics server."}</Text> : null}
          {SERVICE_ROWS.map((row) => {
            const status = services.data?.[row.id];
            const meta = status ? SERVICE_STATE_LABELS[status.state] : null;
            return (
              <View key={row.id} style={styles.serviceRow}>
                <View style={[styles.serviceDot, { backgroundColor: meta ? meta.color : C.muted }]} />
                <View style={styles.serviceText}>
                  <Text style={styles.serviceName}>{state.language === "es" ? row.es : row.en}</Text>
                  <Text style={[styles.serviceState, meta ? { color: meta.color } : undefined]}>{meta ? (state.language === "es" ? meta.es : meta.en) : "—"}</Text>
                </View>
              </View>
            );
          })}
        </Card>
        <Button title={state.language === "es" ? "Volver a comprobar" : "Check again"} icon="refresh-outline" variant="secondary" onPress={() => void services.refetch()} />
        <Button title={t("clearData")} icon="trash-outline" variant="danger" onPress={() => setConfirmClear(true)} />
      </View>

      <Modal transparent visible={confirmClear} animationType="fade" onRequestClose={() => setConfirmClear(false)}>
        <View style={styles.modalBackdrop}><View style={styles.modalCard}><View style={styles.modalIcon}><Ionicons name="trash-outline" size={22} color={C.red} /></View><Text style={styles.modalTitle}>{t("clearConfirmTitle")}</Text><Text style={styles.modalBody}>{t("clearConfirmBody")}</Text><View style={styles.modalActions}><Button title={t("cancel")} variant="secondary" onPress={() => setConfirmClear(false)} style={styles.modalButton} /><Button title={t("clear")} variant="danger" onPress={async () => { setConfirmClear(false); await resetLocalData(); }} style={styles.modalButton} /></View></View></View>
      </Modal>
    </Page>
  );
}

const styles = StyleSheet.create({
  profileCard: { gap: 8, backgroundColor: "rgba(18, 21, 29, 0.78)", borderColor: "rgba(190, 205, 230, 0.20)" }, label: { color: C.muted, fontSize: 11, fontWeight: "600", marginTop: 3 }, input: { minHeight: 46, borderWidth: 1, borderColor: C.outline, borderRadius: 13, backgroundColor: "rgba(25, 29, 38, 0.76)", color: C.text, fontSize: 14, paddingHorizontal: 12 },
  fieldBlock: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 }, stepper: { flexDirection: "row", alignItems: "center", gap: 18, backgroundColor: C.surface2, borderRadius: 99, padding: 4 }, stepButton: { width: 32, height: 32, alignItems: "center", justifyContent: "center" }, stepValue: { minWidth: 20, textAlign: "center", color: C.text, fontWeight: "700", fontSize: 15 },
  sectionBlock: { gap: 10 }, helper: { color: C.muted, fontSize: 11, lineHeight: 17, marginTop: -5 }, memberPicker: { flexDirection: "row", flexWrap: "wrap", gap: 7 }, memberChip: { minHeight: 33 }, innerCard: { gap: 10, backgroundColor: "rgba(25, 29, 38, 0.70)", borderColor: "rgba(190, 205, 230, 0.18)" }, memberName: { color: C.text, fontWeight: "700", fontSize: 13 }, noAllergy: { color: C.muted, fontSize: 12, lineHeight: 18 }, chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 7 }, allergyChip: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#2E1010", borderWidth: 1, borderColor: "#612222", borderRadius: 99, paddingHorizontal: 10, paddingVertical: 7 }, allergyText: { color: C.text, fontSize: 11, fontWeight: "600" },
  addAllergyRow: { flexDirection: "row", gap: 7 }, allergyInput: { flex: 1, minHeight: 42, borderWidth: 1, borderColor: C.outline, backgroundColor: C.surface2, color: C.text, borderRadius: 13, paddingHorizontal: 11, fontSize: 13 }, smallAdd: { minHeight: 42, paddingHorizontal: 11 }, preferenceChip: { alignSelf: "flex-start", minHeight: 42 }, languageRow: { flexDirection: "row", gap: 8 }, languageChip: { flex: 1, minHeight: 45 },
  serviceCard: { gap: 10, paddingVertical: 14 }, serviceRow: { flexDirection: "row", alignItems: "center", gap: 10 }, serviceDot: { width: 10, height: 10, borderRadius: 5 }, serviceText: { flex: 1 }, serviceName: { color: C.text, fontSize: 13, fontWeight: "700" }, serviceState: { color: C.muted, fontSize: 11, fontWeight: "600" },
  modalBackdrop: { flex: 1, backgroundColor: "#000000B8", justifyContent: "center", padding: 24 }, modalCard: { backgroundColor: C.surface2, borderColor: C.outline2, borderWidth: 1, borderRadius: 24, padding: 21, gap: 13 }, modalIcon: { width: 44, height: 44, borderRadius: 15, backgroundColor: "#2E1010", alignItems: "center", justifyContent: "center" }, modalTitle: { color: C.text, fontSize: 19, fontWeight: "700" }, modalBody: { color: C.muted, fontSize: 13, lineHeight: 20 }, modalActions: { flexDirection: "row", gap: 9, marginTop: 3 }, modalButton: { flex: 1, paddingHorizontal: 8 },
});
