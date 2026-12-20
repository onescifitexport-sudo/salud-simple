import React from "react";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ColorValue, StyleProp, TextStyle, ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useSalud } from "@/components/salud/provider";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { C, CrystalBlur, CrystalShadow, Motion, Radius, ToneTokens, Touch, type Tone } from "@/lib/salud/theme";

// FASE 21.1 — Obsidian Glass + Apple Crystal + Lime Neon.
// `C` sigue siendo el punto de entrada de toda la app, pero su única fuente de
// verdad es theme.config.js (vía lib/salud/theme); aquí sólo se re-exporta.
export { C, CrystalBlur, CrystalShadow, Motion, Radius, ToneTokens, Touch };
export type { Tone };

type IconName = keyof typeof Ionicons.glyphMap;

/**
 * Apple Crystal sobre react-native-web: backdropFilter llega al CSS como
 * desenfoque real del fondo. En nativo no hay blur instalado, así que el
 * cristal se apoya en relleno translúcido + reflejo superior + sombra suave,
 * sin degradar la legibilidad.
 */
const webGlass: ViewStyle =
  Platform.OS === "web"
    ? ({ backdropFilter: CrystalBlur.web, WebkitBackdropFilter: CrystalBlur.web } as unknown as ViewStyle)
    : {};
const webGlassDeep: ViewStyle =
  Platform.OS === "web"
    ? ({ backdropFilter: CrystalBlur.webDeep, WebkitBackdropFilter: CrystalBlur.webDeep } as unknown as ViewStyle)
    : {};

export function Page({ children, scroll = true, contentStyle, style }: React.PropsWithChildren<{ scroll?: boolean; contentStyle?: StyleProp<ViewStyle>; style?: StyleProp<ViewStyle> }>) {
  return (
    <SafeAreaView style={[styles.safeArea, style]} edges={["top", "left", "right"]}>
      <View pointerEvents="none" style={styles.ambientLayer}>
        <View style={styles.ambientBase} />
        <View style={styles.ambientGlow} />
        <View style={styles.ambientAqua} />
        <View style={styles.ambientViolet} />
        <View style={styles.ambientSheen} />
      </View>
      {scroll ? (
        <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, contentStyle]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : <View style={[styles.content, styles.flex, contentStyle]}>{children}</View>}
    </SafeAreaView>
  );
}

