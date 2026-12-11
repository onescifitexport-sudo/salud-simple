import { StyleSheet, Text, View } from "react-native";

import { C } from "@/components/salud/ui";
import type { NutrientProfile } from "@/lib/salud/data";
import {
  NUTRIENT_FIELDS,
  formatNutrientValue,
  hasAnyNutrientValue,
  profileHasVerifiableSource,
  type NutrientField,
} from "@/lib/salud/nutrition";
import type { Language } from "@/lib/salud/model";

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
 * Renders a nutrient profile exactly as stored: numeric values only when a
 * verifiable source backs them, otherwise an explicit unavailable state.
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

  const hasValues = hasAnyNutrientValue(profile);
  const verifiable = profileHasVerifiableSource(profile);

  return (
    <View style={styles.container}>
      <Text style={styles.basis}>{basisLabel(profile, language)}</Text>
      {hasValues && verifiable ? (
        <View style={styles.grid}>
          {NUTRIENT_FIELDS.map(({ field, unit }) => (
            <View key={field} style={styles.cell}>
              <Text style={styles.cellValue}>{formatNutrientValue(profile[field], unit)}</Text>
              <Text style={styles.cellLabel}>{FIELD_LABELS[field][language]}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.note}>
          {language === "es"
            ? "Valores no disponibles: aún no hay datos verificados con fuente para este alimento. Consulta la etiqueta del empaque."
            : "Values unavailable: no source-verified data for this food yet. Check the package label."}
        </Text>
      )}
      {profile.preparation ? (
        <Text style={styles.note}>
          {language === "es" ? "Preparación: " : "Preparation: "}
          {profile.preparation}
        </Text>
      ) : null}
      {profile.notes ? <Text style={styles.note}>{profile.notes}</Text> : null}
      {verifiable ? (
        <Text style={styles.source}>
          {language === "es" ? "Fuente: " : "Source: "}
          {profile.sourceName} · {profile.sourceId}
          {profile.accessedAt ? ` · ${profile.accessedAt}` : ""}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  basis: { color: C.blue, fontSize: 11, fontWeight: "800", letterSpacing: 0.4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cell: {
    minWidth: "30%",
    flexGrow: 1,
    backgroundColor: "rgba(255,255,255,0.035)",
    borderWidth: 1,
    borderColor: C.outline,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 2,
  },
  cellValue: { color: C.text, fontSize: 14, fontWeight: "800" },
  cellLabel: { color: C.muted, fontSize: 10 },
  note: { color: C.muted, fontSize: 11, lineHeight: 17 },
  source: { color: C.muted, fontSize: 10 },
});
