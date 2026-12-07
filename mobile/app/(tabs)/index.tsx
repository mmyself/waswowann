import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { isLikelyVpnOrNetworkError, mobileApi, resolveMediaUrl } from "@/src/api/client";
import { ConnectionBeacon } from "@/src/components/ConnectionBeacon";
import { StatusPill } from "@/src/components/StatusPill";
import { VpnNoticeBanner } from "@/src/components/VpnNoticeBanner";
import { useConnection } from "@/src/context/ConnectionContext";
import { CardShadow, Colors, Fonts, Radius, Spacing } from "@/src/theme/wasWoWann";
import type { GoalEvaluation, ObservationSummary } from "@/src/types/waswowann";
import {
  formatProbability,
  formatRelativeTime,
  prioritizeFocusGoals,
} from "@/src/utils/formatters";

export default function HeuteScreen() {
  const router = useRouter();
  const { serverUrl, vpnOffline, checking, recheck, refreshNonce } = useConnection();

  const [focusGoals, setFocusGoals] = useState<GoalEvaluation[]>([]);
  const [recentObs, setRecentObs] = useState<ObservationSummary[]>([]);
  const [totalObs, setTotalObs] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(
    async () => {
      try {
        const [obsRes, snapRes] = await Promise.allSettled([
          mobileApi.observations(serverUrl),
          mobileApi.zukunftsgraphSnapshot(serverUrl),
        ]);

        let sawNetErr = false;
        if (obsRes.status === "fulfilled") {
          setTotalObs(obsRes.value.total);
          setRecentObs(obsRes.value.items.slice(0, 3));
        } else if (isLikelyVpnOrNetworkError(obsRes.reason)) {
          sawNetErr = true;
        }

        if (snapRes.status === "fulfilled") {
          setFocusGoals(prioritizeFocusGoals(snapRes.value.goal_evaluations, 3));
        } else if (isLikelyVpnOrNetworkError(snapRes.reason)) {
          sawNetErr = true;
        }

        if (sawNetErr) {
          void recheck();
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [serverUrl, recheck]
  );

  useEffect(() => {
    void loadData();
  }, [loadData, refreshNonce]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadData();
            }}
            tintColor={Colors.rust}
          />
        }
      >
        {/* Ruhiger Kopf */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <Text style={styles.wordmark}>
              Was Wo <Text style={styles.wordmarkLight}>Wann</Text>
            </Text>
            <ConnectionBeacon offline={vpnOffline} checking={checking} />
          </View>
          <Pressable
            onPress={() => router.push("/settings")}
            hitSlop={10}
            accessibilityLabel="Einstellungen"
            style={({ pressed }) => [styles.settingsBtn, pressed && styles.pressed]}
          >
            <Ionicons name="settings-outline" size={20} color={Colors.ink} />
          </Pressable>
        </View>

        {vpnOffline ? (
          <VpnNoticeBanner
            checking={checking}
            onRetry={() => {
              void recheck().then((ok) => {
                if (ok) {
                  setRefreshing(true);
                  void loadData();
                }
              });
            }}
          />
        ) : null}

        {/* 1 klare Hauptaktion */}
        <Pressable
          onPress={() => router.push("/capture")}
          style={({ pressed }) => [
            styles.captureCard,
            CardShadow,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.captureIconWrap}>
            <Ionicons name="camera-outline" size={24} color={Colors.inverse} />
          </View>
          <View style={styles.captureCopy}>
            <Text style={styles.captureTitle}>+ Fund festhalten</Text>
            <Text style={styles.captureSub}>
              Foto aufnehmen oder wählen · Standort optional per GPS
            </Text>
          </View>
          <Ionicons name="arrow-forward" size={20} color={Colors.rust} />
        </Pressable>

        {loading && recentObs.length === 0 && focusGoals.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={Colors.rust} />
          </View>
        ) : null}

        {/* Fokus-Ziele (max. 3) */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Im Fokus</Text>
            <Pressable onPress={() => router.push("/(tabs)/zukunft")} hitSlop={8}>
              <Text style={styles.sectionLink}>Zukunft →</Text>
            </Pressable>
          </View>

          {focusGoals.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                Keine aktiven Ziele. Im Tab „Zukunft“ kannst du Ziele anlegen.
              </Text>
            </View>
          ) : (
            <View style={styles.cardList}>
              {focusGoals.map((goal) => (
                <Pressable
                  key={goal.goal_id}
                  onPress={() =>
                    router.push({
                      pathname: "/zukunft/ziel/[id]",
                      params: { id: goal.goal_id },
                    })
                  }
                  style={({ pressed }) => [styles.goalCard, pressed && styles.pressed]}
                >
                  <View style={styles.goalTop}>
                    <StatusPill status={goal.status} compact />
                    <Text style={styles.goalProb}>
                      {formatProbability(goal.goal_probability)}
                    </Text>
                  </View>
                  <Text style={styles.goalTitle} numberOfLines={1}>
                    {goal.label}
                  </Text>
                  {goal.summary ? (
                    <Text style={styles.goalSummary} numberOfLines={2}>
                      {goal.summary}
                    </Text>
                  ) : null}
                </Pressable>
              ))}
            </View>
          )}
        </View>

        {/* Zuletzt beobachtet (max. 3) */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              Zuletzt beobachtet{totalObs > 0 ? ` (${totalObs})` : ""}
            </Text>
            <Pressable onPress={() => router.push("/(tabs)/funde")} hitSlop={8}>
              <Text style={styles.sectionLink}>Alle →</Text>
            </Pressable>
          </View>

          {recentObs.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                Noch keine Funde geladen. Halte oben deinen ersten Fund fest.
              </Text>
            </View>
          ) : (
            <View style={styles.recentCard}>
              {recentObs.map((obs, idx) => {
                const thumb = resolveMediaUrl(serverUrl, obs.thumbnail_url);
                return (
                  <Pressable
                    key={obs.id}
                    onPress={() =>
                      router.push({ pathname: "/fund/[id]", params: { id: obs.id } })
                    }
                    style={({ pressed }) => [
                      styles.recentRow,
                      idx > 0 && styles.recentRowBorder,
                      pressed && styles.pressed,
                    ]}
                  >
                    {thumb ? (
                      <Image source={{ uri: thumb }} style={styles.thumb} />
                    ) : (
                      <View style={[styles.thumb, styles.thumbPlaceholder]}>
                        <Ionicons name="leaf-outline" size={18} color={Colors.muted} />
                      </View>
                    )}
                    <View style={styles.recentBody}>
                      <Text style={styles.recentTitle} numberOfLines={1}>
                        {obs.title || "Unbenannter Fund"}
                      </Text>
                      <Text style={styles.recentMeta} numberOfLines={1}>
                        {obs.category} · {formatRelativeTime(obs.observed_at)}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={Colors.control} />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.paper,
  },
  content: {
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  wordmark: {
    fontFamily: Fonts.serif,
    fontSize: 24,
    color: Colors.ink,
    letterSpacing: -0.4,
  },
  wordmarkLight: {
    color: Colors.muted,
  },
  settingsBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.line,
    backgroundColor: Colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  captureCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.lineStrong,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  captureIconWrap: {
    width: 46,
    height: 46,
    borderRadius: Radius.md,
    backgroundColor: Colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  captureCopy: {
    flex: 1,
    gap: 2,
  },
  captureTitle: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: Colors.ink,
  },
  captureSub: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.muted,
    lineHeight: 18,
  },
  loadingWrap: {
    paddingVertical: 12,
    alignItems: "center",
  },
  section: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontFamily: Fonts.serif,
    fontSize: 19,
    color: Colors.ink,
  },
  sectionLink: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: "600",
    color: Colors.rust,
  },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  emptyText: {
    fontFamily: Fonts.sans,
    fontSize: 14,
    color: Colors.muted,
    lineHeight: 20,
  },
  cardList: {
    gap: 10,
  },
  goalCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: 14,
    gap: 6,
  },
  goalTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  goalProb: {
    fontFamily: Fonts.mono,
    fontSize: 13,
    fontWeight: "600",
    color: Colors.ink,
  },
  goalTitle: {
    fontFamily: Fonts.sans,
    fontSize: 15,
    fontWeight: "700",
    color: Colors.ink,
  },
  goalSummary: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.muted,
    lineHeight: 18,
  },
  recentCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    overflow: "hidden",
  },
  recentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
  },
  recentRowBorder: {
    borderTopWidth: 1,
    borderTopColor: Colors.line,
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceSubtle,
  },
  thumbPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  recentBody: {
    flex: 1,
    gap: 3,
  },
  recentTitle: {
    fontFamily: Fonts.sans,
    fontSize: 15,
    fontWeight: "600",
    color: Colors.ink,
  },
  recentMeta: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.muted,
  },
  pressed: {
    opacity: 0.78,
  },
});