export function BrandHeader({ showLanguage = true, onBack, right }: { showLanguage?: boolean; onBack?: () => void; right?: React.ReactNode }) {
  const { state, setLanguage, t } = useSalud();
  return (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        {onBack ? (
          <Pressable onPress={onBack} style={({ pressed }) => [styles.headerBack, pressed && styles.pressedDim]} accessibilityRole="button" accessibilityLabel={t("back")} hitSlop={6}>
            <Ionicons name="chevron-back" size={20} color={C.text} />
          </Pressable>
        ) : (
          <View style={styles.brandMark}><Ionicons name="leaf" size={18} color={C.green} /></View>
        )}
        <Text style={styles.brandName} accessibilityRole="header">{t("appName")}</Text>
      </View>
      {right ?? (showLanguage ? (
        <View style={styles.languageSwitch}>
          {(["es", "en"] as const).map((language) => (
            <Pressable key={language} onPress={() => setLanguage(language)} style={[styles.languageOption, state.language === language && styles.languageSelected]} accessibilityRole="button" accessibilityState={{ selected: state.language === language }} accessibilityLabel={language === "es" ? "Español" : "English"}>
              <Text style={[styles.languageText, state.language === language && styles.languageTextSelected]}>{language.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>
      ) : null)}
    </View>
  );
}

export function Eyebrow({ children, color = C.green }: React.PropsWithChildren<{ color?: ColorValue }>) {
  return <Text style={[styles.eyebrow, { color }]}>{children}</Text>;
}

export function PageTitle({ title, subtitle, eyebrow, action }: { title: string; subtitle?: string; eyebrow?: string; action?: React.ReactNode }) {
  return (
    <View style={styles.pageTitleBlock}>
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <View style={styles.pageTitleRow}>
        <Text style={styles.pageTitle} accessibilityRole="header">{title}</Text>
        {action}
      </View>
      {subtitle ? <Text style={styles.pageSubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: React.ReactNode }) {
  return <View style={styles.sectionRow}><Text style={styles.sectionTitle} accessibilityRole="header">{title}</Text>{action}</View>;
}

/** Card Apple Liquid Glass. `variant`: glass (por defecto), liquid (más profunda), solid (#11141B) o accent (cristal Lime). */
export function Card({ children, style, onPress, variant = "glass", accessibilityLabel }: React.PropsWithChildren<{ style?: StyleProp<ViewStyle>; onPress?: () => void; variant?: "glass" | "liquid" | "solid" | "accent"; accessibilityLabel?: string }>) {
  const reduceMotion = useReducedMotion();
  const surfaceStyle = variant === "solid" ? styles.cardSolid : variant === "accent" ? styles.cardAccent : variant === "liquid" ? styles.cardLiquid : styles.cardGlass;
  const glassStyle = variant === "liquid" ? webGlassDeep : variant !== "solid" ? webGlass : null;
  const content = (
    <View style={[styles.card, surfaceStyle, glassStyle, style]}>
      {variant !== "solid" ? <View pointerEvents="none" style={styles.cardSheen} /> : null}
      {children}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [pressed && styles.pressedDim, pressed && !reduceMotion && styles.pressedScale]}>
      {content}
    </Pressable>
  );
}

export function Button({ title, onPress, icon, variant = "primary", disabled, loading = false, style, textStyle, accessibilityLabel }: { title: string; onPress?: () => void; icon?: IconName; variant?: "primary" | "secondary" | "ghost" | "danger"; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>; textStyle?: StyleProp<TextStyle>; accessibilityLabel?: string }) {
  const reduceMotion = useReducedMotion();
  const buttonStyle = variant === "primary" ? styles.primaryButton : variant === "danger" ? styles.dangerButton : variant === "secondary" ? styles.secondaryButton : styles.ghostButton;
  const color = variant === "primary" ? C.greenText : variant === "danger" ? C.red : variant === "secondary" ? C.text : C.green;
  const isDisabled = Boolean(disabled) || loading;
  return (
    <Pressable
      onPress={isDisabled ? undefined : onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [styles.button, buttonStyle, style, pressed && !isDisabled && styles.pressedDim, pressed && !isDisabled && !reduceMotion && styles.pressedScale, isDisabled && (loading ? styles.loading : styles.disabled)]}
    >
      {loading ? <ActivityIndicator size="small" color={color} /> : icon ? <Ionicons name={icon} size={17} color={color} /> : null}
      <Text style={[styles.buttonText, { color }, textStyle]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ title, active = false, onPress, icon, style, disabled }: { title: string; active?: boolean; onPress?: () => void; icon?: IconName; style?: StyleProp<ViewStyle>; disabled?: boolean }) {
  const reduceMotion = useReducedMotion();
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ selected: active, disabled: Boolean(disabled) }}
      style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && !disabled && styles.pressedDim, pressed && !disabled && !reduceMotion && styles.pressedScale, disabled && styles.disabled, style]}
    >
      {icon ? <Ionicons name={icon} size={15} color={active ? C.green : C.muted} /> : null}
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{title}</Text>
    </Pressable>
  );
}

const NOTICE_TONES: Record<"blue" | "green" | "yellow" | "red", Tone> = { blue: "blue", green: "lime", yellow: "yellow", red: "red" };

export function Notice({ title, body, tone = "blue", icon }: { title?: string; body: string; tone?: "blue" | "green" | "yellow" | "red"; icon?: IconName }) {
  const tokens = ToneTokens[NOTICE_TONES[tone]];
  return (
    <View style={[styles.notice, { borderColor: tokens.border, backgroundColor: tokens.tint }]} accessibilityLiveRegion="polite">
      <Ionicons name={icon ?? "information-circle-outline"} size={19} color={tokens.color} />
      <View style={styles.flex}>
        {title ? <Text style={[styles.noticeTitle, { color: tokens.color }]}>{title}</Text> : null}
        <Text style={styles.noticeBody}>{body}</Text>
      </View>
    </View>
  );
}

/** Píldora de estado: siempre icono + etiqueta, nunca sólo color. */
export function StatusPill({ label, tone = "neutral", icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const tokens = ToneTokens[tone];
  return (
    <View style={[styles.statusPill, { backgroundColor: tokens.tint, borderColor: tokens.border }]}>
      <Ionicons name={icon ?? "ellipse"} size={10} color={tokens.color} />
      <Text style={[styles.statusPillText, { color: tokens.color }]}>{label}</Text>
    </View>
  );
}

/** Estado de bloque/pantalla: carga, error o ausencia de datos. */
export function StateMessage({ state, title, body, action, icon }: { state: "loading" | "error" | "empty"; title?: string; body?: string; action?: React.ReactNode; icon?: IconName }) {
  const { state: app } = useSalud();
  const es = app.language === "es";
  const defaults = state === "loading"
    ? { icon: "hourglass-outline" as IconName, title: es ? "Cargando…" : "Loading…", tone: "blue" as Tone }
    : state === "error"
      ? { icon: "alert-circle-outline" as IconName, title: es ? "No se pudo cargar" : "Could not load", tone: "red" as Tone }
      : { icon: "file-tray-outline" as IconName, title: es ? "Sin datos todavía" : "No data yet", tone: "neutral" as Tone };
  const tokens = ToneTokens[defaults.tone];
  return (
    <View style={[styles.stateCard, { borderColor: tokens.border, backgroundColor: tokens.tint }]} accessibilityRole={state === "error" ? "alert" : undefined}>
      {state === "loading" ? <ActivityIndicator size="small" color={C.green} /> : <Ionicons name={icon ?? defaults.icon} size={26} color={tokens.color} />}
      <Text style={styles.stateTitle}>{title ?? defaults.title}</Text>
      {body ? <Text style={styles.stateBody}>{body}</Text> : null}
      {action}
    </View>
  );
}

/** Modal Apple Crystal: fondo atenuado + tarjeta de cristal con cierre accesible. */
export function GlassModal({ visible, onClose, title, children, footer }: React.PropsWithChildren<{ visible: boolean; onClose: () => void; title?: string; footer?: React.ReactNode }>) {
  const { state } = useSalud();
  const closeLabel = state.language === "es" ? "Cerrar" : "Close";
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={closeLabel} />
        <View style={[styles.modalCard, webGlass]} accessibilityViewIsModal accessibilityRole="none" aria-modal>
          <View style={styles.modalHeader}>
            {title ? <Text style={styles.modalTitle} accessibilityRole="header">{title}</Text> : <View style={styles.flex} />}
            <Pressable onPress={onClose} style={({ pressed }) => [styles.modalClose, pressed && styles.pressedDim]} accessibilityRole="button" accessibilityLabel={closeLabel}>
              <Ionicons name="close" size={20} color={C.text} />
            </Pressable>
          </View>
          {children}
          {footer ? <View style={styles.modalFooter}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

export function ProgressBar({ value, color = C.green, accessibilityLabel }: { value: number; color?: string; accessibilityLabel?: string }) {
  const pct = Math.min(100, Math.max(0, value));
  return (
    <View style={styles.progressTrack} accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}>
      <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: color }]} />
    </View>
  );
}

