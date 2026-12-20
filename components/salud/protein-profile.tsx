import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import type { Language } from "@/lib/salud/model";
import {
  AMINO_ACIDS,
  FOOD_AMINO_ACID_PROFILES,
  evaluateProteinQuality,
  REFERENCE_PATTERNS,
  nitrogenRowsForProfile,
  totalEssentialAminoAcids,
  knownAminoAcids,
  type AminoAcidProfile,
} from "@/lib/salud/protein-profile";
import type { NutrientProfile } from "@/lib/salud/data";
import { C, Radius, ToneTokens } from "@/lib/salud/theme";

/**
 * Fase 21.3.1 — «PERFIL DE AMINOÁCIDOS», «METABOLISMO DEL NITRÓGENO» y
 * «CALIDAD PROTEICA» dentro de la ficha nutricional. Todo dato ausente se
 * muestra como N/D; nunca se estima composición desde la proteína total.
 */
export function ProteinProfileSections({
  foodId,
  profile,
  language,
}: {
  foodId?: string | null;
  profile: NutrientProfile;
  language: Language;
}) {
  const es = language === "es";
  const aa: AminoAcidProfile | null = foodId ? FOOD_AMINO_ACID_PROFILES[foodId] ?? null : null;
  const known = knownAminoAcids(aa);
  const essentialTotal = totalEssentialAminoAcids(aa);
  const proteinG = aa?.proteinG ?? profile.proteinG;
  // Food-specific USDA conversion factor (rice 5.95, milk 6.38…) when sourced; else general 6.25.

    // Nitrogen rows on the profile's reference basis (per 100 g): protein / factor
  // is always an estimate; measured fractions and balance stay N/D without analytics.
  const nitrogenRows = nitrogenRowsForProfile(aa);
  const nitrogenRow = (id: (typeof nitrogenRows)[number]["id"]) => nitrogenRows.find((row) => row.id === id);
  const nitrogenLabels: Record<(typeof nitrogenRows)[number]["id"], string> = {
    "estimated-from-protein": es ? "Nitrógeno estimado desde la proteína (por 100 g)" : "Nitrogen estimated from protein (per 100 g)",
    "ingested-portion": es ? "Nitrógeno ingerido en una porción" : "Nitrogen ingested in a portion",
    "total-measured": es ? "Nitrógeno total medido" : "Total nitrogen measured",
    "non-protein": es ? "Nitrógeno no proteico" : "Non-protein nitrogen",
    faecal: es ? "Nitrógeno fecal" : "Faecal nitrogen",
    urinary: es ? "Nitrógeno urinario" : "Urinary nitrogen",
    "other-losses": es ? "Otras pérdidas" : "Other losses",
    balance: es ? "Balance nitrogenado (conceptual)" : "Nitrogen balance (conceptual)",
  };
  const quality = evaluateProteinQuality({ profile: aa, pattern: null, ilealDigestibility: null });
  const missingTone = ToneTokens.blue;

  return (
    <View style={styles.wrap}>
      <Text style={styles.sectionTitle}>{es ? "PERFIL DE AMINOÁCIDOS" : "AMINO ACID PROFILE"}</Text>
      <Text style={styles.note}>
        {es
          ? "20 aminoácidos (9 esenciales y 11 no esenciales o condicionalmente esenciales), en mg. Un valor ausente es N/D: no se estima a partir de la proteína total."
          : "20 amino acids (9 essential and 11 non-essential or conditionally essential), in mg. A missing value is N/D: it is not estimated from total protein."}
      </Text>
      {aa ? (
        <>
          <Text style={styles.source}>
            {es ? "Fuente" : "Source"}: {aa.aminoAcids[known[0] ?? "histidine"]?.sourceName ?? (es ? "Sin fuente registrada" : "No source recorded")}
            {aa.aminoAcids[known[0] ?? "histidine"]?.recordId ? ` · ${aa.aminoAcids[known[0] ?? "histidine"]?.recordId}` : ""}
            {aa.preparation ? ` · ${aa.preparation}` : ""}
            {` · ${es ? "proteína" : "protein"} ${proteinG ?? "N/D"}${proteinG != null ? " g" : ""}`}
          </Text>
          {profile.proteinG !== aa.proteinG ? (
            <Text style={styles.note}>
              {es
                ? `Proteína: ficha de nutrientes ${profile.proteinG ?? "N/D"}${profile.proteinG != null ? " g" : ""} / 100 g · perfil USDA ${aa.proteinG ?? "N/D"}${aa.proteinG != null ? " g" : ""} / 100 g. Son fuentes distintas y no se sobrescriben; los mg/g proteína usan la del perfil USDA.`
                : `Protein: nutrient card ${profile.proteinG ?? "N/D"}${profile.proteinG != null ? " g" : ""} / 100 g · USDA profile ${aa.proteinG ?? "N/D"}${aa.proteinG != null ? " g" : ""} / 100 g. They are separate sources and are not overwritten; mg/g protein uses the USDA profile.`}
            </Text>
          ) : null}
          <View style={styles.list}>
            {AMINO_ACIDS.map((meta) => {
              const entry = aa.aminoAcids[meta.id] ?? null;
              const has = !!entry && entry.amountMg !== null;
              return (
                <View key={meta.id} style={styles.row}>
                  <View style={styles.rowTop}>
                    <Text style={styles.label}>
                      {es ? meta.es : meta.en}
                      <Text style={styles.tag}>{meta.essential ? (es ? " · esencial" : " · essential") : es ? " · no esencial" : " · non-essential"}</Text>
                    </Text>
                    <Text style={[styles.value, !has && styles.valueMissing]}>
                      {has ? `${entry.amountMg} mg` : "N/D"}
                    </Text>
                  </View>
                  {has && entry ? (
                    <Text style={styles.meta}>
                      {entry.basis === "serving" ? (es ? "Por porción" : "Per serving") : entry.basis === "100ml" ? (es ? "Por 100 ml" : "Per 100 ml") : (es ? "Por 100 g" : "Per 100 g")}
                      {entry.preparation ? ` · ${entry.preparation}` : ""}
                      {` · ${entry.method}`}
                      {` · ${entry.verification}`}
                      {` · ${entry.sourceName ?? (es ? "Sin fuente" : "No source")}`}
                      {entry.accessedAt ? ` · ${es ? "Consultado" : "Accessed"}: ${entry.accessedAt}` : ""}
                      {entry.evidence ? ` · ${entry.evidence}` : ""}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
          <Text style={styles.note}>
            {es ? "Aminoácidos esenciales totales: " : "Total essential amino acids: "}
            {essentialTotal !== null ? `${essentialTotal} mg` : "N/D"}
          </Text>
        </>
      ) : (
        <View style={[styles.empty, { borderColor: missingTone.border, backgroundColor: missingTone.tint }]}>
          <Ionicons name="information-circle-outline" size={14} color={missingTone.color} />
          <Text style={styles.emptyText}>
            {es
              ? "Sin perfil de aminoácidos con fuente para este alimento. N/D."
              : "No sourced amino acid profile for this food. N/D."}
          </Text>
        </View>
      )}

      <Text style={styles.sectionTitle}>{es ? "METABOLISMO DEL NITRÓGENO" : "NITROGEN METABOLISM"}</Text>
      <View style={styles.list}>
          {nitrogenRows.map((row) => (
            <View key={row.id} style={styles.row}>
              <View style={styles.rowTop}>
                <Text style={styles.label}>{nitrogenLabels[row.id]}</Text>
                <Text style={[styles.value, row.nitrogenMg === null && styles.valueMissing]}>
                  {row.nitrogenMg !== null ? `${row.nitrogenMg} mg` : "N/D"}
                </Text>
              </View>
              <Text style={styles.meta}>
                {row.type === "measured"
                  ? es ? "Tipo: medido" : "Type: measured"
                  : row.type === "estimated"
                    ? es ? "Tipo: estimado, no medido" : "Type: estimated, not measured"
                    : es ? "Tipo: no disponible" : "Type: unavailable"}
                {row.sourceName ? ` · ${row.sourceName}` : ""}
                {row.note ? ` · ${row.note}` : ""}
                {row.accessedAt ? ` · ${es ? "Consultado" : "Accessed"}: ${row.accessedAt}` : ""}
              </Text>
            </View>
          ))}
        </View>
        <Text style={styles.note}>
          {es
            ? "Proteína / factor (6,25 general o el factor USDA del alimento) es una estimación, no una medición. El nitrógeno ingerido no es nitrógeno producido por el organismo. Sin mediciones de nitrógeno total y de excreciones, esas filas y el balance son N/D."
            : "Protein / factor (general 6.25 or the food's USDA factor) is an estimate, not a measurement. Ingested nitrogen is not nitrogen produced by the body. Without total-nitrogen and excretion measurements those rows and the balance are N/D."}
        </Text>
        {nitrogenRow("ingested-portion")?.nitrogenMg === null ? (
          <Text style={styles.note}>
            {es
              ? "Nitrógeno ingerido en una porción: N/D porque la ficha no define una porción en gramos."
              : "Nitrogen ingested in a portion: N/D because the profile defines no portion in grams."}
          </Text>
        ) : null}

      <Text style={styles.sectionTitle}>{es ? "CALIDAD PROTEICA" : "PROTEIN QUALITY"}</Text>
      <View style={styles.list}>
        <View style={styles.row}>
          <View style={styles.rowTop}>
            <Text style={styles.label}>{es ? "Aminoácido limitante" : "Limiting amino acid"}</Text>
            <Text style={[styles.value, styles.valueMissing]}>{quality.limiting ? (es ? AMINO_ACIDS.find((a) => a.id === quality.limiting?.aminoAcid)?.es : AMINO_ACIDS.find((a) => a.id === quality.limiting?.aminoAcid)?.en) : "N/D"}</Text>
          </View>
          <Text style={styles.meta}>
            {es ? "Solo se calcula con patrón de referencia y los 9 aminoácidos esenciales." : "Only calculated with a reference pattern and all 9 essential amino acids."}
          </Text>
        </View>
        <View style={styles.row}>
          <View style={styles.rowTop}>
            <Text style={styles.label}>{es ? "Valor biológico (VB)" : "Biological value (BV)"}</Text>
            <Text style={[styles.value, quality.biologicalValue.valuePercent === null && styles.valueMissing]}>
              {quality.biologicalValue.valuePercent !== null
                ? `${quality.biologicalValue.valuePercent} %`
                : "N/D"}
            </Text>
          </View>
          <Text style={styles.meta}>
            {quality.biologicalValue.valuePercent !== null
              ? `${es ? "Medido" : "Measured"}${quality.biologicalValue.sourceName ? ` · ${quality.biologicalValue.sourceName}` : ""} · ${es ? "VB = nitrógeno retenido / absorbido × 100" : "BV = retained / absorbed nitrogen × 100"}`
              : es
                ? "Requiere nitrógeno ingerido, fecal y urinario medidos en un estudio con fuente. No se estima desde la proteína ni desde el DIAAS."
                : "Requires measured ingested, faecal and urinary nitrogen from a sourced study. Not estimated from protein content or DIAAS."}
          </Text>
        </View>
        <View style={styles.row}>
          <View style={styles.rowTop}>
            <Text style={styles.label}>{es ? "Digestibilidad ileal por aminoácido" : "Per-amino-acid ileal digestibility"}</Text>
            <Text style={[styles.value, styles.valueMissing]}>N/D</Text>
          </View>
          <Text style={styles.meta}>
            {es
              ? `Sin medición de digestibilidad en la fuente. Patrones de referencia verificados cargados: ${REFERENCE_PATTERNS.length}.`
              : `No digestibility measurement in the source. Verified reference patterns loaded: ${REFERENCE_PATTERNS.length}.`}
          </Text>
        </View>
        <View style={styles.row}>
          <View style={styles.rowTop}>
            <Text style={styles.label}>PDCAAS</Text>
            <Text style={[styles.value, styles.valueMissing]}>N/D</Text>
          </View>
          <Text style={styles.meta}>{es ? "Requiere digestibilidad; no calculado." : "Requires digestibility; not calculated."}</Text>
        </View>
        <View style={styles.row}>
          <View style={styles.rowTop}>
            <Text style={styles.label}>DIAAS</Text>
            <Text style={[styles.value, styles.valueMissing]}>{quality.diaas !== null ? quality.diaas.toFixed(2) : "N/D"}</Text>
          </View>
          <Text style={styles.meta}>
            {es
              ? "Requiere digestibilidad ileal por aminoácido y patrón de referencia. Nunca incrementa la proteína declarada."
              : "Requires per-amino-acid ileal digestibility and a reference pattern. Never increases declared protein."}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginTop: 12, borderTopWidth: 1, borderTopColor: C.outline, paddingTop: 12 },
  sectionTitle: { color: C.textSecondary, fontSize: 12, fontWeight: "800", letterSpacing: 1.2, marginTop: 6 },
  list: { gap: 6 },
  row: { backgroundColor: C.specularSoft, borderWidth: 1, borderColor: C.outline, borderRadius: Radius.md, paddingVertical: 9, paddingHorizontal: 12, gap: 4 },
  rowTop: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 10 },
  label: { color: C.textSecondary, fontSize: 14, fontWeight: "600", flex: 1 },
  tag: { color: C.muted, fontSize: 12, fontWeight: "500" },
  value: { color: C.text, fontSize: 15, fontWeight: "800" },
  valueMissing: { color: C.muted, fontWeight: "600" },
  meta: { color: C.muted, fontSize: 12, lineHeight: 16 },
  note: { color: C.muted, fontSize: 12, lineHeight: 18 },
  source: { color: C.muted, fontSize: 12, lineHeight: 16 },
  empty: { flexDirection: "row", alignItems: "flex-start", gap: 6, borderWidth: 1, borderRadius: Radius.md, padding: 10 },
  emptyText: { color: C.textSecondary, fontSize: 12, lineHeight: 18, flex: 1 },
});
