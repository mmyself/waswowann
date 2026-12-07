import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Colors, Fonts, Radius, Spacing } from "@/src/theme/wasWoWann";

interface VpnNoticeBannerProps {
  checking: boolean;
  onRetry: () => void;
}

export function VpnNoticeBanner({ checking, onRetry }: VpnNoticeBannerProps) {
  return (
    <View style={styles.container} accessibilityRole="alert">
      <View style={styles.row}>
        <View style={styles.iconWrap}>
          <Ionicons name="shield-outline" size={20} color={Colors.warningText} />
        </View>
        <View style={styles.textCol}>
          <Text style={styles.title}>VPN nicht aktiv?</Text>
          <Text style={styles.body}>
            Der WasWoWann-Server ist gerade nicht erreichbar. Bitte schalte dein NetBird-VPN ein und tippe auf „Erneut prüfen“.
          </Text>
        </View>
      </View>

      <Pressable
        onPress={onRetry}
        disabled={checking}
        style={({ pressed }) => [styles.retryBtn, pressed && !checking && styles.retryBtnPressed]}
      >
        {checking ? (
          <ActivityIndicator size="small" color={Colors.warningText} />
        ) : (
          <>
            <Ionicons name="refresh-outline" size={16} color={Colors.warningText} />
            <Text style={styles.retryText}>Erneut prüfen</Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.warningBg,
    borderColor: Colors.warningBorder,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: Radius.sm,
    backgroundColor: "rgba(121, 82, 0, 0.10)",
    alignItems: "center",
    justifyContent: "center",
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: Fonts.sans,
    fontSize: 14,
    fontWeight: "700",
    color: Colors.warningText,
  },
  body: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.ink,
  },
  retryBtn: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.warningBorder,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
  },
  retryBtnPressed: {
    opacity: 0.78,
  },
  retryText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: "700",
    color: Colors.warningText,
  },
});
