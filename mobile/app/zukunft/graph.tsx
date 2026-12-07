import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { mobileApi } from "@/src/api/client";
import { useConnection } from "@/src/context/ConnectionContext";
import { Colors, Fonts, Radius, Spacing } from "@/src/theme/wasWoWann";
import type { MetaCoreState, MetaCoreTransformation, ZukunftsgraphSnapshot } from "@/src/types/waswowann";
import { formatDuration } from "@/src/utils/formatters";

export default function GraphScreen() {
  const { serverUrl } = useConnection();
  const [snapshot, setSnapshot] = useState<ZukunftsgraphSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const loadData = useCallback(
    async () => {
      try {
        const res = await mobileApi.zukunftsgraphSnapshot(serverUrl);
        setSnapshot(res);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [serverUrl]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const { topLevel, childrenMap, stateById } = useMemo(() => {
    const txs = (snapshot?.transformations ?? []).filter((t) => t.modality !== "template");
    const tops: MetaCoreTransformation[] = [];
    const children: Record<string, MetaCoreTransformation[]> = {};
    for (const t of txs) {
      if (!t.parent_id) {
        tops.push(t);
      } else {
        if (!children[t.parent_id]) children[t.parent_id] = [];
        children[t.parent_id].push(t);
      }
    }
    const states: Record<string, MetaCoreState> = {};
    for (const s of snapshot?.states ?? []) states[s.id] = s;
    return { topLevel: tops, childrenMap: children, stateById: states };
  }, [snapshot]);

  const outputsForTx = (txId: string): MetaCoreState[] => {
    if (!snapshot) return [];
    return snapshot.edges
      .filter((e) => e.transformation_id === txId && e.direction === "out")
      .map((e) => stateById[e.state_id])
      .filter((s): s is MetaCoreState => Boolean(s));
  };

  if (loading && !snapshot) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.rust} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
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
      <Text style={styles.lead}>
        Nur die groben Hauptschritte stehen vorne. Tippe auf eine Karte, um verschachtelte Unterschritte aufzuklappen.
      </Text>

      {topLevel.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>Noch keine Prozessketten vorhanden.</Text>
        </View>
      ) : (
        topLevel.map((tx) => {
          const kids = childrenMap[tx.id] || [];
          const expanded = Boolean(expandedIds[tx.id]);
          const outputs = outputsForTx(tx.id);
          const isPlanned = tx.modality === "planned";
          const isCancelled = tx.modality === "cancelled";

          return (
            <View
              key={tx.id}
              style={[
                styles.txCard,
                isPlanned && styles.txPlanned,
                isCancelled && styles.txCancelled,
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.badge}>
                  {tx.driver === "nature" ? "Natur" : "Akteur"} ·{" "}
                  {isPlanned ? "Geplant" : isCancelled ? "Abgebrochen" : "Passiert"}
                </Text>
                <Text style={styles.duration}>
                  {formatDuration(tx.duration_seconds, tx.duration_sigma_seconds)}
                </Text>
              </View>

              <Text style={styles.txTitle}>{tx.name}</Text>

              {outputs.length > 0 ? (
                <View style={styles.outputsWrap}>
                  {outputs.map((st) => (
                    <View
                      key={st.id}
                      style={[
                        styles.outPill,
                        st.modality === "predicted" && styles.outPillPredicted,
                      ]}
                    >
                      <Text style={styles.outText}>
                        → {st.label || st.property_name}
                        {st.value_num !== null
                          ? ` (${st.value_num}${st.value_sigma ? ` ± ${st.value_sigma}` : ""} ${st.value_unit})`
                          : ""}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {kids.length > 0 ? (
                <Pressable
                  onPress={() =>
                    setExpandedIds((prev) => ({ ...prev, [tx.id]: !prev[tx.id] }))
                  }
                  style={styles.expandBtn}
                >
                  <Ionicons
                    name={expanded ? "chevron-up" : "chevron-down"}
                    size={14}
                    color={Colors.ink}
                  />
                  <Text style={styles.expandText}>
                    {expanded
                      ? "Unterschritte ausblenden"
                      : `${kids.length} Unterschritt${kids.length === 1 ? "" : "e"} aufklappen`}
                  </Text>
                </Pressable>
              ) : null}

              {expanded && kids.length > 0 ? (
                <View style={styles.kidsList}>
                  {kids.map((k, idx) => (
                    <View key={k.id} style={styles.kidRow}>
                      <Text style={styles.kidIndex}>{idx + 1}.</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.kidName}>{k.name}</Text>
                        <Text style={styles.kidMeta}>
                          {k.driver === "nature" ? "Natur" : "Akteur"} ·{" "}
                          {formatDuration(k.duration_seconds, k.duration_sigma_seconds)}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.paper },
  content: { padding: Spacing.md, gap: 12, paddingBottom: Spacing.xl },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Colors.paper },
  lead: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, color: Colors.muted },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  emptyText: { fontFamily: Fonts.sans, fontSize: 14, color: Colors.muted },
  txCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.ink,
    borderRadius: Radius.md,
    padding: 14,
    gap: 8,
  },
  txPlanned: { borderStyle: "dashed", borderColor: Colors.muted },
  txCancelled: { borderStyle: "dotted", opacity: 0.6 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  badge: { fontFamily: Fonts.mono, fontSize: 10, color: Colors.rust, textTransform: "uppercase" },
  duration: { fontFamily: Fonts.mono, fontSize: 11, color: Colors.muted },
  txTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Colors.ink },
  outputsWrap: { gap: 4 },
  outPill: {
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  outPillPredicted: {
    backgroundColor: Colors.predictedBg,
    borderColor: Colors.predictedBorder,
  },
  outText: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.ink },
  expandBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    backgroundColor: Colors.surfaceSubtle,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    marginTop: 2,
  },
  expandText: { fontFamily: Fonts.mono, fontSize: 11, color: Colors.ink },
  kidsList: {
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.line,
    gap: 8,
  },
  kidRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  kidIndex: { fontFamily: Fonts.mono, fontSize: 12, color: Colors.rust, width: 20 },
  kidName: { fontFamily: Fonts.sans, fontSize: 13, fontWeight: "600", color: Colors.ink },
  kidMeta: { fontFamily: Fonts.mono, fontSize: 11, color: Colors.muted },
});
