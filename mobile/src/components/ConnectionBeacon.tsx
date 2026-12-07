import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Colors, Fonts, Radius } from "@/src/theme/wasWoWann";

interface ConnectionBeaconProps {
  offline: boolean;
  checking?: boolean;
}

export function ConnectionBeacon({ offline, checking }: ConnectionBeaconProps) {
  const label = checking ? "Prüfe…" : offline ? "Offline" : "VPN aktiv";
  const dotColor = checking
    ? Colors.atRiskText
    : offline
      ? Colors.rust
      : Colors.onTrackText;
  const bgColor = checking
    ? Colors.atRiskBg
    : offline
      ? Colors.rustSoft
      : Colors.onTrackBg;

  return (
    <View style={[styles.pill, { backgroundColor: bgColor }]}>
      <View style={[styles.dot, { backgroundColor: dotColor }]} />
      <Text style={[styles.label, { color: dotColor }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  label: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    fontWeight: "600",
  },
});
