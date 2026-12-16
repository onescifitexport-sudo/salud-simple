import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { C, ToneTokens, type Tone } from "@/components/salud/ui";
import type { NutrientProfile } from "@/lib/salud/data";
import {
  NUTRIENT_FIELDS,
  formatNutrientValue,
  hasAnyNutrientValue,
  type NutrientField,
} from "@/lib/salud/nutrition";
import type { Language } from "@/lib/salud/model";
import { classifyNutrientOrigin, type NutrientOrigin } from "@/lib/salud/sources";

const FIELD_LABELS: Record<NutrientField, { es: string; en: string }> = {
  energyKcal: { es: "Energía", en: "Energy" },
  proteinG: { es: "Proteína", en: "Protein" },
  carbohydratesG: { es: "Carbohidratos", en: "Carbohydrates" },
  sugarsG: { es: "Azúcares", en: "Sugars" },
  fatG: { es: "Grasa total", en: "Total fat" },
  saturatedFatG: { es: "Grasa saturada", en: "Saturated fat" },
  fiberG: { es: "Fibra", en: "Fiber" },
  sodiumMg: { es: "Sodio", en: "Sodium" },
};

const ORIGIN_META: Record<NutrientOrigin, { es: string; en: string; tone: Tone; icon: keyof typeof Ionicons.glyphMap }> = {
  "official-source": { es: "Fuente oficial", en: "Official source", tone: "lime", icon: "shield-checkmark-outline" },
  "commercial-label": { es: "Etiqueta comercial", en: "Commercial label", tone: "blue", icon: "pricetag-outline" },
  "user-entered": { es: "Dato del usuario", en: "User-entered", tone: "yellow", icon: "create-outline" },
  "estimated-conversion": { es: "Conversión estimada", en: "Estimated conversion", tone: "yellow", icon: "calculator-outline" },
  unavailable: { es: "No disponible", en: "Unavailable", tone: "neutral", icon: "help-circle-outline" },
};

function basisLabel(profile: NutrientProfile, language: Language): string {
  if (profile.basis === "serving") {
    return profile.servingSizeGrams !== null
      ? language === "es"
        ? `Por porción (${profile.servingSizeGrams} g)`
        : `Per serving (${profile.servingSizeGrams} g)`
      : language === "es"
        ? "Por porción"
        : "Per serving";
  }
  const amount = profile.basis === "100g" ? "100 g" : "100 ml";
  return language === "es" ? `Por ${amount}` : `Per ${amount}`;
}

/**
 * One row per nutrient with name, value, unit, reference basis, source,
 * access date and verification status. A missing value is always "N/D":
 * nothing is inferred or invented. Status is conveyed by icon + label,
 * never by color alone.
 */
export function NutrientProfileView({
  profile,
  language,
  profiles,
}: {
  profile: NutrientProfile | null;
  language: Language;
  /** When given, every basis profile (100 g / serving…) is rendered in order. */
  profiles?: NutrientProfile[] | null;
}) {
  if (profiles && profiles.length > 0) {
    return (
      <View style={{ gap: 16 }}>
        {profiles.map((entry) => (
          <NutrientProfileView key={entry.basis} profile={entry} language={language} />
        ))}
      </View>
    );
  }
  if (!profile) {
    return (
      <Text style={styles.note}>
        {language === "es"
          ? "Sin ficha nutricional registrada para este alimento."
          : "No nutrient profile recorded for this food."}
      </Text>
    );
  }

  const origin = classifyNutrientOrigin(profile);
  const meta = ORIGIN_META[origin];
  const tokens = ToneTokens[meta.tone];
  const hasValues = hasAnyNutrientValue(profile);
  const basis = basisLabel(profile, language);
  const sourceLabel =
    origin === "unavailable" || !profile.sourceName
      ? language === "es"
        ? "Sin fuente registrada"
        : "No source recorded"
      : profile.sourceName;
  const accessedLabel = profile.accessedAt
    ? language === "es"
      ? `Consultado: ${profile.accessedAt}`
      : `Accessed: ${profile.accessedAt}`
    : language === "es"
      ? "Fecha de consulta: N/D"
      : "Access date: N/D";

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.basis}>{basis}</Text>
        <View style={[styles.originChip, { borderColor: tokens.border, backgroundColor: tokens.tint }]}>
          <Ionicons name={meta.icon} size={13} color={tokens.color} />
          <Text style={styles.originText}>{meta[language]}</Text>
        </View>
      </View>
      <Text style={styles.source}>
        {language === "es" ? "Fuente" : "Source"}: {sourceLabel} {profile.sourceId ? `· ${profile.sourceId}` : ""} · {accessedLabel}
      </Text>
      {!hasValues ? (
        <Text style={styles.note}>
          {language === "es"
            ? "Valores no disponibles: aún no hay datos con fuente para este alimento. Consulta la etiqueta del empaque."
            : "Values unavailable: no sourced data for this food yet. Check the package label."}
        </Text>
      ) : null}
      <View style={styles.list}>
        {NUTRIENT_FIELDS.map(({ field, unit }) => {
          const value = profile[field];
          const hasValue = value !== null && value !== undefined;
          const fieldOrigin: NutrientOrigin = hasValue ? origin : "unavailable";
          const fieldMeta = ORIGIN_META[fieldOrigin];
          const fieldTokens = ToneTokens[fieldMeta.tone];
          return (
            <View key={field} style={styles.row}>
              <View style={styles.rowTop}>
                <Text style={styles.cellLabel}>{FIELD_LABELS[field][language]}</Text>
                <Text style={[styles.cellValue, !hasValue && styles.cellValueMissing]}>
                  {hasValue ? formatNutrientValue(value, unit) : "N/D"}
                </Text>
              </View>
              <View style={styles.rowMeta}>
                <Ionicons name={fieldMeta.icon} size={12} color={fieldTokens.color} />
                <Text style={styles.cellMeta} numberOfLines={2}>
                  {basis} · {fieldMeta[language]} · {hasValue ? sourceLabel : language === "es" ? "Sin dato" : "No data"}
                  {hasValue ? ` · ${accessedLabel}` : ""}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
      {profile.preparation ? (
        <Text style={styles.note}>
          {language === "es" ? "Preparación: " : "Preparation: "}
          {profile.preparation}
        </Text>
      ) : null}
      {profile.notes ? <Text style={styles.note}>{profile.notes}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 6 },
  basis: { color: C.blue, fontSize: 12, fontWeight: "800", letterSpacing: 0.4 },
  originChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  originText: { color: C.text, fontSize: 11, fontWeight: "700" },
  list: { gap: 6 },
  row: {
    backgroundColor: C.specularSoft,
    borderWidth: 1,
    borderColor: C.outline,
    borderRadius: 14,
    paddingVertical: 9,
    paddingHorizontal: 12,
    gap: 4,
  },
  rowTop: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 10 },
  rowMeta: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  cellValue: { color: C.text, fontSize: 15, fontWeight: "800" },
  cellValueMissing: { color: C.muted, fontWeight: "600" },
  cellLabel: { color: C.textSecondary, fontSize: 13, fontWeight: "600" },
  cellMeta: { color: C.muted, fontSize: 11, lineHeight: 16, flex: 1 },
  note: { color: C.muted, fontSize: 12, lineHeight: 18 },
  source: { color: C.muted, fontSize: 11, lineHeight: 16 },
});
