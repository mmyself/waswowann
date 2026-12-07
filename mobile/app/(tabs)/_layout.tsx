import React from "react";
import { Tabs } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Colors, Fonts } from "@/src/theme/wasWoWann";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.rust,
        tabBarInactiveTintColor: Colors.muted,
        tabBarStyle: {
          backgroundColor: Colors.surface,
          borderTopColor: Colors.line,
          borderTopWidth: 1,
          minHeight: 58,
          paddingTop: 4,
        },
        tabBarLabelStyle: {
          fontFamily: Fonts.sans,
          fontSize: 12,
          fontWeight: "600",
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Heute",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="compass-outline" size={size} color={typeof color === "string" ? color : Colors.rust} />
          ),
        }}
      />
      <Tabs.Screen
        name="funde"
        options={{
          title: "Funde",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="albums-outline" size={size} color={typeof color === "string" ? color : Colors.rust} />
          ),
        }}
      />
      <Tabs.Screen
        name="zukunft"
        options={{
          title: "Zukunft",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="git-branch-outline" size={size} color={typeof color === "string" ? color : Colors.rust} />
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: "Chat",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubble-ellipses-outline" size={size} color={typeof color === "string" ? color : Colors.rust} />
          ),
        }}
      />
    </Tabs>
  );
}
