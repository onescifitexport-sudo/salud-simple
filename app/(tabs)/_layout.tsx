import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HapticTab } from "@/components/haptic-tab";
import { useSalud } from "@/components/salud/provider";
import { C } from "@/components/salud/ui";

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { t } = useSalud();
  const bottomPadding = Platform.OS === "web" ? 10 : Math.max(insets.bottom, 8);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarActiveTintColor: C.green,
        tabBarInactiveTintColor: C.muted,
        tabBarLabelStyle: { fontSize: 10, fontWeight: "600", marginTop: 1 },
        tabBarStyle: {
          paddingTop: 7,
          paddingBottom: bottomPadding,
          height: 58 + bottomPadding,
          backgroundColor: "rgba(13, 16, 22, 0.94)",
          borderTopColor: "rgba(190, 205, 230, 0.16)",
          borderTopWidth: 1,
          elevation: 16,
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: -5 },
          shadowOpacity: 0.24,
          shadowRadius: 16,
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("homeTab"), tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" size={size} color={color as string} /> }} />
      <Tabs.Screen name="foods" options={{ title: t("foodsTab"), tabBarIcon: ({ color, size }) => <Ionicons name="nutrition-outline" size={size} color={color as string} /> }} />
      <Tabs.Screen name="shopping" options={{ title: t("shoppingTab"), tabBarIcon: ({ color, size }) => <Ionicons name="basket-outline" size={size} color={color as string} /> }} />
      <Tabs.Screen name="checkin" options={{ title: t("checkinTab"), tabBarIcon: ({ color, size }) => <Ionicons name="pulse-outline" size={size} color={color as string} /> }} />
      <Tabs.Screen name="profile" options={{ title: t("profileTab"), tabBarIcon: ({ color, size }) => <Ionicons name="people-outline" size={size} color={color as string} /> }} />
    </Tabs>
  );
}
