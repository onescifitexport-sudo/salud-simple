import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useSalud } from "@/components/salud/provider";
import { BrandHeader, C, Card, Notice, Page, PageTitle, StateMessage } from "@/components/salud/ui";
import { hasAiConsent, memberIsVegetarian } from "@/lib/salud/family-utils";
import { minimizeAiMembers } from "@/lib/salud/ai-utils";
import { trpc } from "@/lib/trpc";

export default function AssistantScreen() {
  const router = useRouter();
  const { state, t } = useSalud();
  const [draft, setDraft] = useState("");
  const [sent, setSent] = useState<string[]>([]);
  const [replies, setReplies] = useState<Record<number, { text: string; real: boolean }>>({});
  const [busy, setBusy] = useState(false);
  const assistantConsent = hasAiConsent(state.profile, "assistant");
  const chat = trpc.ai.assistantChat.useMutation();
  const send = async (value = draft) => {
    if (!assistantConsent || busy) return;
    const clean = value.trim();
    if (!clean) return;
    const index = sent.length;
    setSent((current) => [...current, clean]);
    setDraft("");
    setBusy(true);
    try {
      // Family context is shared only when the user enabled it in Profile;
      // otherwise the message goes alone.
      const familySummary = state.profile.useFamilyContext
        ? minimizeAiMembers(state.profile.members.map((m) => ({ name: m.name, allergies: m.allergies, isVegetarian: memberIsVegetarian(m), restrictions: [] })))
            .map((m) => `${m.name}: allergies=[${m.allergies.join(", ")}], vegetarian=${m.isVegetarian}`).join("; ").slice(0, 300)
        : undefined;
      const result = await chat.mutateAsync({
        message: clean,
        language: state.language,
        consentGranted: true,
        familySummary,
      });
      setReplies((current) => ({
        ...current,
        [index]: result.available && result.reply
          ? { text: result.reply, real: true }
          : { text: t("exampleReply"), real: false },
      }));
    } catch {
      setReplies((current) => ({ ...current, [index]: { text: t("exampleReply"), real: false } }));
    } finally {
      setBusy(false);
    }
  };
  const topics = [
    { label: t("topicMeals"), icon: "restaurant-outline" as const, color: C.green },
    { label: t("topicBudget"), icon: "basket-outline" as const, color: C.blue },
    { label: t("topicHabits"), icon: "leaf-outline" as const, color: C.green },
    { label: t("topicScanner"), icon: "scan-outline" as const, color: C.blue },
    { label: t("topicWeek"), icon: "calendar-outline" as const, color: C.green },
    { label: t("topicWellbeing"), icon: "heart-outline" as const, color: C.blue },
  ];
  return (
    <Page contentStyle={styles.page}>
      <BrandHeader onBack={() => router.back()} />
      <PageTitle title={t("assistantTitle")} eyebrow={t("preparing")} subtitle={t("assistantBody")} />
      {busy ? <StateMessage state="loading" body={state.language === "es" ? "Consultando al asistente…" : "Asking the assistant…"} /> : null}
      {!assistantConsent ? <Notice body={state.language === "es" ? "El asistente con IA está desactivado. Activa solo ese consentimiento en Perfil → Privacidad para usarlo." : "The AI assistant is off. Enable only that consent in Profile → Privacy to use it."} tone="blue" icon="lock-closed-outline" /> : null}
      <Card style={styles.greetingCard}>
        <View style={styles.avatar}><Ionicons name="sparkles" color={C.blue} size={20} /></View>
        <Text style={styles.greeting}>{state.language === "es" ? `Hola, ${state.profile.useFamilyContext ? state.profile.name || "amiga/o" : "amiga/o"}.` : `Hi, ${state.profile.useFamilyContext ? state.profile.name || "there" : "there"}.`}</Text>
        <Text style={styles.greetingBody}>{t("assistantBody")}</Text>
      </Card>
      <Text style={styles.sectionLabel}>{t("quickTopics")}</Text>
      <View style={styles.topics}>{topics.map((topic) => <Pressable key={topic.label} onPress={() => void send(topic.label)} disabled={busy || !assistantConsent} style={styles.topic} accessibilityRole="button" accessibilityState={{ disabled: busy || !assistantConsent }}><Ionicons name={topic.icon} size={16} color={topic.color} /><Text style={styles.topicText}>{topic.label}</Text><Ionicons name="arrow-up" size={14} color={C.muted} /></Pressable>)}</View>
      {sent.map((message, index) => (
        <View key={`${index}-${message}`} style={styles.conversation}><View style={styles.userBubble}><Text style={styles.userText}>{message}</Text></View><View style={styles.sampleTag}><Ionicons name={replies[index]?.real ? "sparkles-outline" : "information-circle-outline"} size={13} color={C.blue} /><Text style={styles.sampleTagText}>{replies[index]?.real ? "Gemini" : t("localExample")}</Text></View><Card style={styles.replyCard}><Text style={styles.replyText}>{replies[index]?.text ?? t("exampleReply")}</Text></Card></View>
      ))}
      <View style={styles.bottomNote}><Text style={styles.bottomNoteText}>{t("localExample")}</Text></View>
      <View style={styles.composer}><TextInput value={draft} onChangeText={setDraft} onSubmitEditing={() => void send()} placeholder={t("messagePlaceholder")} placeholderTextColor={C.muted} style={styles.input} returnKeyType="send" accessibilityLabel={t("messagePlaceholder")} /><Pressable onPress={() => void send()} style={({ pressed }) => [styles.send, pressed && { opacity: 0.75 }]} accessibilityRole="button" accessibilityLabel={state.language === "es" ? "Enviar ejemplo" : "Send sample"}><Ionicons name="arrow-up" size={20} color={C.greenText} /></Pressable></View>
    </Page>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: 24 }, greetingCard: { alignItems: "center", paddingVertical: 22, backgroundColor: C.glassStrong, borderColor: C.blueBorder }, avatar: { width: 52, height: 52, borderRadius: 18, backgroundColor: C.glass, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.blueTint }, greeting: { color: C.text, fontSize: 18, fontWeight: "700" }, greetingBody: { color: C.muted, fontSize: 12, lineHeight: 19, textAlign: "center", maxWidth: 275 }, sectionLabel: { color: C.text, fontWeight: "700", fontSize: 14 }, topics: { gap: 8 }, topic: { minHeight: 49, backgroundColor: C.glass, borderWidth: 1, borderColor: C.outline2, borderRadius: 15, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 10 }, topicText: { flex: 1, color: C.text, fontSize: 12, fontWeight: "600" }, conversation: { gap: 8 }, userBubble: { maxWidth: "86%", alignSelf: "flex-end", backgroundColor: C.greenTint, borderColor: C.greenBorder, borderWidth: 1, borderRadius: 16, borderBottomRightRadius: 5, padding: 12 }, userText: { color: C.text, fontSize: 12, lineHeight: 18 }, sampleTag: { flexDirection: "row", alignItems: "center", gap: 5 }, sampleTagText: { color: C.blue, fontSize: 12, fontWeight: "700" }, replyCard: { backgroundColor: C.surface2, padding: 13 }, replyText: { color: C.text, fontSize: 12, lineHeight: 19 }, bottomNote: { alignItems: "center", paddingVertical: 3 }, bottomNoteText: { color: C.muted, fontSize: 12 }, composer: { flexDirection: "row", gap: 8, marginTop: "auto", paddingTop: 7 }, input: { flex: 1, minHeight: 48, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.outline, borderRadius: 15, color: C.text, paddingHorizontal: 13, fontSize: 12 }, send: { width: 48, height: 48, borderRadius: 15, backgroundColor: C.green, alignItems: "center", justifyContent: "center" },
});