export function IconTile({ icon, color = C.green, background = C.greenTint, size = 44 }: { icon: IconName; color?: string; background?: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: Radius.md, backgroundColor: background, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.greenBorder, borderTopColor: C.specular }}>
      <Ionicons name={icon} size={21} color={color} />
    </View>
  );
}

// Escala 4/7 de espaciado y duración de Motion: documentada como constante
// para que las pantallas no inventen valores propios.
export const SPACING = 4;
export const TRANSITION_MS = Motion.base;

const styles = StyleSheet.create({
  // overflow: "hidden" recorta la capa ambiental para que no ensanche el
  // documento y provoque scroll horizontal en móvil/web.
  safeArea: { flex: 1, backgroundColor: C.black, overflow: "hidden" },
  // Apple Liquid Glass: fondo con variación (obsidian + halos lima/aqua/violeta)
  // y una banda de luz superior. Sin gradientes ni blur nativo: sólo capas.
  ambientLayer: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden" },
  ambientBase: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.black },
  ambientGlow: { position: "absolute", top: -140, right: -110, width: 340, height: 340, borderRadius: 170, backgroundColor: C.liquidLime },
  ambientAqua: { position: "absolute", top: 260, left: -150, width: 320, height: 320, borderRadius: 160, backgroundColor: C.liquidAqua },
  ambientViolet: { position: "absolute", bottom: -120, right: -80, width: 300, height: 300, borderRadius: 150, backgroundColor: C.liquidViolet },
  ambientSheen: { position: "absolute", top: 0, left: 0, right: 0, height: 190, backgroundColor: C.glassSheen },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, gap: 20, width: "100%", maxWidth: 760, alignSelf: "center" },
  flex: { flex: 1 },

  header: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8, gap: 10 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1 },
  brandMark: { width: 38, height: 38, borderRadius: Radius.sm, backgroundColor: C.greenTint, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.greenBorder, borderTopColor: C.specular },
  brandName: { fontSize: 15, color: C.text, fontWeight: "700", letterSpacing: -0.2 },
  headerBack: { width: Touch.min, height: Touch.min, borderRadius: Radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: C.glass, marginRight: 2, borderWidth: 1, borderColor: C.outline, borderTopColor: C.specular },
  languageSwitch: { flexDirection: "row", backgroundColor: C.glass, borderRadius: Radius.pill, padding: 3, borderWidth: 1, borderColor: C.outline, borderTopColor: C.specularSoft },
  languageOption: { borderRadius: Radius.pill, minWidth: Touch.min, minHeight: Touch.min, alignItems: "center", justifyContent: "center", paddingHorizontal: 10, paddingVertical: 6 },
  languageSelected: { backgroundColor: C.greenTint, borderWidth: 1, borderColor: C.greenBorder },
  languageText: { color: C.muted, fontSize: 12, fontWeight: "700", letterSpacing: 0.5 },
  languageTextSelected: { color: C.green },

  eyebrow: { fontSize: 12, fontWeight: "700", letterSpacing: 1.4 },
  pageTitleBlock: { gap: 7 },
  pageTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  pageTitle: { color: C.text, fontSize: 28, lineHeight: 34, fontWeight: "700", letterSpacing: -0.7, flexShrink: 1 },
  pageSubtitle: { color: C.textSecondary, fontSize: 14, lineHeight: 21 },
  sectionRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  sectionTitle: { color: C.text, fontSize: 17, lineHeight: 23, fontWeight: "600", letterSpacing: -0.2 },

  card: { position: "relative", borderRadius: Radius.xl, padding: 16, borderWidth: 1, gap: 12, boxShadow: CrystalShadow.card, elevation: 6 },
  cardGlass: { backgroundColor: C.glass, borderColor: C.outline2, borderTopColor: C.glassEdge },
  cardLiquid: { backgroundColor: C.glassStrong, borderColor: C.outline2, borderTopColor: C.glassEdge, boxShadow: CrystalShadow.liquidCard, elevation: 9, padding: 18 },
  cardSheen: { position: "absolute", top: 0, left: 18, right: 18, height: 1, backgroundColor: C.glassSheenStrong, borderRadius: Radius.pill },
  cardSolid: { backgroundColor: C.surface, borderColor: C.outline, borderTopColor: C.specularSoft },
  cardAccent: { backgroundColor: C.greenTintSoft, borderColor: C.greenBorder, borderTopColor: C.specular },

  button: { minHeight: Touch.action, paddingHorizontal: 16, paddingVertical: 11, borderRadius: Radius.md, borderWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  primaryButton: { backgroundColor: C.green, borderColor: C.green, boxShadow: CrystalShadow.limeGlow },
  secondaryButton: { backgroundColor: C.glassStrong, borderColor: C.outline2, borderTopColor: C.specular },
  ghostButton: { backgroundColor: C.specularSoft, borderColor: C.outline, borderTopColor: C.specularSoft },
  dangerButton: { backgroundColor: C.redTint, borderColor: C.redBorder, borderTopColor: C.specularSoft },
  buttonText: { fontSize: 14, lineHeight: 19, fontWeight: "700", textAlign: "center" },

  chip: { minHeight: Touch.min, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 13, borderRadius: Radius.pill, borderWidth: 1, borderColor: C.outline2, backgroundColor: C.glass },
  chipActive: { borderColor: C.greenBorder, backgroundColor: C.greenTint },
  chipText: { color: C.muted, fontSize: 12, fontWeight: "600" },
  chipTextActive: { color: C.green },

  notice: { borderWidth: 1, borderRadius: Radius.lg, padding: 13, flexDirection: "row", alignItems: "flex-start", gap: 9 },
  noticeTitle: { fontWeight: "700", fontSize: 12, marginBottom: 3 },
  noticeBody: { color: C.textSecondary, fontSize: 12, lineHeight: 18, flexShrink: 1 },

  statusPill: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: Radius.pill, borderWidth: 1 },
  statusPillText: { fontSize: 12, fontWeight: "700", letterSpacing: 0.3 },

  stateCard: { alignItems: "center", gap: 8, padding: 18, borderRadius: Radius.lg, borderWidth: 1 },
  stateTitle: { color: C.text, fontSize: 14, fontWeight: "700", textAlign: "center" },
  stateBody: { color: C.muted, fontSize: 12, lineHeight: 18, textAlign: "center" },

  modalBackdrop: { flex: 1, backgroundColor: C.scrim, justifyContent: "center", padding: 24 },
  modalCard: { backgroundColor: C.glassStrong, borderColor: C.outline2, borderTopColor: C.specular, borderWidth: 1, borderRadius: Radius.xxl, padding: 21, gap: 13, boxShadow: CrystalShadow.raised, width: "100%", maxWidth: 440, alignSelf: "center" },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  modalTitle: { color: C.text, fontSize: 19, fontWeight: "700", flexShrink: 1 },
  modalClose: { width: Touch.min, height: Touch.min, borderRadius: Radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: C.glass, borderWidth: 1, borderColor: C.outline },
  modalFooter: { flexDirection: "row", gap: 9, marginTop: 3 },

  progressTrack: { height: 7, backgroundColor: C.surface3, borderRadius: Radius.pill, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: Radius.pill },

  // Microanimación discreta: leve escala al pulsar (omitida con movimiento reducido) + atenuación.
  pressedDim: { opacity: 0.86 },
  pressedScale: { transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.42 },
  loading: { opacity: 0.72 },
});
