import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { Linking, Pressable, Share, StyleSheet, Text, TextInput, View } from "react-native";

import { useSalud } from "@/components/salud/provider";
import { AI_CONSENT_KEYS } from "@/lib/salud/model";
import type { AiConsentKey, FamilyMember, MemberSex, NutritionGoalKey } from "@/lib/salud/model";
import { memberIsVegetarian } from "@/lib/salud/family-utils";
import {
  estimateRequirements,
  normalizeRestrictions,
  parseMeasureInput,
  normalizeAgeYears,
  normalizeHeightCm,
  normalizeWeightKg,
  type RequirementInputKey,
} from "@/lib/salud/requirements-utils";
import { buildSyncPayload, parseSyncPayload } from "@/lib/salud/sync-utils";
import * as Auth from "@/lib/_core/auth";
import { trpc } from "@/lib/trpc";
import type { ServiceState } from "@/server/_core/diagnostics";
import { BrandHeader, Button, C, Card, Chip, GlassModal, Notice, Page, PageTitle, SectionTitle, Touch } from "@/components/salud/ui";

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

const SERVICE_ROWS: { id: "usda" | "places" | "openFoodFacts" | "gemini"; es: string; en: string }[] = [
  { id: "usda", es: "USDA FoodData Central (nutrición verificada)", en: "USDA FoodData Central (verified nutrition)" },
  { id: "places", es: "Google Places (localizador)", en: "Google Places (locator)" },
  { id: "openFoodFacts", es: "Open Food Facts (escáner)", en: "Open Food Facts (scanner)" },
  { id: "gemini", es: "Gemini (IA, solo con tus consentimientos)", en: "Gemini (AI, only with your consents)" },
];

const SYNC_META_KEY = "salud-simple-sync-meta-v1";

