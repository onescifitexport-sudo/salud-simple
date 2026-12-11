import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useSalud } from "@/components/salud/provider";
import { BrandHeader, Button, C, Card, Notice, Page, PageTitle } from "@/components/salud/ui";
import { describeAllergyConflicts } from "@/lib/salud/allergy-utils";

export default function ScannerScreen() {
  const router = useRouter();
  const { state, t, addToList } = useSalud();
  const [showResult, setShowResult] = useState(false);
  const [added, setAdded] = useState(false);
  const [blockedMessage, setBlockedMessage] = useState("");
  return (
    <Page>
      <BrandHeader onBack={() => router.back()} />
      <PageTitle title={t("scanner")} eyebrow={t("demoBadge")} subtitle={t("scannerDemo")} />
      <Notice body={t("scannerDemo")} tone="yellow" icon="scan-outline" />
      <View style={styles.scanFrame}><View style={styles.scanIcon}><Ionicons name="barcode-outline" size={42} color={C.blue} /></View><Text style={styles.frameTitle}>{state.language === "es" ? "Tu etiqueta, más clara" : "A clearer look at a label"}</Text><Text style={styles.frameBody}>{state.language === "es" ? "En la versión conectada, aquí podrás revisar un alimento." : "In a connected version, you could review a food here."}</Text><Button title={t("scanButton")} icon="eye-outline" variant="secondary" onPress={() => { setShowResult(true); setAdded(false); }} /></View>
      {showResult ? <Card style={styles.resultCard}><View style={styles.resultTitleRow}><View style={styles.yogurtIcon}><Text style={{ fontSize: 24 }}>🥣</Text></View><View style={{ flex: 1 }}><Text style={styles.resultTitle}>{t("foodDetailTitle")}</Text><Text style={styles.resultSubtitle}>{t("sampleOnly")}</Text></View><Ionicons name="help-circle-outline" color={C.yellow} size={18} /></View><Text style={styles.resultBody}>{t("scanResult")}</Text><Notice body={t("allergyWarning")} tone="red" icon="warning-outline" />{blockedMessage ? <Notice body={blockedMessage} tone="red" icon="warning-outline" /> : null}<Button title={added ? t("addedIngredients") : state.language === "es" ? "Añadir a mi lista" : "Add to my list"} icon="add" onPress={() => { const result = addToList([{ name: "Yogur natural", category: "dairy", quantity: 1, source: "manual" }]); if (result.blocked.length > 0) { setBlockedMessage(state.language === "es" ? `No se agregó porque coincide con una alergia declarada (${describeAllergyConflicts(result.blocked.flatMap((e) => e.conflicts))}).` : `Not added because it matches a declared allergy (${describeAllergyConflicts(result.blocked.flatMap((e) => e.conflicts))}).`); return; } setBlockedMessage(""); setAdded(true); }} /><Pressable onPress={() => router.push({ pathname: "/food-detail", params: { id: "greek-yogurt" } })} style={styles.detailLink}><Text style={styles.detailLinkText}>{t("viewDetail")}</Text><Ionicons name="arrow-forward" size={15} color={C.green} /></Pressable></Card> : null}
      <Card style={styles.safetyCard}><Ionicons name="shield-checkmark-outline" color={C.green} size={20} /><Text style={styles.safetyText}>{state.language === "es" ? "Una alerta automática nunca sustituye la revisión de la etiqueta física del fabricante." : "An automated flag never replaces checking the manufacturer's physical label."}</Text></Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  scanFrame: { minHeight: 280, borderWidth: 1, borderStyle: "dashed", borderColor: "#3D6473", borderRadius: 24, backgroundColor: "rgba(17, 22, 30, 0.68)", alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }, scanIcon: { width: 76, height: 76, borderRadius: 24, backgroundColor: "rgba(34, 49, 63, 0.62)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(180,195,220,0.18)" }, frameTitle: { color: C.text, fontSize: 17, fontWeight: "700", textAlign: "center" }, frameBody: { color: C.muted, fontSize: 12, lineHeight: 18, textAlign: "center", maxWidth: 260 }, resultCard: { gap: 12 }, resultTitleRow: { flexDirection: "row", alignItems: "center", gap: 11 }, yogurtIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: C.surface2, alignItems: "center", justifyContent: "center" }, resultTitle: { color: C.text, fontSize: 14, fontWeight: "700" }, resultSubtitle: { color: C.yellow, fontSize: 10, marginTop: 3 }, resultBody: { color: C.muted, fontSize: 12, lineHeight: 18 }, detailLink: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 4 }, detailLinkText: { color: C.green, fontSize: 12, fontWeight: "700" }, safetyCard: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 14 }, safetyText: { flex: 1, color: C.muted, fontSize: 11, lineHeight: 17 },
});
