import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { mobileApi } from "@/src/api/client";
import { useConnection } from "@/src/context/ConnectionContext";
import { Colors, Fonts, Radius, Spacing } from "@/src/theme/wasWoWann";
import type { TemplateCatalogItem, TemplateMaturity } from "@/src/types/waswowann";
import { formatDuration } from "@/src/utils/formatters";

const MATURITIES: { id: TemplateMaturity | "all"; label: string }[] = [
  { id: "all", label: "Alle" },
  { id: "ai_prior", label: "Bauchgefühl (ai_prior)" },
  { id: "calibrated", label: "Kalibriert" },
  { id: "proven", label: "Bewährt" },
];

export default function VorlagenScreen() {
  const { serverUrl } = useConnection();
  const [items, setItems] = useState<TemplateCatalogItem[]>([]);
  const [query, setQuery] = useState("");
  const [maturity, setMaturity] = useState<TemplateMaturity | "all">("all");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadTemplates = useCallback(
    async () => {
      try {
        const res = await mobileApi.templates(serverUrl, {
          query: query.trim() || undefined,
          maturity: maturity === "all" ? undefined : maturity,
          only_roots: true,
        });
        setItems(res.templates);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [serverUrl, query, maturity]
  );

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void loadTemplates();
          }}
          tintColor={Colors.rust}
        />
      }
    >
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Vorlage oder Art suchen (z. B. Hericium)…"
        placeholderTextColor={Colors.control}
        style={styles.searchInput}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {MATURITIES.map((m) => {
          const active = maturity === m.id;
          return (
            <Pressable
              key={m.id}
              onPress={() => setMaturity(m.id)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {m.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading && items.length === 0 ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={Colors.rust} />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>Keine passenden Vorlagen gefunden.</Text>
        </View>
      ) : (
        items.map((item) => {
          const tpl = item.template;
          const prof = item.profile;
          const isOpen = Boolean(expanded[tpl.id]);
          return (
            <Pressable
              key={tpl.id}
              onPress={() =>
                setExpanded((prev) => ({ ...prev, [tpl.id]: !prev[tpl.id] }))
              }
              style={styles.card}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.badge}>
                  {prof.domain} · {prof.maturity}
                </Text>
                <Ionicons
                  name={isOpen ? "chevron-up" : "chevron-down"}
                  size={16}
                  color={Colors.muted}
                />
              </View>
              <Text style={styles.title}>{tpl.name}</Text>
              {prof.scientific_name ? (
                <Text style={styles.sci}>{prof.scientific_name}</Text>
              ) : null}
              <Text style={styles.meta}>
                Dauer: {formatDuration(prof.total_duration_seconds ?? tpl.duration_seconds)} ·{" "}
                {prof.observations_count} Beobachtung
                {prof.observations_count === 1 ? "" : "en"}
              </Text>

              {isOpen ? (
                <View style={styles.details}>
                  {prof.ontology_id ? (
                    <Text style={styles.detailLine}>Ontologie: {prof.ontology_id}</Text>
                  ) : null}
                  {prof.aliases?.length ? (
                    <Text style={styles.detailLine}>
                      Aliase: {prof.aliases.join(", ")}
                    </Text>
                  ) : null}
                  {prof.produces_property ? (
                    <Text style={styles.detailLine}>
                      Ergebnis: {prof.produces_property}{" "}
                      {prof.expected_output_num !== null
                        ? `(${prof.expected_output_num}${prof.expected_output_sigma ? ` ± ${prof.expected_output_sigma}` : ""} ${prof.produces_unit})`
                        : ""}
                    </Text>
                  ) : null}
                  {item.children?.length ? (
                    <Text style={styles.detailLine}>
                      Unterschritte: {item.children.map((c) => c.template.name).join(" → ")}
                    </Text>
                  ) : null}
                  {prof.evidence_refs?.length ? (
                    <View style={{ gap: 4, marginTop: 4 }}>
                      <Text style={styles.subLabel}>Literatur</Text>
                      {prof.evidence_refs.map((ref, idx) => (
                        <Text
                          key={idx}
                          style={styles.link}
                          onPress={() => {
                            if (/^https?:\/\//i.test(ref.ref)) {
                              void Linking.openURL(ref.ref);
                            }
                          }}
                        >
                          ↗ {ref.label || ref.ref}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : null}
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.paper },
  content: { padding: Spacing.md, gap: 10, paddingBottom: Spacing.xl },
  searchInput: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Fonts.sans,
    fontSize: 14,
    color: Colors.ink,
  },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.line,
    backgroundColor: Colors.surface,
  },
  chipActive: { backgroundColor: Colors.ink, borderColor: Colors.ink },
  chipText: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  chipTextActive: { color: Colors.inverse, fontWeight: "600" },
  loadingWrap: { paddingVertical: 24, alignItems: "center" },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  emptyText: { fontFamily: Fonts.sans, fontSize: 14, color: Colors.muted },
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: 14,
    gap: 5,
  },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  badge: { fontFamily: Fonts.mono, fontSize: 10, color: Colors.rust, textTransform: "uppercase" },
  title: { fontFamily: Fonts.serif, fontSize: 18, color: Colors.ink },
  sci: { fontFamily: Fonts.serif, fontStyle: "italic", fontSize: 13, color: Colors.muted },
  meta: { fontFamily: Fonts.mono, fontSize: 11, color: Colors.muted },
  details: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.line,
    gap: 4,
  },
  detailLine: { fontFamily: Fonts.sans, fontSize: 13, color: Colors.ink, lineHeight: 18 },
  subLabel: { fontFamily: Fonts.mono, fontSize: 10, color: Colors.muted, textTransform: "uppercase" },
  link: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.rust, textDecorationLine: "underline" },
});