export default function ProfileScreen() {
  const { state, t, setLanguage, updateProfile, replaceState, addAllergy, removeAllergy, resetLocalData } = useSalud();
  const router = useRouter();
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery(undefined, { retry: false, staleTime: 30_000 });
  const syncSave = trpc.sync.save.useMutation();
  const logout = trpc.auth.logout.useMutation();
  const syncErase = trpc.sync.erase.useMutation();
  const accountDelete = trpc.account.delete.useMutation();
  const privacyConsent = trpc.privacy.recordConsent.useMutation();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deleteNotice, setDeleteNotice] = useState("");
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [confirmErase, setConfirmErase] = useState(false);
  const [knownSyncVersion, setKnownSyncVersion] = useState<number | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const es = state.language === "es";

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(SYNC_META_KEY).then((raw) => {
      if (!mounted || !raw) return;
      try {
        const meta = JSON.parse(raw) as { version?: unknown };
        if (typeof meta.version === "number") setKnownSyncVersion(meta.version);
      } catch { /* ignore malformed local meta */ }
    });
    return () => { mounted = false; };
  }, []);

  const rememberSyncVersion = async (version: number) => {
    setKnownSyncVersion(version);
    await AsyncStorage.setItem(SYNC_META_KEY, JSON.stringify({ version }));
  };

  const openLogin = () => {
    const portal = (Constants.expoConfig?.extra as { oauthPortalUrl?: string } | undefined)?.oauthPortalUrl;
    if (portal) void Linking.openURL(portal);
    else setSyncNotice(es ? "El inicio de sesión no está configurado en este despliegue." : "Sign-in is not configured in this deployment.");
  };

  const pushSync = async () => {
    setSyncNotice(null);
    let base = knownSyncVersion;
    if (base === null) {
      const server = await utils.sync.state.fetch();
      if (server.exists) {
        await rememberSyncVersion(server.version);
        setSyncNotice(es ? "Ya hay una copia en el servidor (v" + server.version + "). Descárgala primero para no sobrescribir otro dispositivo." : "A server copy already exists (v" + server.version + "). Download it first so another device is not overwritten.");
        return;
      }
      base = 0;
    }
    const result = await syncSave.mutateAsync({ payload: buildSyncPayload(state), baseVersion: base });
    if (result.saved) {
      await rememberSyncVersion(result.version);
      setSyncNotice(es ? "Sincronizado (v" + result.version + ")." : "Synced (v" + result.version + ").");
    } else if (result.conflict) {
      setSyncNotice(es ? "Conflicto: el servidor tiene v" + result.version + ". Descarga esa copia antes de subir." : "Conflict: the server is at v" + result.version + ". Download that copy before uploading.");
    } else {
      setSyncNotice(es ? "La sincronización no está disponible en este servidor (sin base de datos). Tus datos locales están intactos." : "Sync is not available on this server (no database). Your local data is intact.");
    }
  };

  const pullSync = async () => {
    setSyncNotice(null);
    const server = await utils.sync.state.fetch();
    if (!server.exists || !server.payload) {
      setSyncNotice(es ? "Todavía no hay copia en el servidor." : "There is no server copy yet.");
      return;
    }
    const parsed = parseSyncPayload(server.payload);
    if (!parsed) {
      setSyncNotice(es ? "La copia del servidor no es válida; no se aplicó ningún cambio." : "The server copy is invalid; nothing was applied.");
      return;
    }
    replaceState(parsed);
    await rememberSyncVersion(server.version);
    setSyncNotice(es ? "Copia del servidor aplicada (v" + server.version + ")." : "Server copy applied (v" + server.version + ").");
  };

  const exportServerCopy = async () => {
    setSyncNotice(null);
    const data = await utils.sync.exportData.fetch();
    if (!data.exists || !data.payload) {
      setSyncNotice(es ? "Todavía no hay copia en el servidor para exportar. Tus datos locales siguen en este dispositivo." : "There is no server copy to export yet. Your local data stays on this device.");
      return;
    }
    await Share.share({ title: es ? "Mis datos de Salud Simple" : "My Salud Simple data", message: data.payload });
  };

  const eraseServerCopy = async () => {
    if (!confirmErase) {
      setConfirmErase(true);
      setSyncNotice(es ? "Esto borra solo la copia del servidor. Pulsa otra vez para confirmar." : "This erases only the server copy. Tap again to confirm.");
      return;
    }
    setConfirmErase(false);
    const result = await syncErase.mutateAsync();
    if (result.erased) {
      setKnownSyncVersion(null);
      await AsyncStorage.removeItem(SYNC_META_KEY);
      setSyncNotice(es ? "Copia del servidor borrada. Tus datos locales están intactos." : "Server copy erased. Your local data is intact.");
    } else {
      setSyncNotice(es ? "El borrado no está disponible en este servidor (sin base de datos)." : "Erasure is unavailable on this server (no database).");
    }
  };
  const services = trpc.services.status.useQuery(undefined, { retry: false, staleTime: 30_000 });
  const aiStatus = trpc.ai.status.useQuery(undefined, { retry: false, staleTime: 30_000 });
  const [allergyText, setAllergyText] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState(state.profile.members[0]?.id ?? "");
  const member = state.profile.members.find((item) => item.id === selectedMemberId) ?? state.profile.members[0];
  const vegetarian = member ? memberIsVegetarian(member) : false;

  // Fase 18: optional body profile per member. Text states commit on blur so
  // half-typed values never reach the estimate; empty = unset (no guessing).
  const [ageText, setAgeText] = useState("");
  const [weightText, setWeightText] = useState("");
  const [heightText, setHeightText] = useState("");
  const [restrictionText, setRestrictionText] = useState("");
  const [syncedMemberId, setSyncedMemberId] = useState<string | null>(null);
  if (member && member.id !== syncedMemberId) {
    setSyncedMemberId(member.id);
    setAgeText(member.ageYears != null ? String(member.ageYears) : "");
    setWeightText(member.weightKg != null ? String(member.weightKg) : "");
    setHeightText(member.heightCm != null ? String(member.heightCm) : "");
  }
  const updateMember = (patch: Partial<FamilyMember>) => {
    if (!member) return;
    updateProfile({ members: state.profile.members.map((item) => (item.id === member.id ? { ...item, ...patch } : item)) });
  };
  const commitMeasure = (kind: "age" | "weight" | "height") => {
    if (kind === "age") updateMember({ ageYears: parseMeasureInput(ageText, normalizeAgeYears) });
    if (kind === "weight") updateMember({ weightKg: parseMeasureInput(weightText, normalizeWeightKg) });
    if (kind === "height") updateMember({ heightCm: parseMeasureInput(heightText, normalizeHeightCm) });
  };
  const addRestriction = () => {
    if (!member || !restrictionText.trim()) return;
    updateMember({ restrictions: normalizeRestrictions([...(member.restrictions ?? []), restrictionText]) });
    setRestrictionText("");
  };
  const requirements = member ? estimateRequirements(member) : null;
  const GOAL_LABELS: Record<NutritionGoalKey, { es: string; en: string }> = {
    maintain: { es: "Mantener", en: "Maintain" },
    lose: { es: "Perder peso", en: "Lose weight" },
    gain: { es: "Ganar", en: "Gain" },
    muscle: { es: "Músculo", en: "Muscle" },
    health: { es: "Salud general", en: "General health" },
  };
  const SEX_LABELS: Record<MemberSex, { es: string; en: string }> = {
    female: { es: "Mujer", en: "Female" },
    male: { es: "Hombre", en: "Male" },
    other: { es: "Otro", en: "Other" },
    preferNotToSay: { es: "Prefiero no decir", en: "Prefer not to say" },
  };
  const MISSING_LABELS: Record<RequirementInputKey, { es: string; en: string }> = {
    ageYears: { es: "edad", en: "age" },
    sex: { es: "sexo (femenino/masculino para la ecuación)", en: "sex (female/male for the equation)" },
    weightKg: { es: "peso", en: "weight" },
    heightCm: { es: "estatura", en: "height" },
  };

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
        <Text style={styles.label}>{es ? "País de residencia (ISO 2 letras, ej. MX; vacío = sin definir)" : "Country of residence (2-letter ISO, e.g. MX; empty = unset)"}</Text>
        <TextInput value={state.profile.residenceCountry || state.profile.country} onChangeText={(value) => { const v = value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2); updateProfile({ residenceCountry: v, country: v }); }} autoCapitalize="characters" maxLength={2} style={styles.input} accessibilityLabel={es ? "País de residencia" : "Country of residence"} />
        <Text style={styles.label}>{es ? "País donde compras alimentos (si es otro; vacío = mismo que residencia)" : "Market country where you buy food (if different; empty = same as residence)"}</Text>
        <TextInput value={state.profile.marketCountry} onChangeText={(value) => updateProfile({ marketCountry: value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2) })} autoCapitalize="characters" maxLength={2} style={styles.input} accessibilityLabel={es ? "País de compra" : "Market country"} />
        <Text style={styles.label}>{es ? "Formato de números decimales" : "Decimal number format"}</Text>
        <View style={styles.languageRow}><Chip title="1,5" icon="options-outline" active={state.profile.numberFormat === "comma"} onPress={() => updateProfile({ numberFormat: "comma" })} style={styles.languageChip} /><Chip title="1.5" icon="options-outline" active={state.profile.numberFormat === "dot"} onPress={() => updateProfile({ numberFormat: "dot" })} style={styles.languageChip} /></View>
        <Text style={styles.label}>{es ? "Unidades" : "Units"}</Text>
        <View style={styles.languageRow}><Chip title={es ? "Métrico (g, ml, kg)" : "Metric (g, ml, kg)"} icon="options-outline" active={state.profile.units === "metric"} onPress={() => updateProfile({ units: "metric" })} style={styles.languageChip} /><Chip title={es ? "Imperial (oz, lb)" : "Imperial (oz, lb)"} icon="options-outline" active={state.profile.units === "imperial"} onPress={() => updateProfile({ units: "imperial" })} style={styles.languageChip} /></View>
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
          <Text style={styles.memberName}>{es ? "Perfil nutricional (opcional)" : "Nutrition profile (optional)"}</Text>
          <Text style={styles.helper}>{es ? "Solo se usa para estimar requerimientos diarios. Nada se calcula sin tus datos, y el sexo solo se pide porque la ecuación publicada lo requiere." : "Only used to estimate daily requirements. Nothing is calculated without your data, and sex is asked only because the published equation requires it."}</Text>
          <View style={styles.addAllergyRow}>
            <TextInput value={ageText} onChangeText={setAgeText} onBlur={() => commitMeasure("age")} onSubmitEditing={() => commitMeasure("age")} keyboardType="number-pad" placeholder={es ? "Edad (años)" : "Age (years)"} placeholderTextColor={C.muted} style={styles.allergyInput} accessibilityLabel={es ? "Edad en años" : "Age in years"} />
            <TextInput value={weightText} onChangeText={setWeightText} onBlur={() => commitMeasure("weight")} onSubmitEditing={() => commitMeasure("weight")} keyboardType="decimal-pad" placeholder={es ? "Peso (kg)" : "Weight (kg)"} placeholderTextColor={C.muted} style={styles.allergyInput} accessibilityLabel={es ? "Peso en kilogramos" : "Weight in kilograms"} />
            <TextInput value={heightText} onChangeText={setHeightText} onBlur={() => commitMeasure("height")} onSubmitEditing={() => commitMeasure("height")} keyboardType="decimal-pad" placeholder={es ? "Estatura (cm)" : "Height (cm)"} placeholderTextColor={C.muted} style={styles.allergyInput} accessibilityLabel={es ? "Estatura en centímetros" : "Height in centimetres"} />
          </View>
          <View style={styles.chipWrap}>{(Object.keys(SEX_LABELS) as MemberSex[]).map((value) => <Chip key={value} title={SEX_LABELS[value][state.language]} active={member?.sex === value} onPress={() => updateMember({ sex: member?.sex === value ? null : value })} style={styles.preferenceChip} />)}</View>
          <View style={styles.chipWrap}>{(Object.keys(GOAL_LABELS) as NutritionGoalKey[]).map((value) => <Chip key={value} title={GOAL_LABELS[value][state.language]} active={(member?.goal ?? "maintain") === value} onPress={() => updateMember({ goal: value })} style={styles.preferenceChip} />)}</View>
          {!!member?.restrictions?.length && <View style={styles.chipWrap}>{member.restrictions.map((value) => <Pressable key={value} onPress={() => updateMember({ restrictions: (member.restrictions ?? []).filter((item) => item !== value) })} style={styles.allergyChip} accessibilityRole="button" accessibilityLabel={`${value}, ${es ? "quitar" : "remove"}`}><Text style={styles.allergyText}>{value}</Text><Ionicons name="close" size={13} color={C.red} /></Pressable>)}</View>}
          <View style={styles.addAllergyRow}><TextInput value={restrictionText} onChangeText={setRestrictionText} onSubmitEditing={addRestriction} placeholder={es ? "Restricción cultural/alimentaria (ej. halal, vegano)" : "Cultural/dietary restriction (e.g. halal, vegan)"} placeholderTextColor={C.muted} style={styles.allergyInput} accessibilityLabel={es ? "Restricción alimentaria" : "Dietary restriction"} /><Button title={es ? "Añadir" : "Add"} icon="add" variant="secondary" onPress={addRestriction} style={styles.smallAdd} /></View>
          {requirements?.estimate ? (
            <Text style={styles.helper}>
              {es ? "Estimación diaria (no verificada, no es diagnóstico médico): " : "Daily estimate (not verified, not a medical diagnosis): "}
              {`${requirements.estimate.energyKcal} kcal (${es ? "rango" : "range"} ${requirements.estimate.energyRangeKcal.min}-${requirements.estimate.energyRangeKcal.max}) · ${requirements.estimate.proteinG} g ${es ? "proteínas" : "protein"} · ${requirements.estimate.carbohydratesG} g ${es ? "carbohidratos" : "carbs"} · ${requirements.estimate.fatG} g ${es ? "grasas" : "fat"} · ${requirements.estimate.fiberG} g ${es ? "fibra" : "fiber"}`}
              {`\n${es ? "Referencias adultas prioritarias — hierro" : "Priority adult references — iron"}: ${requirements.estimate.micronutrients.ironMg} mg · ${es ? "calcio" : "calcium"} ${requirements.estimate.micronutrients.calciumMg} mg · ${es ? "vitamina D" : "vitamin D"} ${requirements.estimate.micronutrients.vitaminDMcg} mcg · ${es ? "vitamina C" : "vitamin C"} ${requirements.estimate.micronutrients.vitaminCMg} mg`}
            </Text>
          ) : requirements?.minor ? (
            <Text style={styles.helper}>{es ? "Menor de edad: no se aplican las referencias de adultos; consulta valores pediátricos." : "Minor: adult references do not apply; check pediatric values."}</Text>
          ) : requirements ? (
            <Text style={styles.helper}>{es ? "Falta para estimar: " : "Missing to estimate: "}{requirements.missing.map((key) => MISSING_LABELS[key][state.language]).join(", ")}</Text>
          ) : null}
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
        <SectionTitle title={es ? "Cuenta y sincronización" : "Account and sync"} />
        {me.data ? (
          <>
            <Text style={styles.helper}>{es ? "Sesión iniciada: " : "Signed in: "}{me.data.email ?? me.data.name ?? me.data.openId}</Text>
            <Text style={styles.helper}>{es ? "Tu cuenta vincula el perfil familiar al sincronizar. Las alergias conservan su protección en cada dispositivo y al descargar una copia." : "Your account links the family profile when syncing. Allergy protection stays enforced on every device and when a copy is downloaded."}</Text>
            <Chip title={es ? "Sincronización activada" : "Sync enabled"} icon="cloud-upload-outline" active={state.profile.syncEnabled} onPress={() => updateProfile({ syncEnabled: !state.profile.syncEnabled })} style={styles.preferenceChip} />
            <Button title={es ? "Subir copia a mi cuenta" : "Upload copy to my account"} icon="cloud-upload-outline" variant="secondary" disabled={!state.profile.syncEnabled || syncSave.isPending} onPress={() => void pushSync()} />
            <Button title={es ? "Descargar copia del servidor" : "Download server copy"} icon="cloud-download-outline" variant="secondary" disabled={!state.profile.syncEnabled} onPress={() => void pullSync()} />
            <Button title={es ? "Exportar mi copia del servidor" : "Export my server copy"} icon="share-outline" variant="ghost" onPress={() => void exportServerCopy()} />
            <Button title={confirmErase ? (es ? "Confirmar borrado de la copia del servidor" : "Confirm erasing the server copy") : (es ? "Borrar mi copia del servidor" : "Erase my server copy")} icon="trash-outline" variant="ghost" onPress={() => void eraseServerCopy()} />
            {knownSyncVersion !== null ? <Text style={styles.helper}>{es ? "Última versión sincronizada conocida: v" : "Last known synced version: v"}{knownSyncVersion}</Text> : null}
            <Button title={es ? "Cerrar sesión (tus datos locales permanecen)" : "Sign out (local data stays)"} icon="log-out-outline" variant="ghost" onPress={async () => { await logout.mutateAsync(); await Auth.removeSessionToken(); await Auth.clearUserInfo(); await me.refetch(); }} />
            {me.data.role === "admin" ? <Button title={es ? "Panel de administración" : "Administration panel"} icon="shield-checkmark-outline" variant="secondary" onPress={() => router.push("/admin")} /> : null}
          </>
        ) : (
          <>
            <Text style={styles.helper}>{es ? "Sin sesión: todo permanece solo en este dispositivo. Iniciar sesión permite registro, recuperación de cuenta (con el proveedor) y sincronización opcional entre dispositivos." : "No session: everything stays on this device only. Signing in enables registration, account recovery (with the provider) and optional cross-device sync."}</Text>
            <Button title={es ? "Iniciar sesión / crear cuenta" : "Sign in / create account"} icon="log-in-outline" variant="secondary" onPress={openLogin} />
          </>
        )}
        {syncNotice ? <Notice title={es ? "Sincronización" : "Sync"} body={syncNotice} tone="blue" icon="information-circle-outline" /> : null}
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
        {aiStatus.data ? <Text style={styles.helper}>{`${state.language === "es" ? "Gemini" : "Gemini"}: ${aiStatus.data.usage.model} · ${aiStatus.data.usage.requestsToday}/${aiStatus.data.usage.dailyLimit} ${state.language === "es" ? "solicitudes hoy" : "requests today"} · ${aiStatus.data.usage.tokensToday} tokens`}</Text> : null}
        <Button title={state.language === "es" ? "Volver a comprobar" : "Check again"} icon="refresh-outline" variant="secondary" onPress={() => void services.refetch()} />
        <Button title={t("clearData")} icon="trash-outline" variant="danger" onPress={() => setConfirmClear(true)} />
        <Button title={es ? "Política de privacidad" : "Privacy policy"} icon="document-text-outline" variant="secondary" onPress={() => setShowPrivacy(true)} />
        {me.data ? <Button title={es ? "Eliminar mi cuenta y todos mis datos" : "Delete my account and all my data"} icon="person-remove-outline" variant="danger" onPress={() => { setDeleteNotice(""); setConfirmDelete(true); }} /> : null}
        {deleteNotice ? <Notice body={deleteNotice} tone="yellow" icon="information-circle-outline" /> : null}
      </View>

      <GlassModal
        visible={showPrivacy}
        onClose={() => setShowPrivacy(false)}
        title={es ? "Privacidad de tus datos" : "Your data privacy"}
        footer={<Button title={es ? "Entendido" : "Got it"} onPress={async () => {
          setShowPrivacy(false);
          if (me.data) { await privacyConsent.mutateAsync({ purpose: "privacyPolicy", version: 1, granted: true }).catch(() => undefined); }
        }} />}
      >
        <Text style={styles.modalBody}>{es
          ? "Tus datos de salud, familia, alergias, diario y despensa se guardan en tu dispositivo. En teléfono se cifran con el almacén seguro del sistema; en la versión web quedan en el almacenamiento del navegador, que este proyecto no puede cifrar. Si activas la sincronización, se guardan en tu cuenta del servidor para restaurarlos en otro dispositivo. Solo se envían datos a servicios externos cuando usas esa función y diste tu consentimiento: el código de barras a Open Food Facts; nombre y restricciones (sin nombres reales) o una foto recortada de la etiqueta a Gemini; y los alimentos consultados a USDA. Nunca se envían tus datos para publicidad. Puedes borrar los datos locales con «Borrar datos» y la cuenta completa, incluida la copia del servidor, con «Eliminar mi cuenta». Esta es la versión 1 de la política; si cambia, se te pedirá aceptar la nueva versión."
          : "Your health, family, allergy, diary and pantry data stay on your device. On phones they are encrypted with the system secure store; on web they remain in browser storage, which this project cannot encrypt. If you enable sync, they are stored in your server account to restore them on another device. Data reaches external services only when you use a feature and consent: the barcode to Open Food Facts; aliases and restrictions (no real names) or a cropped label photo to Gemini; queried foods to USDA. Your data is never sent for advertising. You can delete local data with Clear data and the whole account, including the server copy, with Delete my account. This is policy version 1; if it changes you will be asked to accept the new version."}</Text>
      </GlassModal>

      <GlassModal
        visible={confirmDelete}
        onClose={() => { setConfirmDelete(false); setDeleteText(""); }}
        title={es ? "Eliminar cuenta" : "Delete account"}
        footer={<><Button title={t("cancel")} variant="secondary" onPress={() => { setConfirmDelete(false); setDeleteText(""); }} style={styles.modalButton} /><Button title={es ? "Eliminar todo" : "Delete everything"} variant="danger" disabled={deleteText !== "ELIMINAR" || accountDelete.isPending} onPress={async () => {
          try {
            setConfirmDelete(false);
            await accountDelete.mutateAsync({ confirmation: "ELIMINAR" });
            await Auth.clearUserInfo();
            await Auth.removeSessionToken();
            await AsyncStorage.removeItem(SYNC_META_KEY).catch(() => undefined);
            await resetLocalData();
            await logout.mutateAsync().catch(() => undefined);
            await utils.invalidate();
            setDeleteNotice(es ? "Cuenta y datos eliminados de este dispositivo y del servidor." : "Account and data deleted from this device and the server.");
          } catch {
            setDeleteNotice(es ? "No se pudo eliminar la cuenta. Comprueba tu conexión e inténtalo de nuevo; no se borraron tus datos locales." : "Could not delete the account. Check your connection and try again; your local data was not erased.");
          } finally { setDeleteText(""); }
        }} style={styles.modalButton} /></>}
      >
        <Text style={styles.modalBody}>{es ? "Se borrarán tu cuenta, la copia sincronizada del servidor, tus consentimientos y todos los datos de este dispositivo. Esta acción no se puede deshacer. Escribe ELIMINAR para confirmar." : "Your account, synced server copy, consents and all data on this device will be erased. This cannot be undone. Type ELIMINAR to confirm."}</Text>
        <TextInput value={deleteText} onChangeText={setDeleteText} placeholder="ELIMINAR" placeholderTextColor={C.muted} autoCapitalize="characters" style={styles.input} accessibilityLabel={es ? "Escribe ELIMINAR para confirmar" : "Type ELIMINAR to confirm"} />
      </GlassModal>

      <GlassModal
        visible={confirmClear}
        onClose={() => setConfirmClear(false)}
        title={t("clearConfirmTitle")}
        footer={<><Button title={t("cancel")} variant="secondary" onPress={() => setConfirmClear(false)} style={styles.modalButton} /><Button title={t("clear")} variant="danger" onPress={async () => { setConfirmClear(false); await resetLocalData(); }} style={styles.modalButton} /></>}
      >
        <View style={styles.modalIcon}><Ionicons name="trash-outline" size={22} color={C.red} /></View>
        <Text style={styles.modalBody}>{t("clearConfirmBody")}</Text>
      </GlassModal>
    </Page>
  );
}

