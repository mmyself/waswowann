import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { isLikelyVpnOrNetworkError, mobileApi } from "@/src/api/client";
import { StatusPill } from "@/src/components/StatusPill";
import { VpnNoticeBanner } from "@/src/components/VpnNoticeBanner";
import { useConnection } from "@/src/context/ConnectionContext";
import { Colors, Fonts, Radius, Spacing } from "@/src/theme/wasWoWann";
import type { ZukunftsgraphSnapshot } from "@/src/types/waswowann";
import { formatProbability } from "@/src/utils/formatters";

export default function ZukunftScreen() {
  const router = useRouter();
  const { serverUrl, vpnOffline, checking, recheck, refreshNonce, triggerRefresh } =
    useConnection();

  const [snapshot, setSnapshot] = useState<ZukunftsgraphSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalEntityId, setGoalEntityId] = useState("");
  const [goalLabel, setGoalLabel] = useState("");
  const [goalProp, setGoalProp] = useState("harvest_ready");
  const [goalMin, setGoalMin] = useState("");
  const [goalUnit, setGoalUnit] = useState("g");
  const [creatingGoal, setCreatingGoal] = useState(false);
  const [goalError, setGoalError] = useState<string | null>(null);

  const loadSnapshot = useCallback(async () => {
    try {
      const res = await mobileApi.zukunftsgraphSnapshot(serverUrl);
      setSnapshot(res);
      if (!goalEntityId && res.entities.length > 0) {
        const firstWorldline = res.entities.find((e) => e.kind === "worldline");
        if (firstWorldline) setGoalEntityId(firstWorldline.id);
      }
    } catch (err) {
      if (isLikelyVpnOrNetworkError(err)) void recheck();
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [serverUrl, recheck, goalEntityId]);

  useEffect(() => {
    let active = true;
    mobileApi
      .zukunftsgraphSnapshot(serverUrl)
      .then((res) => {
        if (!active) return;
        setSnapshot(res);
        setGoalEntityId((prev) => {
          if (prev || res.entities.length === 0) return prev;
          return res.entities.find((e) => e.kind === "worldline")?.id || "";
        });
      })
      .catch((err) => {
        if (active && isLikelyVpnOrNetworkError(err)) void recheck();
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      });
    return () => {
      active = false;
    };
  }, [serverUrl, recheck, refreshNonce]);

  useFocusEffect(
    useCallback(() => {
      void loadSnapshot();
    }, [loadSnapshot])
  );

  const activeGoals = (snapshot?.goal_evaluations ?? []).filter(
    (g) => g.status !== "cancelled"
  );
  const topLevelTxCount = (snapshot?.transformations ?? []).filter(
    (t) => !t.parent_id && t.modality !== "template"
  ).length;
  const worldlineEntities = (snapshot?.entities ?? []).filter(
    (e) => e.kind === "worldline" && !e.archived
  );

  const handleCreateGoal = async () => {
    if (!goalEntityId || !goalLabel.trim()) {
      setGoalError("Bitte Weltlinie und Zielbezeichnung angeben.");
      return;
    }
    setCreatingGoal(true);
    setGoalError(null);
    try {
      const parsedMin = goalMin.trim() ? Number(goalMin.replace(",", ".")) : undefined;
      await mobileApi.createMetaGoal(serverUrl, {
        entity_id_or_obs_id: goalEntityId,
        property_name: goalProp.trim() || "harvest_ready",
        label: goalLabel.trim(),
        value_unit: goalUnit.trim(),
        target_min: Number.isFinite(parsedMin) ? parsedMin : undefined,
      });
      setGoalModalOpen(false);
      setGoalLabel("");
      setGoalMin("");
      triggerRefresh();
      await loadSnapshot();
    } catch (err) {
      setGoalError(err instanceof Error ? err.message : "Ziel konnte nicht angelegt werden.");
    } finally {
      setCreatingGoal(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadSnapshot();
            }}
            tintColor={Colors.rust}
          />
        }
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Zukunft</Text>
            <Text style={styles.subtitle}>Zielampeln zuerst, Details auf Wunsch</Text>
          </View>
          <Pressable
            onPress={() => setGoalModalOpen(true)}
            style={({ pressed }) => [styles.addGoalBtn, pressed && styles.pressed]}
          >
            <Ionicons name="add" size={16} color={Colors.inverse} />
            <Text style={styles.addGoalText}>Ziel</Text>
          </Pressable>
        </View>

        {vpnOffline ? (
          <VpnNoticeBanner checking={checking} onRetry={() => void recheck()} />
        ) : null}

        {loading && !snapshot ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={Colors.rust} />
          </View>
        ) : null}

        {/* Ebene 1: Ziel-Ampeln */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Ziel-Ampeln ({activeGoals.length})</Text>
          {activeGoals.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                Noch keine aktiven Ziele definiert. Tippe oben rechts auf „+ Ziel“.
              </Text>
            </View>
          ) : (
            <View style={styles.list}>
              {activeGoals.map((goal) => (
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
                    <StatusPill status={goal.status} />
                    <Text style={styles.probText}>
                      {formatProbability(goal.goal_probability)}
                    </Text>
                  </View>
                  <Text style={styles.goalTitle}>{goal.label}</Text>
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

        {/* Ebene 2: 3 klare Einstiegskarten in die Tiefe */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Tiefer einsteigen</Text>
          <View style={styles.list}>
            <Pressable
              onPress={() => router.push("/zukunft/graph")}
              style={({ pressed }) => [styles.drillCard, pressed && styles.pressed]}
            >
              <View style={styles.drillIcon}>
                <Ionicons name="git-network-outline" size={20} color={Colors.rust} />
              </View>
              <View style={styles.drillCopy}>
                <Text style={styles.drillTitle}>Prozessketten & Graph</Text>
                <Text style={styles.drillSub}>
                  {topLevelTxCount} Hauptschritte · Unterschritte aufklappbar
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Colors.control} />
            </Pressable>

            <Pressable
              onPress={() => router.push("/zukunft/perioden")}
              style={({ pressed }) => [styles.drillCard, pressed && styles.pressed]}
            >
              <View style={styles.drillIcon}>
                <Ionicons name="time-outline" size={20} color={Colors.rust} />
              </View>
              <View style={styles.drillCopy}>
                <Text style={styles.drillTitle}>Perioden & Jahresrad</Text>
                <Text style={styles.drillSub} numberOfLines={1}>
                  {snapshot?.periodicity?.summary || "8 Uhren im JETZT & 12-Monats-Überblick"}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Colors.control} />
            </Pressable>

            <Pressable
              onPress={() => router.push("/zukunft/vorlagen")}
              style={({ pressed }) => [styles.drillCard, pressed && styles.pressed]}
            >
              <View style={styles.drillIcon}>
                <Ionicons name="book-outline" size={20} color={Colors.rust} />
              </View>
              <View style={styles.drillCopy}>
                <Text style={styles.drillTitle}>Vorlagen-Katalog</Text>
                <Text style={styles.drillSub}>
                  Playbooks, Naturmodelle, Taxonomie & Literatur
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Colors.control} />
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {/* Schlankes Modal für neues Ziel */}
      <Modal
        visible={goalModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setGoalModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Neues Ziel anlegen</Text>
              <Pressable onPress={() => setGoalModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={Colors.muted} />
              </Pressable>
            </View>

            <Text style={styles.fieldLabel}>Weltlinie</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.entityChips}>
              {worldlineEntities.map((ent) => {
                const active = goalEntityId === ent.id;
                return (
                  <Pressable
                    key={ent.id}
                    onPress={() => setGoalEntityId(ent.id)}
                    style={[styles.entityChip, active && styles.entityChipActive]}
                  >
                    <Text style={[styles.entityChipText, active && styles.entityChipTextActive]}>
                      {ent.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={styles.fieldLabel}>Ziel-Bezeichnung</Text>
            <TextInput
              value={goalLabel}
              onChangeText={setGoalLabel}
              placeholder="z. B. Mindestens 200 g ernten"
              placeholderTextColor={Colors.control}
              style={styles.input}
            />

            <View style={styles.twoCol}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.fieldLabel}>Messgröße</Text>
                <TextInput
                  value={goalProp}
                  onChangeText={setGoalProp}
                  placeholder="harvest_ready"
                  placeholderTextColor={Colors.control}
                  autoCapitalize="none"
                  style={styles.input}
                />
              </View>
              <View style={{ width: 90, gap: 4 }}>
                <Text style={styles.fieldLabel}>Min-Wert</Text>
                <TextInput
                  value={goalMin}
                  onChangeText={setGoalMin}
                  placeholder="200"
                  placeholderTextColor={Colors.control}
                  keyboardType="decimal-pad"
                  style={styles.input}
                />
              </View>
              <View style={{ width: 70, gap: 4 }}>
                <Text style={styles.fieldLabel}>Einheit</Text>
                <TextInput
                  value={goalUnit}
                  onChangeText={setGoalUnit}
                  placeholder="g"
                  placeholderTextColor={Colors.control}
                  autoCapitalize="none"
                  style={styles.input}
                />
              </View>
            </View>

            {goalError ? <Text style={styles.errorText}>{goalError}</Text> : null}

            <Pressable
              onPress={() => void handleCreateGoal()}
              disabled={creatingGoal}
              style={({ pressed }) => [styles.submitBtn, pressed && styles.pressed]}
            >
              {creatingGoal ? (
                <ActivityIndicator color={Colors.inverse} />
              ) : (
                <Text style={styles.submitBtnText}>Ziel speichern</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>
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
  title: {
    fontFamily: Fonts.serif,
    fontSize: 26,
    color: Colors.ink,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.muted,
  },
  addGoalBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.ink,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.pill,
  },
  addGoalText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: "700",
    color: Colors.inverse,
  },
  loadingWrap: {
    paddingVertical: 20,
    alignItems: "center",
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    fontFamily: Fonts.serif,
    fontSize: 19,
    color: Colors.ink,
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
  },
  list: {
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
  probText: {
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
  drillCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: 14,
  },
  drillIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm,
    backgroundColor: Colors.rustSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  drillCopy: {
    flex: 1,
    gap: 2,
  },
  drillTitle: {
    fontFamily: Fonts.sans,
    fontSize: 15,
    fontWeight: "700",
    color: Colors.ink,
  },
  drillSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.muted,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(17,17,17,0.4)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    padding: Spacing.lg,
    gap: 12,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: Colors.ink,
  },
  fieldLabel: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.muted,
    textTransform: "uppercase",
  },
  entityChips: {
    gap: 8,
    paddingVertical: 2,
  },
  entityChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.line,
    backgroundColor: Colors.paper,
  },
  entityChipActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  entityChipText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.ink,
  },
  entityChipTextActive: {
    color: Colors.inverse,
    fontWeight: "600",
  },
  input: {
    backgroundColor: Colors.paper,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Fonts.sans,
    fontSize: 14,
    color: Colors.ink,
  },
  twoCol: {
    flexDirection: "row",
    gap: 8,
  },
  errorText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.brokenText,
  },
  submitBtn: {
    minHeight: 46,
    backgroundColor: Colors.ink,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  submitBtnText: {
    fontFamily: Fonts.sans,
    fontSize: 15,
    fontWeight: "700",
    color: Colors.inverse,
  },
  pressed: {
    opacity: 0.78,
  },
});
