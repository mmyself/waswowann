import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { mobileApi, resolveMediaUrl } from "@/src/api/client";
import { StatusPill } from "@/src/components/StatusPill";
import { useConnection } from "@/src/context/ConnectionContext";
import { Colors, Fonts, Radius, Spacing } from "@/src/theme/wasWoWann";
import {
  CATEGORIES,
  ENVIRONMENTS,
  type Category,
  type Environment,
  type MergeCandidate,
  type ObservationDetail,
  type WorldlineInspection,
} from "@/src/types/waswowann";
import {
  environmentLabel,
  formatCoords,
  formatDateTime,
  formatProbability,
  formatSigmaMeters,
} from "@/src/utils/formatters";

export default function FundDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const obsId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { serverUrl, triggerRefresh } = useConnection();

  const [detail, setDetail] = useState<ObservationDetail | null>(null);
  const [worldline, setWorldline] = useState<WorldlineInspection | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editCategory, setEditCategory] = useState<Category>("Unbekannt");
  const [editEnv, setEditEnv] = useState<Environment>("unknown");
  const [editDesc, setEditDesc] = useState("");
  const [saving, setSaving] = useState(false);

  const [question, setQuestion] = useState("");
  const [startingAi, setStartingAi] = useState(false);

  const [techExpanded, setTechExpanded] = useState(false);
  const [mergeCandidates, setMergeCandidates] = useState<MergeCandidate[] | null>(null);
  const [loadingMerge, setLoadingMerge] = useState(false);

  const loadAll = useCallback(
    async () => {
      if (!obsId) return;
      try {
        const [obsRes, wlRes] = await Promise.allSettled([
          mobileApi.observation(serverUrl, obsId),
          mobileApi.worldline(serverUrl, obsId),
        ]);
        if (obsRes.status === "fulfilled") {
          const d = obsRes.value;
          setDetail(d);
          setEditTitle(d.title);
          setEditCategory(d.category);
          setEditEnv(d.environment || "unknown");
          setEditDesc(d.description || "");
        }
        if (wlRes.status === "fulfilled") {
          setWorldline(wlRes.value);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [serverUrl, obsId]
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll])
  );

  // Poll while KI analysis is queued or running
  useEffect(() => {
    if (!detail) return;
    if (detail.gemini.status !== "queued" && detail.gemini.status !== "running") return;
    const t = setTimeout(() => void loadAll(), 2000);
    return () => clearTimeout(t);
  }, [detail, loadAll]);

  const handleSaveEdit = async () => {
    if (!detail || !editTitle.trim()) return;
    setSaving(true);
    try {
      const updated = await mobileApi.updateObservation(serverUrl, detail.id, {
        title: editTitle.trim(),
        category: editCategory,
        environment: editEnv,
        description: editDesc.trim(),
      });
      setDetail(updated);
      setEditing(false);
      triggerRefresh();
    } catch (err) {
      Alert.alert("Fehler", err instanceof Error ? err.message : "Speichern fehlgeschlagen.");
    } finally {
      setSaving(false);
    }
  };

  const handleStartAnalysis = async () => {
    if (!detail || startingAi) return;
    setStartingAi(true);
    try {
      await mobileApi.startAnalysis(serverUrl, detail.id, question);
      setQuestion("");
      await loadAll();
    } catch (err) {
      Alert.alert("Fehler", err instanceof Error ? err.message : "KI-Analyse fehlgeschlagen.");
    } finally {
      setStartingAi(false);
    }
  };

  const handleLoadMerge = async () => {
    if (!detail) return;
    setLoadingMerge(true);
    try {
      const res = await mobileApi.mergeCandidates(serverUrl, detail.id);
      setMergeCandidates(res.items);
    } catch (err) {
      Alert.alert("Fehler", err instanceof Error ? err.message : "Kandidaten nicht ladbar.");
    } finally {
      setLoadingMerge(false);
    }
  };

  const handleMerge = (cand: MergeCandidate) => {
    if (!detail) return;
    Alert.alert(
      "Funde zusammenführen?",
      `„${cand.title}“ (${cand.media_count} Fotos) wird in diesen Fund aufgenommen.`,
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Zusammenführen",
          onPress: async () => {
            try {
              const updated = await mobileApi.mergeObservation(serverUrl, detail.id, [
                cand.observation_id,
              ]);
              setDetail(updated);
              setMergeCandidates(null);
              triggerRefresh();
              await loadAll();
            } catch (err) {
              Alert.alert("Fehler", err instanceof Error ? err.message : "Merge fehlgeschlagen.");
            }
          },
        },
      ]
    );
  };

  if (loading && !detail) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.rust} />
      </View>
    );
  }

  if (!detail) {
    return (
      <View style={styles.center}>
        <Text style={styles.mutedText}>Fund konnte nicht geladen werden.</Text>
      </View>
    );
  }

  const aiRunning = detail.gemini.status === "queued" || detail.gemini.status === "running";

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void loadAll();
          }}
          tintColor={Colors.rust}
        />
      }
    >
      {/* Foto-Karussell */}
      {detail.media.length > 0 ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          style={styles.carousel}
        >
          {detail.media.map((m) => {
            const url = resolveMediaUrl(serverUrl, m.image_url);
            return (
              <View key={m.id} style={styles.photoSlide}>
                {url ? (
                  <Image source={{ uri: url }} style={styles.heroImage} resizeMode="cover" />
                ) : null}
              </View>
            );
          })}
        </ScrollView>
      ) : null}

      <View style={styles.body}>
        {/* Ebene 2: Kopf & Bearbeitung */}
        <View style={styles.titleBlock}>
          <View style={styles.rowBetween}>
            <Text style={styles.catLabel}>
              {detail.category} · {environmentLabel(detail.environment)}
            </Text>
            <Pressable onPress={() => setEditing((v) => !v)} hitSlop={8}>
              <Text style={styles.editLink}>{editing ? "Abbrechen" : "Bearbeiten"}</Text>
            </Pressable>
          </View>

          {editing ? (
            <View style={styles.editCard}>
              <TextInput
                value={editTitle}
                onChangeText={setEditTitle}
                style={styles.input}
                placeholder="Titel"
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {CATEGORIES.map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => setEditCategory(c)}
                    style={[styles.chip, editCategory === c && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, editCategory === c && styles.chipTextActive]}>
                      {c}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {ENVIRONMENTS.map((env) => (
                  <Pressable
                    key={env}
                    onPress={() => setEditEnv(env)}
                    style={[styles.chip, editEnv === env && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, editEnv === env && styles.chipTextActive]}>
                      {environmentLabel(env)}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <TextInput
                value={editDesc}
                onChangeText={setEditDesc}
                style={[styles.input, { minHeight: 72 }]}
                multiline
                placeholder="Beschreibung"
              />
              <Pressable
                onPress={() => void handleSaveEdit()}
                disabled={saving}
                style={styles.primaryBtn}
              >
                {saving ? (
                  <ActivityIndicator color={Colors.inverse} />
                ) : (
                  <Text style={styles.primaryBtnText}>Speichern</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <>
              <Text style={styles.title}>{detail.title}</Text>
              {detail.description ? (
                <Text style={styles.description}>{detail.description}</Text>
              ) : null}
            </>
          )}
        </View>

        {/* Foto ergänzen */}
        <Pressable
          onPress={() =>
            router.push({ pathname: "/capture", params: { observationId: detail.id } })
          }
          style={({ pressed }) => [styles.addPhotoBtn, pressed && styles.pressed]}
        >
          <Ionicons name="camera-outline" size={18} color={Colors.ink} />
          <Text style={styles.addPhotoText}>+ Foto / Messung ergänzen</Text>
        </Pressable>

        {/* 3 ruhige Fakten-Kacheln */}
        <View style={styles.factRow}>
          <View style={styles.factCard}>
            <Text style={styles.factLabel}>Wann</Text>
            <Text style={styles.factValue} numberOfLines={2}>
              {formatDateTime(detail.space_time.observed_at)}
            </Text>
          </View>
          <View style={styles.factCard}>
            <Text style={styles.factLabel}>Wo</Text>
            <Text style={styles.factValue} numberOfLines={2}>
              {formatCoords(
                detail.space_time.lat,
                detail.space_time.lon,
                detail.space_time.sigma_meters
              )}
            </Text>
          </View>
          <View style={styles.factCard}>
            <Text style={styles.factLabel}>Fotos</Text>
            <Text style={styles.factValue}>{detail.media_count}</Text>
          </View>
        </View>

        {/* Objekt-Chat Shortcut */}
        <Pressable
          onPress={() =>
            router.push({
              pathname: "/fund/[id]/chat",
              params: { id: detail.id, title: detail.title },
            })
          }
          style={({ pressed }) => [styles.jumpCard, pressed && styles.pressed]}
        >
          <View style={styles.jumpIcon}>
            <Ionicons name="chatbubble-ellipses-outline" size={20} color={Colors.rust} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.jumpTitle}>Objekt-Chat öffnen</Text>
            <Text style={styles.jumpSub}>
              Fragen stellen oder Messwert direkt im Kontext dieses Fundes einsprechen
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.control} />
        </Pressable>

        {/* KI-Bestimmung */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>KI-Bestimmung</Text>
            <Text style={styles.monoBadge}>
              {aiRunning
                ? "Läuft…"
                : detail.gemini.confidence !== null
                  ? `${Math.round(detail.gemini.confidence * 100)} %`
                  : detail.gemini.status}
            </Text>
          </View>

          {detail.gemini.result?.scientific_name ? (
            <Text style={styles.sciName}>{detail.gemini.result.scientific_name}</Text>
          ) : null}

          <Text style={styles.bodyText}>
            {detail.gemini.text || "Noch keine KI-Analyse vorhanden."}
          </Text>

          {detail.gemini.tags?.length ? (
            <View style={styles.tagsWrap}>
              {detail.gemini.tags.slice(0, 6).map((t) => (
                <View key={t} style={styles.tagPill}>
                  <Text style={styles.tagText}>{t}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.aiAskRow}>
            <TextInput
              value={question}
              onChangeText={setQuestion}
              placeholder="Rückfrage an die KI (optional)…"
              placeholderTextColor={Colors.control}
              style={[styles.input, { flex: 1 }]}
            />
            <Pressable
              onPress={() => void handleStartAnalysis()}
              disabled={startingAi || aiRunning}
              style={({ pressed }) => [styles.smallPrimaryBtn, pressed && styles.pressed]}
            >
              {startingAi || aiRunning ? (
                <ActivityIndicator color={Colors.inverse} size="small" />
              ) : (
                <Text style={styles.smallPrimaryText}>Prüfen</Text>
              )}
            </Pressable>
          </View>
        </View>

        {/* Weltlinie & Zukunft */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Weltlinie & Zukunft</Text>
          {!worldline ? (
            <Text style={styles.mutedText}>
              Noch keine Prognosen oder Ziele mit diesem Fund verknüpft.
            </Text>
          ) : (
            <View style={{ gap: 10 }}>
              {worldline.goal_evaluations.map((g) => (
                <Pressable
                  key={g.goal_id}
                  onPress={() =>
                    router.push({ pathname: "/zukunft/ziel/[id]", params: { id: g.goal_id } })
                  }
                  style={styles.subGoalRow}
                >
                  <StatusPill status={g.status} compact />
                  <Text style={styles.subGoalLabel} numberOfLines={1}>
                    {g.label}
                  </Text>
                  <Text style={styles.monoBadge}>{formatProbability(g.goal_probability)}</Text>
                </Pressable>
              ))}

              {worldline.future_predicted.length > 0 ? (
                <View style={{ gap: 6 }}>
                  <Text style={styles.subLabel}>Erwartete Zustände</Text>
                  {worldline.future_predicted.slice(0, 4).map((st) => (
                    <View key={st.id} style={styles.predRow}>
                      <Text style={styles.predTitle}>{st.label || st.property_name}</Text>
                      <Text style={styles.predMeta}>
                        {st.value_num !== null
                          ? `${st.value_num}${st.value_sigma ? ` ± ${st.value_sigma}` : ""} ${st.value_unit}`
                          : "—"}
                        {st.time_ms ? ` · ${formatDateTime(st.time_ms)}` : ""}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          )}
        </View>

        {/* Ebene 3: Technische Details (Standard zugeklappt) */}
        <View style={styles.card}>
          <Pressable
            onPress={() => setTechExpanded((v) => !v)}
            style={styles.rowBetween}
          >
            <Text style={styles.cardTitle}>Technische Details (EXIF, Kalman & Merge)</Text>
            <Ionicons
              name={techExpanded ? "chevron-up" : "chevron-down"}
              size={18}
              color={Colors.muted}
            />
          </Pressable>

          {techExpanded ? (
            <View style={{ gap: 12, marginTop: 6 }}>
              <Text style={styles.subLabel}>Einzel-Messungen ({detail.media.length})</Text>
              {detail.media.map((m) => (
                <View key={m.id} style={styles.mediaRow}>
                  <Text style={styles.mediaName} numberOfLines={1}>
                    {m.filename}
                  </Text>
                  <Text style={styles.mediaMeta}>
                    {m.lat !== null && m.lon !== null
                      ? formatCoords(m.lat, m.lon, m.effective_sigma_meters ?? m.sigma_meters)
                      : "Ohne GPS"}{" "}
                    · {m.location_source}
                    {m.kalman_outlier ? " · Ausreißer" : ""}
                  </Text>
                </View>
              ))}

              <Text style={styles.subLabel}>Ortsfusion</Text>
              <Text style={styles.mediaMeta}>
                Quelle: {detail.space_time.location_source} · σ ={" "}
                {formatSigmaMeters(detail.space_time.sigma_meters)} · Ausreißer:{" "}
                {detail.outlier_count ?? 0}
              </Text>

              <Pressable
                onPress={() => void handleLoadMerge()}
                disabled={loadingMerge}
                style={styles.secondaryBtn}
              >
                {loadingMerge ? (
                  <ActivityIndicator size="small" color={Colors.ink} />
                ) : (
                  <Text style={styles.secondaryBtnText}>Nachbar-Funde zum Zusammenführen suchen</Text>
                )}
              </Pressable>

              {mergeCandidates !== null ? (
                mergeCandidates.length === 0 ? (
                  <Text style={styles.mutedText}>Keine passenden Nachbar-Funde gefunden.</Text>
                ) : (
                  mergeCandidates.map((c) => (
                    <Pressable
                      key={c.observation_id}
                      onPress={() => handleMerge(c)}
                      style={styles.mergeRow}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.mediaName}>{c.title}</Text>
                        <Text style={styles.mediaMeta}>
                          {Math.round(c.distance_meters)} m entfernt · {c.media_count} Fotos
                        </Text>
                      </View>
                      <Text style={styles.editLink}>Merge</Text>
                    </Pressable>
                  ))
                )
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.paper,
  },
  content: {
    paddingBottom: Spacing.xl,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.paper,
  },
  carousel: {
    maxHeight: 280,
    backgroundColor: Colors.surfaceSubtle,
  },
  photoSlide: {
    width: 340,
    height: 260,
    marginRight: 2,
  },
  heroImage: {
    width: "100%",
    height: "100%",
  },
  body: {
    padding: Spacing.md,
    gap: Spacing.md,
  },
  titleBlock: {
    gap: 6,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  catLabel: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    textTransform: "uppercase",
    color: Colors.rust,
    fontWeight: "600",
  },
  editLink: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: "600",
    color: Colors.rust,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 26,
    lineHeight: 32,
    color: Colors.ink,
  },
  description: {
    fontFamily: Fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.muted,
  },
  editCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: 12,
    gap: 10,
    marginTop: 6,
  },
  input: {
    backgroundColor: Colors.paper,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontFamily: Fonts.sans,
    fontSize: 14,
    color: Colors.ink,
  },
  chipRow: {
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.line,
    backgroundColor: Colors.paper,
  },
  chipActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  chipText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.muted,
  },
  chipTextActive: {
    color: Colors.inverse,
    fontWeight: "600",
  },
  primaryBtn: {
    minHeight: 42,
    backgroundColor: Colors.ink,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    fontFamily: Fonts.sans,
    fontSize: 14,
    fontWeight: "700",
    color: Colors.inverse,
  },
  addPhotoBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.lineStrong,
    borderRadius: Radius.md,
    paddingVertical: 12,
  },
  addPhotoText: {
    fontFamily: Fonts.sans,
    fontSize: 14,
    fontWeight: "600",
    color: Colors.ink,
  },
  factRow: {
    flexDirection: "row",
    gap: 8,
  },
  factCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: 10,
    gap: 4,
  },
  factLabel: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    textTransform: "uppercase",
    color: Colors.muted,
  },
  factValue: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: "600",
    color: Colors.ink,
  },
  jumpCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: 14,
  },
  jumpIcon: {
    width: 38,
    height: 38,
    borderRadius: Radius.sm,
    backgroundColor: Colors.rustSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  jumpTitle: {
    fontFamily: Fonts.sans,
    fontSize: 15,
    fontWeight: "700",
    color: Colors.ink,
  },
  jumpSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.muted,
  },
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: 14,
    gap: 10,
  },
  cardTitle: {
    fontFamily: Fonts.serif,
    fontSize: 17,
    color: Colors.ink,
    flex: 1,
  },
  monoBadge: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.muted,
  },
  sciName: {
    fontFamily: Fonts.serif,
    fontStyle: "italic",
    fontSize: 14,
    color: Colors.rust,
  },
  bodyText: {
    fontFamily: Fonts.sans,
    fontSize: 14,
    lineHeight: 20,
    color: Colors.ink,
  },
  mutedText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.muted,
  },
  tagsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  tagPill: {
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: Radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  tagText: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.muted,
  },
  aiAskRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  smallPrimaryBtn: {
    backgroundColor: Colors.ink,
    borderRadius: Radius.sm,
    paddingHorizontal: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  smallPrimaryText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: "700",
    color: Colors.inverse,
  },
  subGoalRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: Colors.line,
  },
  subGoalLabel: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: "600",
    color: Colors.ink,
  },
  subLabel: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.muted,
    textTransform: "uppercase",
  },
  predRow: {
    backgroundColor: Colors.predictedBg,
    borderWidth: 1,
    borderColor: Colors.predictedBorder,
    borderRadius: Radius.sm,
    padding: 9,
    gap: 2,
  },
  predTitle: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: "600",
    color: Colors.ink,
  },
  predMeta: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.predictedText,
  },
  mediaRow: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: Colors.line,
    gap: 2,
  },
  mediaName: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: "600",
    color: Colors.ink,
  },
  mediaMeta: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.muted,
  },
  secondaryBtn: {
    minHeight: 40,
    backgroundColor: Colors.paper,
    borderWidth: 1,
    borderColor: Colors.lineStrong,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  secondaryBtnText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: "600",
    color: Colors.ink,
  },
  mergeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    backgroundColor: Colors.paper,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.sm,
  },
  pressed: {
    opacity: 0.78,
  },
});
