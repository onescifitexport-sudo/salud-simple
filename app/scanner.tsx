import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useSalud } from "@/components/salud/provider";
import { NutrientProfileView } from "@/components/salud/nutrition-profile";
import { BrandHeader, Button, C, Card, Notice, Page, PageTitle, StateMessage, Touch } from "@/components/salud/ui";
import { describeAllergyConflicts, findAllergyConflicts } from "@/lib/salud/allergy-utils";
import { FOOD_NUTRITION, FOODS } from "@/lib/salud/data";
import { normalizeFoodName } from "@/lib/salud/model";
import { getFoodNutrition, getPrimaryProfile } from "@/lib/salud/nutrition";
import { evaluateProductSafety, isValidBarcode, offApiUrl, offProductToScanned, type ScannedProduct } from "@/lib/salud/scanner-utils";
import { hasAiConsent, memberIsVegetarian } from "@/lib/salud/family-utils";
import { trpc } from "@/lib/trpc";

type LookupError = "invalid" | "not-found" | "offline" | null;

export default function ScannerScreen() {
  const router = useRouter();
  const { state, t, addToList, upsertPantryItem } = useSalud();
  const labelConsent = hasAiConsent(state.profile, "labelReading");
  const analyzeLabel = trpc.ai.analyzeLabel.useMutation();
  const recordOffAck = trpc.privacy.recordConsent.useMutation();
  const [labelBusy, setLabelBusy] = useState(false);
  const [labelResult, setLabelResult] = useState<{ verdict: string; summary: string; declaredAllergens: string[] } | null>(null);
  const requestLabelAnalysis = async (input: { text?: string; imageBase64?: string }) => {
    if (!labelConsent || labelBusy) return;
    setLabelBusy(true);
    try {
      const result = await analyzeLabel.mutateAsync({
        language: state.language,
        consentGranted: true,
        // Allergy protection always covers every member, regardless of the
        // family-context toggle.
        members: state.profile.members.map((m) => ({ name: m.name, allergies: m.allergies, isVegetarian: memberIsVegetarian(m) })),
        text: input.text,
        imageBase64: input.imageBase64,
        imageMimeType: input.imageBase64 ? "image/jpeg" : undefined,
      });
      setLabelResult(result.available && result.analysis
        ? { verdict: result.verdict, summary: result.analysis.summary, declaredAllergens: result.analysis.declaredAllergens }
        : { verdict: "unknown", summary: "", declaredAllergens: [] });
    } catch {
      setLabelResult({ verdict: "unknown", summary: "", declaredAllergens: [] });
    } finally {
      setLabelBusy(false);
    }
  };
  const es = state.language === "es";
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [manualName, setManualName] = useState("");
  const [loading, setLoading] = useState(false);
  const [product, setProduct] = useState<ScannedProduct | null>(null);
  const [error, setError] = useState<LookupError>(null);
  const [added, setAdded] = useState(false);
  const [blockedMessage, setBlockedMessage] = useState("");
  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const cameraRef = useRef<CameraView | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoNotice, setPhotoNotice] = useState(false);
  const [offAcknowledged, setOffAcknowledged] = useState(false);
  // Label photo -> Gemini vision. The photo goes only to our server, only
  // with the labelReading consent; the verdict is still computed server-side.
  const analyzeLabelPhoto = async () => {
    if (!labelConsent || photoBusy || !cameraRef.current) return;
    setPhotoBusy(true);
    try {
      // P4: only a centered crop of the label is sent, downscaled to 1024 px.
      // The rest of the camera frame (people, kitchen, documents) is discarded.
      const shot = await cameraRef.current.takePictureAsync({ base64: false, quality: 0.7 });
      if (shot?.uri) {
        const width = Math.round(shot.width * 0.8);
        const height = Math.round(shot.height * 0.6);
        const cropped = await manipulateAsync(
          shot.uri,
          [
            { crop: { originX: Math.round((shot.width - width) / 2), originY: Math.round((shot.height - height) / 2), width, height } },
            { resize: { width: Math.min(1024, width) } },
          ],
          { compress: 0.6, format: SaveFormat.JPEG, base64: true },
        );
        if (cropped.base64) await requestLabelAnalysis({ imageBase64: cropped.base64 });
      }
    } catch {
      setLabelResult({ verdict: "unknown", summary: "", declaredAllergens: [] });
    } finally {
      setPhotoBusy(false);
    }
  };

  const lookup = async (rawCode: string) => {
    if (!offAcknowledged) return false;
    const code = rawCode.replace(/\D/g, "");
    if (!isValidBarcode(code)) { setError("invalid"); setProduct(null); return false; }
    setLoading(true); setError(null); setAdded(false); setBlockedMessage("");
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(offApiUrl(code), { signal: controller.signal, headers: { Accept: "application/json" } });
      clearTimeout(timer);
      if (!res.ok) throw new Error("http");
      const json = (await res.json()) as { status?: number; product?: Parameters<typeof offProductToScanned>[0] };
      if (json.status === 0 || !json.product) { setError("not-found"); setProduct(null); return false; }
      setProduct(offProductToScanned(json.product, code, new Date().toISOString().slice(0, 10)));
      return true;
    } catch {
      setError("offline"); setProduct(null); return false;
    } finally { setLoading(false); }
  };

  const onBarcodeScanned = (result: BarcodeScanningResult) => {
    const now = Date.now();
    if (lastScanRef.current.code === result.data && now - lastScanRef.current.at < 3000) return;
    lastScanRef.current = { code: result.data, at: now };
    setScanning(false);
    void lookup(result.data);
  };

  const safety = product ? evaluateProductSafety(product, state.profile.members) : null;
  const displayName = product?.name || (es ? "Producto sin nombre registrado" : "Unnamed product");
  const localMatch = product ? FOODS.find((food) => {
    const hay = normalizeFoodName(`${food.title} ${food.titleEn}`);
    const needle = normalizeFoodName(product.name ?? "");
    return needle.length >= 4 && (hay.includes(needle) || needle.includes(hay.split(" ")[0] ?? ""));
  }) : undefined;
  const localProfile = localMatch ? getPrimaryProfile(getFoodNutrition(FOOD_NUTRITION, localMatch.id)) : null;

  const addProduct = () => {
    if (!product || safety?.verdict === "blocked") return;
    const result = addToList([{ name: product.name ?? product.barcode, category: "other", quantity: 1, source: "manual" }]);
    if (result.blocked.length > 0) {
      setBlockedMessage(es ? `No se agregó porque coincide con una alergia declarada (${describeAllergyConflicts(result.blocked.flatMap((e) => e.conflicts))}).` : `Not added because it matches a declared allergy (${describeAllergyConflicts(result.blocked.flatMap((e) => e.conflicts))}).`);
      return;
    }
    setBlockedMessage(""); setAdded(true);
  };

  const storeInPantry = () => {
    if (!product || safety?.verdict === "blocked") return;
    const name = product.name || product.brand || product.barcode;
    const conflicts = findAllergyConflicts(name, state.profile.members);
    if (conflicts.length > 0) {
      setBlockedMessage(es ? `No se guardó en la despensa: alergia declarada (${describeAllergyConflicts(conflicts)}).` : `Not stored in the pantry: declared allergy (${describeAllergyConflicts(conflicts)}).`);
      return;
    }
    upsertPantryItem({ name, quantity: 1, unit: "", category: "other", expiresOn: null, addedOn: new Date().toISOString().slice(0, 10) });
    setBlockedMessage(""); setAdded(true);
  };

  const addManualName = () => {
    const name = manualName.trim();
    if (!name) return;
    const result = addToList([{ name, category: "other", quantity: 1, source: "manual" }]);
    if (result.blocked.length > 0) {
      setBlockedMessage(es ? `No se agregó por alergia (${describeAllergyConflicts(result.blocked.flatMap((e) => e.conflicts))}).` : `Not added due to allergy (${describeAllergyConflicts(result.blocked.flatMap((e) => e.conflicts))}).`);
    } else { setBlockedMessage(""); setAdded(true); }
  };

  return (
    <Page>
      <BrandHeader onBack={() => router.back()} />
      <PageTitle title={t("scanner")} eyebrow={es ? "Cámara + código de barras" : "Camera + barcode"} subtitle={es ? "Escanea un producto y revisa su información y compatibilidad familiar antes de comprarlo." : "Scan a product and review its information and family compatibility before buying."} />

      {!offAcknowledged ? (
        <Card>
          <Notice body={es ? "Antes de consultar: al buscar un código, Salud Simple envía el código de barras a Open Food Facts (openfoodfacts.org), un servicio externo. No se envía tu perfil, alergias, diario ni datos de tu familia. El resultado se muestra solo si el servicio responde." : "Before you look up a barcode, Salud Simple sends only the barcode to Open Food Facts (openfoodfacts.org), an external service. Your profile, allergies, diary and family data are not sent. Results are shown only if the service answers."} tone="blue" icon="information-circle-outline" />
          <Button title={es ? "Entendido, continuar" : "Got it, continue"} icon="checkmark-outline" onPress={() => { setOffAcknowledged(true); void recordOffAck.mutateAsync({ purpose: "offLookup", version: 1, granted: true }).catch(() => undefined); }} />
        </Card>
      ) : null}
      {offAcknowledged && scanning && permission?.granted ? (
        <View style={styles.cameraBox}>
          <CameraView ref={cameraRef} style={styles.camera} barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e", "code128"] }} onBarcodeScanned={onBarcodeScanned} />
          <Text style={styles.cameraHint}>{es ? "Apunta al código de barras del producto" : "Point at the product barcode"}</Text>
          <Button title={es ? "Detener escáner" : "Stop scanner"} icon="stop-outline" variant="secondary" onPress={() => setScanning(false)} />
          {labelConsent && !photoNotice ? <Button title={es ? "Foto de la etiqueta (IA)" : "Label photo (AI)"} icon="camera-outline" variant="secondary" onPress={() => setPhotoNotice(true)} /> : null}
          {labelConsent && photoNotice ? (
            <View>
              <Notice body={es ? "Aviso: para leer la etiqueta se recorta solo la zona central de la foto, se reduce a 1024 px y se envía a la IA. Lo que quede fuera del recorte no se envía. Evita enfocar personas u otros documentos." : "Notice: to read the label, only the center of the photo is cropped, resized to 1024 px and sent to AI. Anything outside the crop is not sent. Avoid framing people or other documents."} tone="yellow" icon="camera-outline" />
              <Button title={photoBusy ? (es ? "Analizando foto…" : "Analyzing photo…") : (es ? "Aceptar y tomar foto" : "Accept and take photo")} icon="camera-outline" variant="secondary" onPress={() => { setPhotoNotice(false); void analyzeLabelPhoto(); }} />
              <Button title={es ? "Cancelar" : "Cancel"} variant="ghost" onPress={() => setPhotoNotice(false)} />
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.scanFrame}>
          <View style={styles.scanIcon}><Ionicons name="barcode-outline" size={42} color={C.blue} /></View>
          <Text style={styles.frameTitle}>{es ? "Escaneo de códigos" : "Barcode scanning"}</Text>
          <Text style={styles.frameBody}>{es ? "La cámara lee el código y busca el producto. Si no hay cámara o conexión, puedes escribir el código o el nombre manualmente." : "The camera reads the code and looks up the product. Without camera or connection, type the code or name manually."}</Text>
          {permission && !permission.granted ? <Button title={es ? "Permitir cámara" : "Allow camera"} icon="camera-outline" variant="secondary" onPress={() => void requestPermission()} /> : null}
          <Button title={scanning ? (es ? "Detener" : "Stop") : (es ? "Activar cámara y escanear" : "Start camera and scan")} icon="barcode-outline" onPress={() => setScanning((v) => !v)} />
        </View>
      )}
      {permission && !permission.granted ? <Notice body={es ? "Sin permiso de cámara el escáner fotográfico no funciona; la entrada manual sigue disponible." : "Without camera permission the camera scanner is off; manual entry still works."} tone="yellow" icon="camera-outline" /> : null}

      <Card style={styles.resultCard}>
        <Text style={styles.sectionLabel}>{es ? "Entrada manual" : "Manual entry"}</Text>
        <View style={styles.inlineRow}>
          <TextInput value={manualCode} onChangeText={setManualCode} keyboardType="number-pad" placeholder={es ? "Código de barras" : "Barcode"} placeholderTextColor={C.muted} style={styles.input} accessibilityLabel={es ? "Código de barras" : "Barcode"} />
          <Button title={es ? "Buscar" : "Look up"} icon="search-outline" variant="secondary" onPress={() => { setScanning(false); void lookup(manualCode); }} style={styles.smallButton} />
        </View>
        <View style={styles.inlineRow}>
          <TextInput value={manualName} onChangeText={setManualName} placeholder={es ? "O escribe el nombre del producto" : "Or type the product name"} placeholderTextColor={C.muted} style={styles.input} accessibilityLabel={es ? "Nombre del producto" : "Product name"} />
          <Button title={t("add")} icon="add" variant="secondary" onPress={addManualName} style={styles.smallButton} />
        </View>
      </Card>

      {loading ? <StateMessage state="loading" body={es ? "Consultando Open Food Facts…" : "Querying Open Food Facts…"} /> : null}
      {error === "invalid" ? <Notice body={es ? "Código no válido: revisa los dígitos o la etiqueta (EAN-8, UPC o EAN-13)." : "Invalid code: check the digits on the label (EAN-8, UPC or EAN-13)."} tone="red" icon="alert-circle-outline" /> : null}
      {error === "not-found" ? <Notice body={es ? "Producto no encontrado en Open Food Facts. No se inventaron datos: escríbelo manualmente arriba si quieres agregarlo." : "Product not found in Open Food Facts. No data was invented: type it manually above to add it."} tone="yellow" icon="help-circle-outline" /> : null}
      {error === "offline" ? <Notice body={es ? "Sin conexión o la consulta falló. Puedes agregar el producto por nombre mientras tanto." : "Offline or the lookup failed. You can add the product by name meanwhile."} tone="yellow" icon="cloud-offline-outline" /> : null}

      {product ? (
        <Card style={styles.resultCard}>
          <View style={styles.resultTitleRow}>
            {product.imageUrl ? <Image source={{ uri: product.imageUrl }} style={styles.photo} accessibilityLabel={displayName} /> : <View style={styles.yogurtIcon}><Ionicons name="cube-outline" size={22} color={C.muted} /></View>}
            <View style={{ flex: 1 }}>
              <Text style={styles.resultTitle}>{displayName}</Text>
              <Text style={styles.resultSubtitle}>{product.brand ?? "—"} · {product.barcode}</Text>
            </View>
          </View>

          <Text style={styles.label}>{es ? "Ingredientes" : "Ingredients"}</Text>
          <Text style={styles.resultBody}>{product.ingredientsText ?? (es ? "N/D — no registrados." : "N/D — not recorded.")}</Text>

          <Text style={styles.label}>{es ? "Alérgenos declarados" : "Declared allergens"}</Text>
          <Text style={styles.resultBody}>{product.allergenInfoDeclared ? (product.allergens.length ? product.allergens.join(", ") : es ? "Ninguno declarado." : "None declared.") : (es ? "N/D — la fuente no declara el campo de alérgenos." : "N/D — the source does not declare the allergens field.")}</Text>
          {product.traces.length ? <Text style={styles.resultBody}>{es ? `Trazas posibles: ${product.traces.join(", ")}` : `Possible traces: ${product.traces.join(", ")}`}</Text> : null}

          {safety?.verdict === "blocked" ? <Notice body={es ? `No compatible: coincide con alergia de ${describeAllergyConflicts(safety.conflicts)}.` : `Not compatible: it matches an allergy of ${describeAllergyConflicts(safety.conflicts)}.`} tone="red" icon="warning-outline" /> : null}
          {safety?.verdict === "unknown" ? <Notice body={es ? "Información incompleta: no se puede confirmar que sea compatible. Revisa la etiqueta física antes de consumirlo." : "Incomplete information: compatibility cannot be confirmed. Check the physical label before eating it."} tone="yellow" icon="help-circle-outline" /> : null}
          {safety?.verdict === "compatible" ? <Notice body={es ? "Sin coincidencias con las alergias registradas y con información completa. Aun así, verifica la etiqueta." : "No matches with registered allergies and complete information. Still, verify the label."} tone="green" icon="shield-checkmark-outline" /> : null}
          {labelConsent && product.ingredientsText ? (
            <>
              <Button title={es ? (labelBusy ? "Analizando…" : "Analizar ingredientes con IA") : (labelBusy ? "Analyzing…" : "Analyze ingredients with AI")} icon="sparkles-outline" variant="secondary" onPress={() => void requestLabelAnalysis({ text: product.ingredientsText ?? "" })} />
              {labelResult?.verdict === "blocked" ? <Notice body={es ? `La IA detectó alérgenos declarados incompatibles: ${labelResult.declaredAllergens.join(", ")}. No lo consumas sin verificar la etiqueta.` : `AI found declared allergens that conflict: ${labelResult.declaredAllergens.join(", ")}. Do not eat it without checking the label.`} tone="red" icon="warning-outline" /> : null}
              {labelResult?.verdict === "noDeclaredMatch" ? <Notice body={es ? "La IA no encontró alérgenos declarados en el texto. Esto NO garantiza seguridad: verifica siempre la etiqueta física." : "AI found no declared allergens in the text. This does NOT guarantee safety: always check the physical label."} tone="yellow" icon="information-circle-outline" /> : null}
              {labelResult?.verdict === "unknown" ? <Notice body={es ? "El análisis de IA no está disponible o la información es insuficiente. No se afirma compatibilidad." : "AI analysis is unavailable or information is insufficient. Compatibility is not claimed."} tone="yellow" icon="help-circle-outline" /> : null}
              {labelResult?.summary ? <Text style={styles.resultBody}>{labelResult.summary}</Text> : null}
            </>
          ) : null}
          <Notice body={t("allergyWarning")} tone="red" icon="warning-outline" />
          {blockedMessage ? <Notice body={blockedMessage} tone="red" icon="warning-outline" /> : null}

          <Text style={styles.label}>{es ? "Nutrición (Open Food Facts, por 100 g)" : "Nutrition (Open Food Facts, per 100 g)"}</Text>
          <NutrientProfileView profile={product.profile} language={state.language} />
          {localMatch && localProfile ? (
            <>
              <Text style={styles.label}>{es ? `Nutrición prioritaria del catálogo (${localMatch.title})` : `Priority catalog nutrition (${localMatch.title})`}</Text>
              <NutrientProfileView profile={localProfile} language={state.language} foodId={localMatch.id} />
            </>
          ) : null}
          <Text style={styles.provenance}>
            {es ? `Procedencia: Open Food Facts · consultado el ${product.accessedAt}. Valores ausentes = N/D.` : `Source: Open Food Facts · queried on ${product.accessedAt}. Missing values = N/D.`}
          </Text>

          {safety?.verdict !== "blocked" ? (
            <View style={styles.inlineRow}>
              <Button title={added ? t("addedIngredients") : es ? "Añadir a mi lista" : "Add to my list"} icon="add" onPress={addProduct} style={styles.smallButton} />
              <Button title={es ? "Guardar en despensa" : "Store in pantry"} icon="cube-outline" variant="secondary" onPress={storeInPantry} style={styles.smallButton} />
            </View>
          ) : <Text style={styles.blockedText}>{es ? "Este producto está bloqueado por alergia y no se puede agregar." : "This product is blocked by allergy and cannot be added."}</Text>}
          {localMatch ? <Pressable onPress={() => router.push({ pathname: "/food-detail", params: { id: localMatch.id } })} style={styles.detailLink}><Text style={styles.detailLinkText}>{t("viewDetail")}</Text><Ionicons name="arrow-forward" size={15} color={C.green} /></Pressable> : null}
          <Pressable onPress={() => router.push({ pathname: "/locator", params: { food: product.name ?? localMatch?.title ?? "" } })} style={styles.detailLink}><Text style={styles.detailLinkText}>{es ? "Dónde comprar este producto" : "Where to buy this product"}</Text><Ionicons name="map-outline" size={15} color={C.green} /></Pressable>
        </Card>
      ) : null}

      <Card style={styles.safetyCard}><Ionicons name="shield-checkmark-outline" color={C.green} size={20} /><Text style={styles.safetyText}>{es ? "Una alerta automática nunca sustituye la revisión de la etiqueta física del fabricante." : "An automated flag never replaces checking the manufacturer's physical label."}</Text></Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  scanFrame: { minHeight: 240, borderWidth: 1, borderStyle: "dashed", borderColor: C.blueBorder, borderRadius: 24, backgroundColor: C.glass, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  cameraBox: { gap: 10 },
  camera: { height: 320, borderRadius: 24, overflow: "hidden", borderWidth: 1, borderColor: C.outline2 },
  cameraHint: { color: C.muted, fontSize: 12, textAlign: "center" },
  scanIcon: { width: 76, height: 76, borderRadius: 24, backgroundColor: C.glass, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.outline },
  frameTitle: { color: C.text, fontSize: 17, fontWeight: "700", textAlign: "center" },
  frameBody: { color: C.muted, fontSize: 12, lineHeight: 18, textAlign: "center", maxWidth: 300 },
  resultCard: { gap: 10 },
  sectionLabel: { color: C.muted, fontSize: 12, fontWeight: "700", textTransform: "uppercase" },
  inlineRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  input: { flex: 1, minHeight: Touch.min, borderRadius: 12, borderWidth: 1, borderColor: C.outline, backgroundColor: C.glass, color: C.text, paddingHorizontal: 12, fontSize: 14 },
  smallButton: { minHeight: Touch.min, flexGrow: 1, flexShrink: 1 },
  resultTitleRow: { flexDirection: "row", alignItems: "center", gap: 11 },
  photo: { width: 52, height: 52, borderRadius: 14, backgroundColor: C.surface2 },
  yogurtIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: C.surface2, alignItems: "center", justifyContent: "center" },
  resultTitle: { color: C.text, fontSize: 14, fontWeight: "700" },
  resultSubtitle: { color: C.yellow, fontSize: 12, marginTop: 3 },
  label: { color: C.text, fontSize: 12, fontWeight: "700", marginTop: 4 },
  resultBody: { color: C.muted, fontSize: 12, lineHeight: 18 },
  provenance: { color: C.muted, fontSize: 12, lineHeight: 15 },
  blockedText: { color: C.red, fontSize: 12, fontWeight: "700", textAlign: "center" },
  detailLink: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 4 },
  detailLinkText: { color: C.green, fontSize: 12, fontWeight: "700" },
  safetyCard: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 14 },
  safetyText: { flex: 1, color: C.muted, fontSize: 12, lineHeight: 17 },
});
