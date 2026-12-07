import React from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ConnectionProvider } from "@/src/context/ConnectionContext";
import { Colors, Fonts } from "@/src/theme/wasWoWann";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ConnectionProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: Colors.surface },
            headerTintColor: Colors.ink,
            headerTitleStyle: { fontFamily: Fonts.serif, fontSize: 18 },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: Colors.paper },
            headerBackButtonDisplayMode: "minimal",
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="capture" options={{ title: "Fund festhalten" }} />
          <Stack.Screen name="settings" options={{ title: "Einstellungen" }} />
          <Stack.Screen name="fund/[id]" options={{ title: "Fund" }} />
          <Stack.Screen name="fund/[id]/chat" options={{ title: "Objekt-Chat" }} />
          <Stack.Screen name="zukunft/ziel/[id]" options={{ title: "Ziel & Prognose" }} />
          <Stack.Screen name="zukunft/graph" options={{ title: "Prozessketten" }} />
          <Stack.Screen name="zukunft/perioden" options={{ title: "Perioden & Jahresrad" }} />
          <Stack.Screen name="zukunft/vorlagen" options={{ title: "Vorlagen-Katalog" }} />
        </Stack>
      </ConnectionProvider>
    </SafeAreaProvider>
  );
}
