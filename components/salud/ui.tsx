import React from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ColorValue, StyleProp, TextStyle, ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useSalud } from "@/components/salud/provider";

export const C = {
  black: "#050608",
  surface: "rgba(17, 20, 27, 0.88)",
  surface2: "rgba(25, 29, 38, 0.78)",
  surface3: "rgba(37, 43, 55, 0.82)",
  green: "#30D158",
  greenText: "#00240C",
  blue: "#64D2FF",
  yellow: "#FFD60A",
  red: "#FF453A",
  text: "#F5F7FA",
  muted: "#9CA3B5",
  outline: "rgba(180, 195, 220, 0.16)",
  outline2: "rgba(180, 195, 220, 0.25)",
  // Liquid-glass translation (RN has no native glass effect): translucent fill
  // layered over obsidian + a brighter specular top edge that "catches light".
  glass: "rgba(23, 27, 36, 0.72)",
  glassStrong: "rgba(30, 35, 46, 0.82)",
  specular: "rgba(255, 255, 255, 0.16)",
  specularSoft: "rgba(255, 255, 255, 0.09)",
};

export function Page({ children, scroll = true, contentStyle, style }: React.PropsWithChildren<{ scroll?: boolean; contentStyle?: StyleProp<ViewStyle>; style?: StyleProp<ViewStyle> }>) {
  return (
    <SafeAreaView style={[styles.safeArea, style]} edges={["top", "left", "right"]}>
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
          <Pressable onPress={onBack} style={styles.headerBack} accessibilityRole="button" accessibilityLabel={t("back")}>
            <Ionicons name="chevron-back" size={19} color={C.text} />
          </Pressable>
        ) : (
          <View style={styles.brandMark}><Ionicons name="leaf" size={18} color={C.green} /></View>
        )}
        <Text style={styles.brandName}>{t("appName")}</Text>
      </View>
      {right ?? (showLanguage ? (
        <View style={styles.languageSwitch}>
          {(["es", "en"] as const).map((language) => (
            <Pressable key={language} onPress={() => setLanguage(language)} style={[styles.languageOption, state.language === language && styles.languageSelected]} accessibilityRole="button" accessibilityState={{ selected: state.language === language }}>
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
        <Text style={styles.pageTitle}>{title}</Text>
        {action}
      </View>
      {subtitle ? <Text style={styles.pageSubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: React.ReactNode }) {
  return <View style={styles.sectionRow}><Text style={styles.sectionTitle}>{title}</Text>{action}</View>;
}

export function Card({ children, style, onPress }: React.PropsWithChildren<{ style?: StyleProp<ViewStyle>; onPress?: () => void }>) {
  const content = <View style={[styles.card, style]}>{children}</View>;
  if (!onPress) return content;
  return <Pressable onPress={onPress} style={({ pressed }) => [pressed && styles.pressed]}>{content}</Pressable>;
}

export function Button({ title, onPress, icon, variant = "primary", disabled, style, textStyle }: { title: string; onPress?: () => void; icon?: keyof typeof Ionicons.glyphMap; variant?: "primary" | "secondary" | "ghost" | "danger"; disabled?: boolean; style?: StyleProp<ViewStyle>; textStyle?: StyleProp<TextStyle> }) {
  const buttonStyle = variant === "primary" ? styles.primaryButton : variant === "danger" ? styles.dangerButton : variant === "secondary" ? styles.secondaryButton : styles.ghostButton;
  const color = variant === "primary" ? C.greenText : variant === "danger" ? C.red : variant === "secondary" ? C.text : C.green;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={({ pressed }) => [styles.button, buttonStyle, style, pressed && styles.pressed, disabled && styles.disabled]}>
      {icon ? <Ionicons name={icon} size={17} color={color} /> : null}
      <Text style={[styles.buttonText, { color }, textStyle]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ title, active = false, onPress, icon, style }: { title: string; active?: boolean; onPress?: () => void; icon?: keyof typeof Ionicons.glyphMap; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }} style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed, style]}>
      {icon ? <Ionicons name={icon} size={15} color={active ? C.green : C.muted} /> : null}
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{title}</Text>
    </Pressable>
  );
}

export function Notice({ title, body, tone = "blue", icon }: { title?: string; body: string; tone?: "blue" | "green" | "yellow" | "red"; icon?: keyof typeof Ionicons.glyphMap }) {
  const color = tone === "green" ? C.green : tone === "yellow" ? C.yellow : tone === "red" ? C.red : C.blue;
  return (
    <View style={[styles.notice, { borderColor: `${color}45`, backgroundColor: `${color}12` }]}>
      <Ionicons name={icon ?? "information-circle-outline"} size={19} color={color} />
      <View style={styles.flex}>
        {title ? <Text style={[styles.noticeTitle, { color }]}>{title}</Text> : null}
        <Text style={styles.noticeBody}>{body}</Text>
      </View>
    </View>
  );
}

export function ProgressBar({ value, color = C.green }: { value: number; color?: string }) {
  return <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.min(100, Math.max(0, value))}%`, backgroundColor: color }]} /></View>;
}

export function IconTile({ icon, color = C.green, background = "rgba(48, 209, 88, 0.10)", size = 44 }: { icon: keyof typeof Ionicons.glyphMap; color?: string; background?: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: 15, backgroundColor: background, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" }}><Ionicons name={icon} size={21} color={color} /></View>;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.black },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 32, gap: 20 },
  flex: { flex: 1 },
  header: { minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandMark: { width: 34, height: 34, borderRadius: 12, backgroundColor: "rgba(48,209,88,0.10)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(48,209,88,0.24)" },
  brandName: { fontSize: 15, color: C.text, fontWeight: "700", letterSpacing: -0.2 },
  headerBack: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: C.glass, marginRight: 2, borderWidth: 1, borderColor: C.outline, borderTopColor: C.specular },
  languageSwitch: { flexDirection: "row", backgroundColor: C.glass, borderRadius: 99, padding: 3, borderWidth: 1, borderColor: C.outline, borderTopColor: C.specularSoft },
  languageOption: { borderRadius: 99, minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 10, paddingVertical: 6 },
  languageSelected: { backgroundColor: "rgba(255,255,255,0.12)" },
  languageText: { color: C.muted, fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
  languageTextSelected: { color: C.text },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.2 },
  pageTitleBlock: { gap: 7 },
  pageTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  pageTitle: { color: C.text, fontSize: 28, lineHeight: 34, fontWeight: "700", letterSpacing: -0.7, flexShrink: 1 },
  pageSubtitle: { color: C.muted, fontSize: 14, lineHeight: 21 },
  sectionRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  sectionTitle: { color: C.text, fontSize: 17, lineHeight: 23, fontWeight: "600", letterSpacing: -0.2 },
  card: { backgroundColor: C.surface, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: C.outline, borderTopColor: C.specular, gap: 12, shadowColor: "#000000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.28, shadowRadius: 18, elevation: 5 },
  primaryButton: { backgroundColor: C.green, borderColor: C.green },
  secondaryButton: { backgroundColor: C.glassStrong, borderColor: C.outline2, borderTopColor: C.specular },
  ghostButton: { backgroundColor: "rgba(255,255,255,0.025)", borderColor: C.outline, borderTopColor: C.specularSoft },
  dangerButton: { backgroundColor: "rgba(255,69,58,0.10)", borderColor: "rgba(255,69,58,0.28)" },
  button: { minHeight: 48, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 15, borderWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  buttonText: { fontSize: 14, lineHeight: 19, fontWeight: "700", textAlign: "center" },
  chip: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 13, borderRadius: 99, borderWidth: 1, borderColor: C.outline2, backgroundColor: C.surface2 },
  chipActive: { borderColor: "rgba(48,209,88,0.42)", backgroundColor: "rgba(48,209,88,0.10)" },
  chipText: { color: C.muted, fontSize: 12, fontWeight: "600" },
  chipTextActive: { color: C.green },
  notice: { borderWidth: 1, borderRadius: 16, padding: 13, flexDirection: "row", alignItems: "flex-start", gap: 9 },
  noticeTitle: { fontWeight: "700", fontSize: 12, marginBottom: 3 },
  noticeBody: { color: C.muted, fontSize: 12, lineHeight: 18, flexShrink: 1 },
  progressTrack: { height: 7, backgroundColor: C.surface3, borderRadius: 99, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 99 },
  // Interactive glass feedback: slight shrink + brighten settle, not just fade.
  pressed: { opacity: 0.88, transform: [{ scale: 0.97 }] },
  disabled: { opacity: 0.45 },
});
