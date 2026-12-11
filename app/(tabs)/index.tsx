import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useSalud } from "@/components/salud/provider";
import { BrandHeader, Button, C, Card, IconTile, Page, ProgressBar, SectionTitle } from "@/components/salud/ui";
import { todayKey } from "@/lib/salud/model";

export default function HomeScreen() {
  const router = useRouter();
  const { state, t } = useSalud();
  const checkinSaved = state.checkIn?.date === todayKey() && Boolean(state.checkIn.savedAt);
  const checkedItems = state.list.filter((item) => item.checked).length;
  const dateLabel = new Date().toLocaleDateString(state.language === "es" ? "es-MX" : "en-US", { weekday: "long", month: "long", day: "numeric" });

  return (
    <Page>
      <BrandHeader />
      <View style={styles.hero}>
        <View pointerEvents="none" style={styles.heroOrb}><Ionicons name="leaf" size={34} color="rgba(48,209,88,0.22)" /></View>
        <Text style={styles.eyebrow}>{t("homeEyebrow")}</Text>
        <Text style={styles.title}>{t("homeHeading")}</Text>
        <Text style={styles.subtitle}>{t("homeDescription")}</Text>
        <View style={styles.datePill}><Ionicons name="sunny-outline" size={15} color={C.yellow} /><Text style={styles.dateText}>{dateLabel}</Text></View>
      </View>
      <Card style={styles.checkinCard}>
        <View style={styles.cardHead}>
          <IconTile icon="pulse-outline" />
          <View style={styles.cardTitleWrap}><Text style={styles.cardTitle}>{t("today")}</Text><Text style={styles.cardSubtitle}>{checkinSaved ? t("checkinDone") : t("checkinPending")}</Text></View>
        </View>
        <ProgressBar value={checkinSaved ? 100 : 0} />
        <Button title={checkinSaved ? t("savedCheckin") : t("doCheckin")} icon={checkinSaved ? "checkmark-circle-outline" : "arrow-forward"} onPress={() => router.push("/(tabs)/checkin" as never)} />
      </Card>
      <View style={styles.sectionBlock}>
        <SectionTitle title={t("shortcuts")} />
        <Pressable style={styles.wideAction} onPress={() => router.push("/menus")}>
          <View style={[styles.actionIcon, { backgroundColor: "#14251A" }]}><Text style={styles.foodEmoji}>🥗</Text></View>
          <View style={styles.actionText}><Text style={styles.actionTitle}>{t("menus")}</Text><Text style={styles.actionSubtitle}>{t("menusHint")}</Text></View><Ionicons name="chevron-forward" color={C.muted} size={18} />
        </Pressable>
        <Pressable style={styles.wideAction} onPress={() => router.push("/(tabs)/shopping" as never)}>
          <View style={[styles.actionIcon, { backgroundColor: "#17212A" }]}><Ionicons name="basket-outline" size={20} color={C.blue} /></View>
          <View style={styles.actionText}><Text style={styles.actionTitle}>{t("shoppingTitle")}</Text><Text style={styles.actionSubtitle}>{checkedItems} / {state.list.length} · {t("localSaved")}</Text></View><Ionicons name="chevron-forward" color={C.muted} size={18} />
        </Pressable>
        <Pressable style={styles.wideAction} onPress={() => router.push("/diary")}>
          <View style={[styles.actionIcon, { backgroundColor: "#261C14" }]}><Ionicons name="restaurant-outline" size={20} color="#FFB340" /></View>
          <View style={styles.actionText}><Text style={styles.actionTitle}>{state.language === "es" ? "Diario de comidas" : "Food diary"}</Text><Text style={styles.actionSubtitle}>{state.language === "es" ? "Tu día, objetivo y totales N/D honestos" : "Your day, goal and honest N/D totals"}</Text></View><Ionicons name="chevron-forward" color={C.muted} size={18} />
        </Pressable>
        <Pressable style={styles.wideAction} onPress={() => router.push("/pantry")}>
          <View style={[styles.actionIcon, { backgroundColor: "#14251A" }]}><Ionicons name="archive-outline" size={20} color={C.green} /></View>
          <View style={styles.actionText}><Text style={styles.actionTitle}>{state.language === "es" ? "Despensa" : "Pantry"}</Text><Text style={styles.actionSubtitle}>{state.language === "es" ? "Vencimientos que alimentan tus compras" : "Expiry dates that feed your shopping"}</Text></View><Ionicons name="chevron-forward" color={C.muted} size={18} />
        </Pressable>
        <Pressable style={styles.wideAction} onPress={() => router.push("/(tabs)/foods" as never)}>
          <View style={[styles.actionIcon, { backgroundColor: "#211C2C" }]}><Ionicons name="nutrition-outline" size={20} color="#C8A7FF" /></View>
          <View style={styles.actionText}><Text style={styles.actionTitle}>{t("foodLibrary")}</Text><Text style={styles.actionSubtitle}>{t("foodLibraryHint")}</Text></View><Ionicons name="chevron-forward" color={C.muted} size={18} />
        </Pressable>
      </View>
      <Card style={styles.familyCard} onPress={() => router.push("/(tabs)/profile" as never)}>
        <View style={styles.cardHead}><IconTile icon="people-outline" color={C.blue} background="#13212A" /><View style={styles.cardTitleWrap}><Text style={styles.cardTitle}>{t("familyTitle")}</Text><Text style={styles.cardSubtitle}>{state.profile.familySize} · {t("people")}</Text></View><Ionicons name="chevron-forward" size={18} color={C.muted} /></View>
      </Card>
      <Pressable style={styles.aiCard} onPress={() => router.push("/assistant")}>
        <View style={styles.aiGlyph}><Ionicons name="sparkles" size={18} color={C.blue} /></View><View style={styles.actionText}><Text style={styles.aiTitle}>{t("assistant")}</Text><Text style={styles.aiSubtitle}>{t("assistantHint")}</Text></View><Ionicons name="arrow-up-right-box" color={C.blue} size={18} />
      </Pressable>
      <Text style={styles.footerNote}>{t("dailyNote")}</Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { padding: 21, paddingTop: 22, borderRadius: 26, borderWidth: 1, borderColor: "rgba(205, 218, 240, 0.20)", backgroundColor: "rgba(18, 21, 29, 0.72)", gap: 11, overflow: "hidden", shadowColor: "#30D158", shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.14, shadowRadius: 28, elevation: 4 }, heroOrb: { position: "absolute", right: -12, top: 8, width: 116, height: 116, borderRadius: 58, borderWidth: 1, borderColor: "rgba(48,209,88,0.12)", backgroundColor: "rgba(48,209,88,0.035)", alignItems: "center", justifyContent: "center" }, eyebrow: { color: C.green, fontSize: 10, fontWeight: "700", letterSpacing: 1.2 },
  title: { color: C.text, fontSize: 31, lineHeight: 37, letterSpacing: -0.8, fontWeight: "700", maxWidth: 330 },
  subtitle: { color: C.muted, fontSize: 14, lineHeight: 21 }, datePill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 7, marginTop: 4, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 99, borderWidth: 1, borderColor: C.outline, backgroundColor: "rgba(255,255,255,0.045)" },
  dateText: { color: C.muted, fontSize: 12, textTransform: "capitalize" }, checkinCard: { backgroundColor: "rgba(15, 25, 20, 0.78)", borderColor: "rgba(48, 209, 88, 0.30)", borderRadius: 23, shadowColor: "#30D158", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.09, shadowRadius: 20, elevation: 4 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 12 }, cardTitleWrap: { flex: 1, gap: 4 }, cardTitle: { color: C.text, fontSize: 15, fontWeight: "700", lineHeight: 20 }, cardSubtitle: { color: C.muted, fontSize: 12, lineHeight: 17 },
  sectionBlock: { gap: 10 }, wideAction: { minHeight: 78, borderWidth: 1, borderColor: "rgba(190, 205, 230, 0.14)", borderRadius: 19, paddingHorizontal: 13, paddingVertical: 11, backgroundColor: "rgba(20, 23, 31, 0.70)", flexDirection: "row", alignItems: "center", gap: 12 },
  actionIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center" }, foodEmoji: { fontSize: 21 }, actionText: { flex: 1, gap: 4 },
  actionTitle: { color: C.text, fontSize: 14, lineHeight: 19, fontWeight: "600" }, actionSubtitle: { color: C.muted, fontSize: 11, lineHeight: 16 }, familyCard: { padding: 14 },
  aiCard: { backgroundColor: "rgba(17, 27, 36, 0.72)", borderColor: "rgba(100, 210, 255, 0.24)", borderWidth: 1, borderRadius: 18, minHeight: 68, flexDirection: "row", alignItems: "center", paddingHorizontal: 13, gap: 12 },
  aiGlyph: { width: 38, height: 38, borderRadius: 13, backgroundColor: "#102534", alignItems: "center", justifyContent: "center" }, aiTitle: { color: C.blue, fontSize: 13, fontWeight: "700" }, aiSubtitle: { color: C.muted, fontSize: 11, marginTop: 3 },
  footerNote: { color: C.muted, fontSize: 12, lineHeight: 19, textAlign: "center", paddingHorizontal: 18 },
});
