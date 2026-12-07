import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { mobileApi } from "@/src/api/client";
import { useConnection } from "@/src/context/ConnectionContext";
import { Colors, Fonts, Radius, Spacing } from "@/src/theme/wasWoWann";
import type { ZukunftsgraphSnapshot } from "@/src/types/waswowann";
import { formatDateTime } from "@/src/utils/formatters";

export default function PeriodenScreen() {
  const { serverUrl } = useConnection();
  const [snapshot, setSnapshot] = useState<ZukunftsgraphSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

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

  if (loading && !snapshot) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.rust} />
      </View>
    );
  }

  const clocks = snapshot?.current_clocks ?? snapshot?.periodicity?.current_clocks ?? [];
  const candidates = (snapshot?.periodicity?.candidates ?? []).filter(
    (c) => c.status === "detected" || c.status === "weak"
  );
  const seasonal = snapshot?.seasonal_series ?? [];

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
      {/* Uhren im JETZT */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Uhren im JETZT</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.clocksRow}>
          {clocks.map((c) => (
            <View key={c.clock_id} style={styles.clockCard}>
              <Text style={styles.clockName}>{c.clock_name}</Text>
              <Text style={styles.clockLabel}>{c.label}</Text>
              <Text style={styles.clockDetail} numberOfLines={2}>
                {c.detail}
              </Text>
            </View>
          ))}
        </ScrollView>
      </View>

      {/* Erkannte Rhythmen */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Erkannte Rhythmen</Text>
        {snapshot?.periodicity?.summary ? (
          <Text style={styles.summary}>{snapshot.periodicity.summary}</Text>
        ) : null}

        {candidates.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              Noch keine statistisch signifikante Periode im Archiv erkannt.
            </Text>
          </View>
        ) : (
          candidates.map((cand) => (
            <View
              key={cand.clock_id}
              style={[
                styles.candCard,
                cand.status === "detected" && styles.candDetected,
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.candTitle}>{cand.clock_name}</Text>
                <Text style={styles.candBadge}>
                  {cand.status === "detected" ? "Erkannt" : "Schwach"} ·{" "}
                  {Math.round(cand.concentration * 100)} %
                </Text>
              </View>
              <Text style={styles.candMean}>{cand.mean_label}</Text>
              <Text style={styles.candDesc}>{cand.explanation}</Text>
              {cand.next_window_center_ms ? (
                <Text style={styles.candNext}>
                  Nächstes Fenster: {formatDateTime(cand.next_window_center_ms)}
                </Text>
              ) : null}
            </View>
          ))
        )}
      </View>

      {/* Jahresübersicht */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Jahres-Übersicht ({seasonal.length})</Text>
        {seasonal.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>Keine datierten Saison-Einträge vorhanden.</Text>
          </View>
        ) : (
          seasonal.slice(0, 20).map((item) => (
            <View key={item.id} style={styles.seasonRow}>
              <View
                style={[
                  styles.seasonDot,
                  item.kind === "predicted" ? styles.dotPred : styles.dotObs,
                ]}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.seasonTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.seasonMeta}>
                  {item.date_label} · Tag {Math.round(item.day_of_year)} ·{" "}
                  {item.kind === "predicted" ? "Prognose" : "Beobachtet"}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.paper },
  content: { padding: Spacing.md, gap: Spacing.lg, paddingBottom: Spacing.xl },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Colors.paper },
  section: { gap: 10 },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 19, color: Colors.ink },
  summary: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, color: Colors.muted },
  clocksRow: { gap: 10 },
  clockCard: {
    width: 155,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: 12,
    gap: 4,
  },
  clockName: { fontFamily: Fonts.mono, fontSize: 10, color: Colors.muted, textTransform: "uppercase" },
  clockLabel: { fontFamily: Fonts.sans, fontSize: 14, fontWeight: "700", color: Colors.ink },
  clockDetail: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  emptyText: { fontFamily: Fonts.sans, fontSize: 13, color: Colors.muted },
  candCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: 12,
    gap: 4,
  },
  candDetected: { borderColor: Colors.onTrackBorder, backgroundColor: Colors.onTrackBg },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  candTitle: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: "700", color: Colors.ink },
  candBadge: { fontFamily: Fonts.mono, fontSize: 11, color: Colors.onTrackText },
  candMean: { fontFamily: Fonts.mono, fontSize: 12, color: Colors.rust },
  candDesc: { fontFamily: Fonts.sans, fontSize: 13, color: Colors.muted },
  candNext: { fontFamily: Fonts.mono, fontSize: 11, color: Colors.ink, marginTop: 2 },
  seasonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.sm,
    padding: 10,
  },
  seasonDot: { width: 10, height: 10, borderRadius: 5 },
  dotObs: { backgroundColor: Colors.rust },
  dotPred: { backgroundColor: Colors.predictedBg, borderWidth: 2, borderColor: Colors.predictedText },
  seasonTitle: { fontFamily: Fonts.sans, fontSize: 14, fontWeight: "600", color: Colors.ink },
  seasonMeta: { fontFamily: Fonts.mono, fontSize: 11, color: Colors.muted },
});