const styles = StyleSheet.create({
  profileCard: { gap: 8, backgroundColor: C.glassStrong, borderColor: C.outline }, label: { color: C.muted, fontSize: 12, fontWeight: "600", marginTop: 3 }, input: { minHeight: Touch.min, borderWidth: 1, borderColor: C.outline, borderRadius: 13, backgroundColor: C.glass, color: C.text, fontSize: 14, paddingHorizontal: 12 },
  fieldBlock: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 }, stepper: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: C.surface2, borderRadius: 99, padding: 4 }, stepButton: { width: Touch.min, height: Touch.min, alignItems: "center", justifyContent: "center" }, stepValue: { minWidth: 20, textAlign: "center", color: C.text, fontWeight: "700", fontSize: 15 },
  sectionBlock: { gap: 10 }, helper: { color: C.muted, fontSize: 12, lineHeight: 17, marginTop: -5 }, memberPicker: { flexDirection: "row", flexWrap: "wrap", gap: 7 }, memberChip: { minHeight: Touch.min }, innerCard: { gap: 10, backgroundColor: C.glass, borderColor: C.outline }, memberName: { color: C.text, fontWeight: "700", fontSize: 14 }, noAllergy: { color: C.muted, fontSize: 12, lineHeight: 18 }, chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 7 }, allergyChip: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: C.redTint, borderWidth: 1, borderColor: C.redBorder, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 7, minHeight: Touch.min }, allergyText: { color: C.text, fontSize: 12, fontWeight: "600" },
  addAllergyRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 }, allergyInput: { flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 0, minHeight: Touch.min, borderWidth: 1, borderColor: C.outline, backgroundColor: C.surface2, color: C.text, borderRadius: 13, paddingHorizontal: 11, fontSize: 14 }, smallAdd: { minHeight: Touch.min, paddingHorizontal: 11 }, preferenceChip: { alignSelf: "flex-start", minHeight: Touch.min }, languageRow: { flexDirection: "row", gap: 8 }, languageChip: { flex: 1, minHeight: Touch.min },
  serviceCard: { gap: 10, paddingVertical: 14 }, serviceRow: { flexDirection: "row", alignItems: "center", gap: 10 }, serviceDot: { width: 10, height: 10, borderRadius: 5 }, serviceText: { flex: 1 }, serviceName: { color: C.text, fontSize: 14, fontWeight: "700" }, serviceState: { color: C.muted, fontSize: 12, fontWeight: "600" },
  modalIcon: { width: 44, height: 44, borderRadius: 15, alignSelf: "center", backgroundColor: C.redTint, alignItems: "center", justifyContent: "center" }, modalBody: { color: C.textSecondary, fontSize: 14, lineHeight: 20, textAlign: "center" }, modalButton: { flex: 1, paddingHorizontal: 8 },
});
