import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";

import { Button, C, Card, CrystalShadow, Radius } from "@/components/salud/ui";
import type { Meal } from "@/lib/salud/data";

export interface DishPhotoState {
  status: "pending" | "generating" | "available" | "error";
  uri: string | null;
  bundled: boolean;
  errorCode: string | null;
}

export interface DishCardProps {
  meal: Meal;
  language: "es" | "en";
  photo: DishPhotoState;
  scale: number;
  typeLabel: string;
  minutesLabel: string;
  ingredientsTitle: string;
  ingredientsText: string;
  vegNote?: string | null;
  addTitle: string;
  onAdd: () => void;
  onRetryPhoto?: () => void;
  canRetryPhoto?: boolean;
  providerReady?: boolean;
}

/**
 * Apple Liquid Glass dish card. The hero image is always the dish's own photo:
 * bundled asset or server-generated public storage file. No generic stock
 * image is substituted for a different dish; pending/error states stay explicit.
 */
export function DishCard({
  meal,
  language,
  photo,
  scale,
  typeLabel,
  minutesLabel,
  ingredientsTitle,
  ingredientsText,
  vegNote,
  addTitle,
  onAdd,
  onRetryPhoto,
  canRetryPhoto = false,
  providerReady = false,
}: DishCardProps) {
  const es = language === "es";
  const [loadFailed, setLoadFailed] = useState(false);

  const title = es ? meal.title : meal.titleEn;
  const generatedUri = photo.status === "available" ? photo.uri : null;
  const fallbackSource = meal.image ?? null;
  const showGenerated = Boolean(generatedUri) && !loadFailed;
  // Existing owned asset (bundled or previously generated) may stay visible
  // while a new server photo is being prepared, dimmed under the status layer.
  const showFallback = !showGenerated && Boolean(fallbackSource);
  const preparing = !photo.bundled && (photo.status === "pending" || photo.status === "generating");
  const failed = !photo.bundled && photo.status === "error";
  const photoReady = photo.bundled ? Boolean(fallbackSource) && !loadFailed : photo.status === "available" && Boolean(generatedUri) && !loadFailed;

  return (
    <Card variant="liquid" style={styles.card}>
      <View style={styles.photoFrame}>
        {showGenerated && generatedUri ? (
          <Image
            source={{ uri: generatedUri }}
            style={styles.photo}
            resizeMode="cover"
            accessibilityLabel={es ? `Fotografía del plato: ${title}` : `Dish photograph: ${title}`}
            onError={() => setLoadFailed(true)}
          />
        ) : showFallback && fallbackSource ? (
          <Image
            source={fallbackSource}
            style={[styles.photo, (preparing || failed) && styles.photoDim]}
            resizeMode="cover"
            accessibilityLabel={es ? `Fotografía del plato: ${title}` : `Dish photograph: ${title}`}
            onError={() => setLoadFailed(true)}
          />
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.placeholderEmoji}>{meal.imageEmoji}</Text>
            <Text style={styles.placeholderLabel}>
              {failed
                ? es ? "Fotografía no disponible" : "Photograph unavailable"
                : preparing
                  ? es ? "Preparando la fotografía de este plato…" : "Preparing this dish's photograph…"
                  : es ? "Fotografía pendiente" : "Photograph pending"}
            </Text>
          </View>
        )}

        {(preparing || (showFallback && !photo.bundled && !photoReady)) && !failed ? (
          <View style={styles.stateLayer} accessibilityLiveRegion="polite">
            <View style={styles.statePill}>
              <ActivityIndicator size="small" color={C.green} />
              <Text style={styles.statePillText}>
                {photo.status === "generating"
                  ? es ? "Generando fotografía propia" : "Generating its own photograph"
                  : es ? "Fotografía en cola" : "Photograph queued"}
              </Text>
            </View>
          </View>
        ) : null}

        {failed ? (
          <View style={styles.stateLayer}>
            <View style={styles.errorPill}>
              <Ionicons name="alert-circle-outline" size={16} color={C.red} />
              <Text style={styles.errorPillText}>
                {es ? "No se pudo generar la fotografía" : "Could not generate the photograph"}
              </Text>
            </View>
          </View>
        ) : null}

        {photoReady && !preparing ? (
          <View style={styles.photoBadge}>
            <Ionicons name="sparkles" size={12} color={C.greenText} />
            <Text style={styles.photoBadgeText}>
              {photo.bundled ? (es ? "Foto propia" : "Own photo") : es ? "Foto generada" : "Generated photo"}
            </Text>
          </View>
        ) : null}

        <View style={styles.timeBadge}>
          <Ionicons name="time-outline" size={13} color={C.text} />
          <Text style={styles.timeText}>{meal.minutes} {minutesLabel}</Text>
        </View>
      </View>

      <View style={styles.content}>
        <View style={styles.metaRow}>
          <Text style={styles.mealType}>{typeLabel}</Text>
          {photo.bundled ? (
            <Text style={styles.metaNote}>{es ? "Catálogo" : "Catalog"}</Text>
          ) : null}
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description}>{es ? meal.description : meal.descriptionEn}</Text>

        <View style={styles.ingredientsBlock}>
          <Text style={styles.ingredientsTitle}>{ingredientsTitle} · {meal.ingredients.length * scale}</Text>
          <Text style={styles.ingredientsText}>{ingredientsText}</Text>
        </View>

        {vegNote ? <Text style={styles.vegNote}>{vegNote}</Text> : null}

        {failed && onRetryPhoto ? (
          <Button
            title={
              canRetryPhoto
                ? es ? "Reintentar fotografía" : "Retry photograph"
                : es ? "Fotografía pendiente: falta activar el proveedor" : "Photograph pending: provider not active"
            }
            icon="refresh-outline"
            variant="secondary"
            disabled={!canRetryPhoto}
            onPress={onRetryPhoto}
            accessibilityLabel={es ? `Reintentar fotografía de ${title}` : `Retry photograph of ${title}`}
          />
        ) : null}

        <Button title={addTitle} icon="add-circle-outline" onPress={onAdd} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 0, gap: 0, overflow: "hidden" },
  photoFrame: { height: 204, position: "relative", backgroundColor: C.surface2, borderBottomWidth: 1, borderBottomColor: C.outline, boxShadow: CrystalShadow.liquidPhoto },
  photo: { width: "100%", height: "100%" },
  photoDim: { opacity: 0.62 },
  placeholder: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 24, backgroundColor: C.surface2 },
  placeholderEmoji: { fontSize: 52 },
  placeholderLabel: { color: C.muted, fontSize: 13, lineHeight: 18, textAlign: "center" },
  stateLayer: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: C.photoScrimSoft },
  statePill: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: C.glassStrong, borderWidth: 1, borderColor: C.greenBorder, borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 9, maxWidth: "90%" },
  statePillText: { color: C.text, fontSize: 12, fontWeight: "700" },
  errorPill: { flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: C.glassStrong, borderWidth: 1, borderColor: C.redBorder, borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 9, maxWidth: "90%" },
  errorPillText: { color: C.red, fontSize: 12, fontWeight: "700", flexShrink: 1 },
  photoBadge: { position: "absolute", top: 12, left: 12, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: C.green, borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 6 },
  photoBadgeText: { color: C.greenText, fontSize: 11, fontWeight: "800", letterSpacing: 0.2 },
  timeBadge: { position: "absolute", bottom: 12, right: 12, backgroundColor: C.photoScrim, borderWidth: 1, borderColor: C.outline2, borderRadius: Radius.pill, paddingHorizontal: 11, paddingVertical: 7, flexDirection: "row", alignItems: "center", gap: 5 },
  timeText: { color: C.text, fontSize: 12, fontWeight: "700" },
  content: { padding: 17, gap: 10 },
  metaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  mealType: { color: C.green, fontSize: 12, letterSpacing: 1.2, fontWeight: "800" },
  metaNote: { color: C.muted, fontSize: 11, fontWeight: "600" },
  title: { color: C.text, fontSize: 21, lineHeight: 27, fontWeight: "700", letterSpacing: -0.4 },
  description: { color: C.textSecondary, fontSize: 14, lineHeight: 21 },
  ingredientsBlock: { backgroundColor: C.glassSheen, padding: 12, borderRadius: Radius.md, gap: 6, borderWidth: 1, borderColor: C.outline, borderTopColor: C.glassEdge },
  ingredientsTitle: { color: C.text, fontSize: 13, fontWeight: "700" },
  ingredientsText: { color: C.muted, fontSize: 13, lineHeight: 19 },
  vegNote: { color: C.greenSoft, fontSize: 12, fontWeight: "600", lineHeight: 17 },
});
