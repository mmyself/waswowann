import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { mobileApi } from "@/src/api/client";
import { StatusPill } from "@/src/components/StatusPill";
import { useConnection } from "@/src/context/ConnectionContext";
import { Colors, Fonts, Radius, Spacing } from "@/src/theme/wasWoWann";
import type { EscalationAction, GoalEvaluation, MetaCoreState } from "@/src/types/waswowann";
import { dimensionLabel, formatProbability } from "@/src/utils/formatters";

export default function ZielDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const goalId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { serverUrl, triggerRefresh } = useConnection();

  const [goal, setGoal] = useState<GoalEvaluation | null>(null);
  const [goalState, setGoalState] = useState<MetaCoreState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [measValue, setMeasValue] = useState("");
  const [measSigma, setMeasSigma] = useState("5");
  const [measUnit, setMeasUnit] = useState("");

  const [boundsOpen, setBoundsOpen] = useState(false);
  const [targetMin, setTargetMin] = useState("");
  const [targetMax, setTargetMax] = useState("");

  const loadGoal = useCallback(async () => {
    try {
      const snap = await mobileApi.zukunftsgraphSnapshot(serverUrl);
      const found = snap.goal_evaluations.find((g) => g.goal_id === goalId) || null;
      const st = snap.states.find((s) => s.id === goalId) || null;
      setGoal(found);
      setGoalState(st);
      if (st) {
        setMeasUnit(st.value_unit || "");
        setTargetMin(st.target_min !== null ? String(st.target_min) : "");
        setTargetMax(st.target_max !== null ? String(st.target_max) : "");
      }
    } finally {
      setLoading(false);
    }
  }, [serverUrl, goalId]);

  useEffect(() => {
    void loadGoal();
  }, [loadGoal]);

  const runEscalation = async (
    action: EscalationAction,
    paramsObj: Record<string, unknown> = {}
  ) => {
    if (!goal || busy) return;
    setBusy(true);
    try {
      const res = await mobileApi.resolveEscalation(serverUrl, goal.goal_id, action, paramsObj);
      triggerRefresh();
      await loadGoal();
      Alert.alert("Aktualisiert", res.feedback.summary || "Aktion ausgeführt.");
      if (action === "abort_goal") {
        router.back();
      }
    } catch (err) {
      Alert.alert("Fehler", err instanceof Error ? err.message : "Aktion fehlgeschlagen.");
    } finally {
      setBusy(false);
    }
  };

  const handleAbort = () => {
    Alert.alert(
      "Ziel abbrechen?",
      "Belegte Ressourcen und geplante Schritte dieses Ziels werden sauber freigegeben.",
      [
        { text: "Zurück", style: "cancel" },
        {
          text: "Ziel abbrechen",
          style: "destructive",
          onPress: () => void runEscalation("abort_goal"),
        },
      ]
    );
  };

  const handleRecordMeasurement = async () => {
    if (!goal || busy) return;
    const val = Number(measValue.replace(",", "."));
    if (!Number.isFinite(val)) {
      Alert.alert("Ungültiger Wert", "Bitte eine Zahl für den Messwert eingeben.");
      return;
    }
    const sig = Number(measSigma.replace(",", "."));
    setBusy(true);
    try {
      const res = await mobileApi.recordMetaObservation(serverUrl, {
        entity_id: goal.entity_id,
        property_name: goal.property_name,
        label: `${goal.label} (Messung)`,
        value_num: val,
        value_sigma: Number.isFinite(sig) && sig >= 0 ? sig : 0,
        value_unit: measUnit.trim(),
      });
      setMeasValue("");
      triggerRefresh();
      await loadGoal();
      Alert.alert("Messwert gespeichert", res.feedback.summary);
    } catch (err) {
      Alert.alert("Fehler", err instanceof Error ? err.message : "Speichern fehlgeschlagen.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBounds = async () => {
    if (!goal || busy) return;
    setBusy(true);
    try {
      const parsedMin = targetMin.trim() ? Number(targetMin.replace(",", ".")) : null;
      const parsedMax = targetMax.trim() ? Number(targetMax.replace(",", ".")) : null;
      await mobileApi.updateMetaGoal(serverUrl, goal.goal_id, {
        target_min: parsedMin !== null && Number.isFinite(parsedMin) ? parsedMin : null,
        target_max: parsedMax !== null && Number.isFinite(parsedMax) ? parsedMax : null,
      });
      setBoundsOpen(false);
      triggerRefresh();
      await loadGoal();
    } catch (err) {
      Alert.alert("Fehler", err instanceof Error ? err.message : "Grenzen nicht gespeichert.");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !goal) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.rust} />
      </View>
    );
  }

  if (!goal) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Ziel nicht gefunden.</Text>
      </View>
    );
  }

  const dims = Object.entries(goal.dimension_probs || {});

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Kopf */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <StatusPill status={goal.status} />
          <Text style={styles.probLarge}>{formatProbability(goal.goal_probability)}</Text>
        </View>
        <Text style={styles.title}>{goal.label}</Text>
        {goal.summary ? <Text style={styles.summary}>{goal.summary}</Text> : null}

        {/* 4 Dimensionsbalken */}
        <View style={styles.dimsWrap}>
          {dims.map(([dim, prob]) => {
            const isBroken = goal.broken_dimensions.includes(dim);
            const pct = Math.round(Math.max(0, Math.min(1, prob)) * 100);
            return (
              <View key={dim} style={styles.dimRow}>
                <Text style={[styles.dimLabel, isBroken && styles.dimBroken]}>
                  {dimensionLabel(dim)}
                </Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { width: `${pct}%` },
                      isBroken && styles.barFillBroken,
                    ]}
                  />
                </View>
                <Text style={[styles.dimPct, isBroken && styles.dimBroken]}>{pct}%</Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* Eskalation & Auswege */}
      {goal.status !== "cancelled" ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Handlungsoptionen</Text>

          {goal.alternative_branches?.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.subLabel}>Alternativen Zweig wählen</Text>
              {goal.alternative_branches.map((branch) => (
                <Pressable
                  key={branch.branch_key}
                  disabled={busy || branch.is_selected}
                  onPress={() =>
                    void runEscalation("switch_branch", { branch_key: branch.branch_key })
                  }
                  style={[styles.branchBtn, branch.is_selected && styles.branchBtnActive]}
                >
                  <Text style={styles.branchTitle}>
                    {branch.transformation_name} ({formatProbability(branch.goal_probability)})
                  </Text>
                  <Text style={styles.branchMeta}>
                    {branch.is_selected ? "Aktiv" : "Wechseln →"}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.actionRow}>
            <Pressable
              disabled={busy}
              onPress={() => void runEscalation("widen_tolerance", { factor: 1.35 })}
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryBtnText}>Toleranz lockern</Text>
            </Pressable>
            <Pressable
              disabled={busy}
              onPress={handleAbort}
              style={styles.dangerBtn}
            >
              <Text style={styles.dangerBtnText}>Abbrechen</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Live-Messwert erfassen */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Echte Messung nachtragen</Text>
        <Text style={styles.muted}>
          Kalibriert Vorlagen automatisch von Bauchgefühl (ai_prior) auf echte Erfahrung (measured).
        </Text>
        <View style={styles.twoCol}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.subLabel}>Messwert</Text>
            <TextInput
              value={measValue}
              onChangeText={setMeasValue}
              placeholder="z. B. 240"
              keyboardType="decimal-pad"
              style={styles.input}
            />
          </View>
          <View style={{ width: 90, gap: 4 }}>
            <Text style={styles.subLabel}>± Unsich.</Text>
            <TextInput
              value={measSigma}
              onChangeText={setMeasSigma}
              placeholder="5"
              keyboardType="decimal-pad"
              style={styles.input}
            />
          </View>
          <View style={{ width: 72, gap: 4 }}>
            <Text style={styles.subLabel}>Einheit</Text>
            <TextInput
              value={measUnit}
              onChangeText={setMeasUnit}
              placeholder="g"
              autoCapitalize="none"
              style={styles.input}
            />
          </View>
        </View>
        <Pressable
          onPress={() => void handleRecordMeasurement()}
          disabled={busy || !measValue.trim()}
          style={({ pressed }) => [
            styles.primaryBtn,
            (!measValue.trim() || busy) && { opacity: 0.45 },
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.primaryBtnText}>Messung speichern</Text>
        </Pressable>
      </View>

      {/* Ziel-Grenzen anpassen (eingeklappt) */}
      <View style={styles.card}>
        <Pressable onPress={() => setBoundsOpen((v) => !v)} style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Zielgrenzen anpassen</Text>
          <Ionicons
            name={boundsOpen ? "chevron-up" : "chevron-down"}
            size={18}
            color={Colors.muted}
          />
        </Pressable>
        {boundsOpen ? (
          <View style={{ gap: 10, marginTop: 6 }}>
            <View style={styles.twoCol}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.subLabel}>Minimum ({goalState?.value_unit || ""})</Text>
                <TextInput
                  value={targetMin}
                  onChangeText={setTargetMin}
                  keyboardType="decimal-pad"
                  placeholder="—"
                  style={styles.input}
                />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.subLabel}>Maximum ({goalState?.value_unit || ""})</Text>
                <TextInput
                  value={targetMax}
                  onChangeText={setTargetMax}
                  keyboardType="decimal-pad"
                  placeholder="—"
                  style={styles.input}
                />
              </View>
            </View>
            <Pressable onPress={() => void handleSaveBounds()} style={styles.secondaryBtn}>
              <Text style={styles.secondaryBtnText}>Grenzen übernehmen</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.paper },
  content: { padding: Spacing.md, gap: Spacing.md, paddingBottom: Spacing.xl },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Colors.paper },
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: 10,
  },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  probLarge: { fontFamily: Fonts.mono, fontSize: 18, fontWeight: "700", color: Colors.ink },
  title: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.ink },
  summary: { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 20, color: Colors.muted },
  dimsWrap: { gap: 8, marginTop: 4 },
  dimRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dimLabel: { width: 92, fontFamily: Fonts.mono, fontSize: 11, color: Colors.ink },
  dimBroken: { color: Colors.brokenText, fontWeight: "700" },
  barTrack: {
    flex: 1,
    height: 7,
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 4,
    overflow: "hidden",
  },
  barFill: { height: "100%", backgroundColor: Colors.ink },
  barFillBroken: { backgroundColor: Colors.brokenText },
  dimPct: { width: 36, textAlign: "right", fontFamily: Fonts.mono, fontSize: 11, color: Colors.ink },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 17, color: Colors.ink },
  subLabel: { fontFamily: Fonts.mono, fontSize: 10, color: Colors.muted, textTransform: "uppercase" },
  muted: { fontFamily: Fonts.sans, fontSize: 13, color: Colors.muted, lineHeight: 18 },
  branchBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 10,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.lineStrong,
    backgroundColor: Colors.paper,
  },
  branchBtnActive: { borderColor: Colors.onTrackBorder, backgroundColor: Colors.onTrackBg },
  branchTitle: { fontFamily: Fonts.sans, fontSize: 13, fontWeight: "600", color: Colors.ink, flex: 1 },
  branchMeta: { fontFamily: Fonts.mono, fontSize: 11, color: Colors.rust },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  secondaryBtn: {
    flex: 1,
    minHeight: 42,
    borderWidth: 1,
    borderColor: Colors.lineStrong,
    borderRadius: Radius.sm,
    backgroundColor: Colors.paper,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { fontFamily: Fonts.sans, fontSize: 13, fontWeight: "600", color: Colors.ink },
  dangerBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: Colors.brokenBorder,
    borderRadius: Radius.sm,
    backgroundColor: Colors.brokenBg,
    alignItems: "center",
    justifyContent: "center",
  },
  dangerBtnText: { fontFamily: Fonts.sans, fontSize: 13, fontWeight: "600", color: Colors.brokenText },
  twoCol: { flexDirection: "row", gap: 8 },
  input: {
    backgroundColor: Colors.paper,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontFamily: Fonts.mono,
    fontSize: 13,
    color: Colors.ink,
  },
  primaryBtn: {
    minHeight: 44,
    backgroundColor: Colors.ink,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { fontFamily: Fonts.sans, fontSize: 14, fontWeight: "700", color: Colors.inverse },
  pressed: { opacity: 0.78 },
});
