import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Colors, Fonts, Radius } from "@/src/theme/wasWoWann";
import type { GoalStatus } from "@/src/types/waswowann";
import { goalStatusLabel } from "@/src/utils/formatters";

interface StatusPillProps {
  status: GoalStatus | string | null | undefined;
  compact?: boolean;
}

export function StatusPill({ status, compact }: StatusPillProps) {
  const palette =
    status === "on_track"
      ? { bg: Colors.onTrackBg, border: Colors.onTrackBorder, text: Colors.onTrackText }
      : status === "at_risk"
        ? { bg: Colors.atRiskBg, border: Colors.atRiskBorder, text: Colors.atRiskText }
        : status === "broken"
          ? { bg: Colors.brokenBg, border: Colors.brokenBorder, text: Colors.brokenText }
          : { bg: Colors.cancelledBg, border: Colors.cancelledBorder, text: Colors.cancelledText };

  return (
    <View
      style={[
        styles.pill,
        compact && styles.pillCompact,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: palette.text }]} />
      <Text style={[styles.text, { color: palette.text }]}>{goalStatusLabel(status)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignSelf: "flex-start",
  },
  pillCompact: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    fontWeight: "600",
  },
});
