import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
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
import { isLikelyVpnOrNetworkError, mobileApi, resolveMediaUrl } from "@/src/api/client";
import { MapWebView } from "@/src/components/MapWebView";
import { VpnNoticeBanner } from "@/src/components/VpnNoticeBanner";
import { useConnection } from "@/src/context/ConnectionContext";
import { Colors, Fonts, Radius, Spacing } from "@/src/theme/wasWoWann";
import {
  CATEGORIES,
  type ObservationSummary,
  type SpatialPrediction,
} from "@/src/types/waswowann";
import { environmentLabel, formatShortDate, formatSigmaMeters } from "@/src/utils/formatters";

export default function FundeScreen() {
  const router = useRouter();
  const { serverUrl, vpnOffline, checking, recheck, refreshNonce } = useConnection();

  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [filterOpen, setFilterOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("Alle");
  const [showEllipses, setShowEllipses] = useState(true);
  const [showPredictions, setShowPredictions] = useState(true);

  const [observations, setObservations] = useState<ObservationSummary[]>([]);
  const [predictions, setPredictions] = useState<SpatialPrediction[]>([]);
  const [mapSelectedId, setMapSelectedId] = useState<string | null>(null);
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
          setObservations(obsRes.value.items);
        } else if (isLikelyVpnOrNetworkError(obsRes.reason)) {
          sawNetErr = true;
        }
        if (snapRes.status === "fulfilled") {
          setPredictions(snapRes.value.spatial_predictions || []);
        } else if (isLikelyVpnOrNetworkError(snapRes.reason)) {
          sawNetErr = true;
        }
        if (sawNetErr) void recheck();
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return observations.filter((obs) => {
      if (selectedCategory !== "Alle" && obs.category !== selectedCategory) return false;
      if (q && !(obs.title || "").toLowerCase().includes(q) && !obs.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [observations, selectedCategory, query]);

  const mapSelectedObs = useMemo(
    () => filtered.find((o) => o.id === mapSelectedId) || null,
    [filtered, mapSelectedId]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      {/* Ruhiger Top-Header mit Umschalter Liste | Karte */}
      <View style={styles.topBar}>
        <View style={styles.segmented}>
          {(["list", "map"] as const).map((m) => {
            const active = viewMode === m;
            return (
              <Pressable
                key={m}
                onPress={() => setViewMode(m)}
                style={[styles.segBtn, active && styles.segBtnActive]}
              >
                <Text style={[styles.segText, active && styles.segTextActive]}>
                  {m === "list" ? "Liste" : "Karte"}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.topActions}>
          <Pressable
            onPress={() => setFilterOpen((v) => !v)}
            style={[styles.iconBtn, filterOpen && styles.iconBtnActive]}
            accessibilityLabel="Filter"
          >
            <Ionicons
              name="options-outline"
              size={19}
              color={filterOpen ? Colors.rust : Colors.ink}
            />
          </Pressable>
          <Pressable
            onPress={() => router.push("/capture")}
            style={styles.addBtn}
            accessibilityLabel="Fund hinzufügen"
          >
            <Ionicons name="add" size={20} color={Colors.inverse} />
          </Pressable>
        </View>
      </View>

      {filterOpen ? (
        <View style={styles.filterDrawer}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Suchen nach Titel oder Kategorie…"
            placeholderTextColor={Colors.control}
            style={styles.searchInput}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {["Alle", ...CATEGORIES].map((cat) => {
              const active = selectedCategory === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setSelectedCategory(cat)}
                  style={[styles.catChip, active && styles.catChipActive]}
                >
                  <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                    {cat}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {vpnOffline ? (
        <View style={styles.bannerWrap}>
          <VpnNoticeBanner checking={checking} onRetry={() => void recheck()} />
        </View>
      ) : null}

      {viewMode === "list" ? (
        loading && observations.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={Colors.rust} />
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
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
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>Keine Funde gefunden</Text>
                <Text style={styles.emptyText}>
                  {observations.length === 0
                    ? "Tippe oben rechts auf +, um deinen ersten Fund aufzunehmen."
                    : "Filter anpassen oder Suche leeren."}
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const thumb = resolveMediaUrl(serverUrl, item.thumbnail_url);
              return (
                <Pressable
                  onPress={() =>
                    router.push({ pathname: "/fund/[id]", params: { id: item.id } })
                  }
                  style={({ pressed }) => [styles.obsCard, pressed && styles.pressed]}
                >
                  {thumb ? (
                    <Image source={{ uri: thumb }} style={styles.obsThumb} />
                  ) : (
                    <View style={[styles.obsThumb, styles.obsThumbPlaceholder]}>
                      <Ionicons name="image-outline" size={20} color={Colors.muted} />
                    </View>
                  )}
                  <View style={styles.obsBody}>
                    <View style={styles.obsTopRow}>
                      <Text style={styles.obsCat}>{item.category}</Text>
                      <Text style={styles.obsDate}>{formatShortDate(item.observed_at)}</Text>
                    </View>
                    <Text style={styles.obsTitle} numberOfLines={1}>
                      {item.title || "Unbenannter Fund"}
                    </Text>
                    <Text style={styles.obsMeta} numberOfLines={1}>
                      {environmentLabel(item.environment)} · {item.media_count} Foto
                      {item.media_count === 1 ? "" : "s"}
                      {item.sigma_meters !== null
                        ? ` · ${formatSigmaMeters(item.sigma_meters)}`
                        : ""}
                    </Text>
                  </View>
                </Pressable>
              );
            }}
          />
        )
      ) : (
        <View style={styles.mapContainer}>
          <MapWebView
            observations={filtered}
            predictions={predictions}
            showEllipses={showEllipses}
            showPredictions={showPredictions}
            onSelectObservation={(id) => setMapSelectedId(id)}
          />

          {/* Kompakte Layer-Chips oben */}
          <View style={styles.mapLayerBar}>
            <Pressable
              onPress={() => setShowEllipses((v) => !v)}
              style={[styles.layerChip, showEllipses && styles.layerChipActive]}
            >
              <Text style={[styles.layerChipText, showEllipses && styles.layerChipTextActive]}>
                Unsicherheit
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setShowPredictions((v) => !v)}
              style={[styles.layerChip, showPredictions && styles.layerChipActive]}
            >
              <Text style={[styles.layerChipText, showPredictions && styles.layerChipTextActive]}>
                Prognosen
              </Text>
            </Pressable>
          </View>

          {mapSelectedObs ? (
            <Pressable
              onPress={() =>
                router.push({ pathname: "/fund/[id]", params: { id: mapSelectedObs.id } })
              }
              style={styles.mapPreviewCard}
            >
              <View style={styles.mapPreviewCopy}>
                <Text style={styles.obsCat}>{mapSelectedObs.category}</Text>
                <Text style={styles.obsTitle} numberOfLines={1}>
                  {mapSelectedObs.title}
                </Text>
                <Text style={styles.obsMeta}>
                  {formatShortDate(mapSelectedObs.observed_at)} · Tippen für Details
                </Text>
              </View>
              <Pressable
                onPress={() => setMapSelectedId(null)}
                hitSlop={10}
                style={styles.closePreview}
              >
                <Ionicons name="close" size={18} color={Colors.muted} />
              </Pressable>
            </Pressable>
          ) : null}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.paper,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.line,
  },
  segmented: {
    flexDirection: "row",
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: Radius.sm,
    padding: 3,
    borderWidth: 1,
    borderColor: Colors.line,
  },
  segBtn: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  segBtnActive: {
    backgroundColor: Colors.ink,
  },
  segText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: "600",
    color: Colors.muted,
  },
  segTextActive: {
    color: Colors.inverse,
  },
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.line,
    backgroundColor: Colors.paper,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtnActive: {
    borderColor: Colors.rustBorder,
    backgroundColor: Colors.rustSoft,
  },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.pill,
    backgroundColor: Colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  filterDrawer: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.line,
    padding: Spacing.md,
    gap: 10,
  },
  searchInput: {
    backgroundColor: Colors.paper,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: Fonts.sans,
    fontSize: 14,
    color: Colors.ink,
  },
  chipRow: {
    gap: 8,
  },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.line,
    backgroundColor: Colors.paper,
  },
  catChipActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  catChipText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: "600",
    color: Colors.muted,
  },
  catChipTextActive: {
    color: Colors.inverse,
  },
  bannerWrap: {
    padding: Spacing.md,
    paddingBottom: 0,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    padding: Spacing.md,
    gap: 10,
  },
  emptyBox: {
    padding: Spacing.lg,
    alignItems: "center",
    gap: 6,
  },
  emptyTitle: {
    fontFamily: Fonts.serif,
    fontSize: 19,
    color: Colors.ink,
  },
  emptyText: {
    fontFamily: Fonts.sans,
    fontSize: 14,
    color: Colors.muted,
    textAlign: "center",
  },
  obsCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: 10,
  },
  obsThumb: {
    width: 64,
    height: 64,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceSubtle,
  },
  obsThumbPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  obsBody: {
    flex: 1,
    gap: 3,
  },
  obsTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  obsCat: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    textTransform: "uppercase",
    color: Colors.rust,
    fontWeight: "600",
  },
  obsDate: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.muted,
  },
  obsTitle: {
    fontFamily: Fonts.sans,
    fontSize: 15,
    fontWeight: "700",
    color: Colors.ink,
  },
  obsMeta: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.muted,
  },
  mapContainer: {
    flex: 1,
    position: "relative",
  },
  mapLayerBar: {
    position: "absolute",
    top: 12,
    right: 12,
    flexDirection: "row",
    gap: 6,
  },
  layerChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.lineStrong,
  },
  layerChipActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  layerChipText: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.ink,
  },
  layerChipTextActive: {
    color: Colors.inverse,
  },
  mapPreviewCard: {
    position: "absolute",
    left: Spacing.md,
    right: Spacing.md,
    bottom: Spacing.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.lineStrong,
    borderRadius: Radius.md,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  mapPreviewCopy: {
    flex: 1,
    gap: 2,
  },
  closePreview: {
    padding: 4,
  },
  pressed: {
    opacity: 0.78,
  },
});
