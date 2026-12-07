import React, { useState } from "react";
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
import { mobileApi } from "@/src/api/client";
import { ConnectionBeacon } from "@/src/components/ConnectionBeacon";
import { useConnection } from "@/src/context/ConnectionContext";
import { DEFAULT_VPN_API_URL } from "@/src/storage/connectionStorage";
import { Colors, Fonts, Radius, Spacing } from "@/src/theme/wasWoWann";

export default function SettingsScreen() {
  const {
    serverUrl,
    vpnOffline,
    checking,
    recheck,
    updateServerUrl,
    resetServerUrl,
    triggerRefresh,
  } = useConnection();

  const [draftUrl, setDraftUrl] = useState(serverUrl);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const buildId = process.env.EXPO_PUBLIC_BUILD_ID || "lokal";

  const handleSaveUrl = async () => {
    setBusyAction("save");
    setStatusMsg(null);
    try {
      const saved = await updateServerUrl(draftUrl);
      setDraftUrl(saved);
      setStatusMsg(`Gespeichert: ${saved}`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetUrl = async () => {
    setBusyAction("reset");
    setStatusMsg(null);
    try {
      const def = await resetServerUrl();
      setDraftUrl(def);
      setStatusMsg(`Zurückgesetzt auf VPN-Standard: ${def}`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleTest = async () => {
    setBusyAction("test");
    setStatusMsg(null);
    try {
      const res = await mobileApi.health(serverUrl);
      await recheck();
      setStatusMsg(`Verbunden (${res.status}) mit ${serverUrl}`);
    } catch (err) {
      await recheck();
      setStatusMsg(err instanceof Error ? err.message : "Server nicht erreichbar.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncMetaCore = async () => {
    setBusyAction("sync");
    try {
      const res = await mobileApi.syncZukunftsgraph(serverUrl, true);
      triggerRefresh();
      Alert.alert(
        "Synchronisiert",
        `${res.snapshot.synced_observation_count} Beobachtungen mit MetaCore abgeglichen.`
      );
    } catch (err) {
      Alert.alert("Fehler", err instanceof Error ? err.message : "Sync fehlgeschlagen.");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Verbindung im NetBird-VPN</Text>
          <ConnectionBeacon offline={vpnOffline} checking={checking} />
        </View>
        <Text style={styles.helper}>
          Standardmäßig läuft das Backend rund um die Uhr auf Contabo im NetBird-VPN — kein Login erforderlich.
        </Text>

        <Text style={styles.label}>Server-URL</Text>
        <TextInput
          value={draftUrl}
          onChangeText={setDraftUrl}
          placeholder={DEFAULT_VPN_API_URL}
          placeholderTextColor={Colors.control}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={styles.input}
        />

        {statusMsg ? (
          <View style={styles.statusBox}>
            <Text style={styles.statusText}>{statusMsg}</Text>
          </View>
        ) : null}

        <View style={styles.btnRow}>
          <Pressable
            onPress={() => void handleSaveUrl()}
            disabled={busyAction !== null}
            style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
          >
            {busyAction === "save" ? (
              <ActivityIndicator color={Colors.inverse} size="small" />
            ) : (
              <Text style={styles.primaryBtnText}>URL speichern</Text>
            )}
          </Pressable>
          <Pressable
            onPress={() => void handleTest()}
            disabled={busyAction !== null}
            style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
          >
            {busyAction === "test" ? (
              <ActivityIndicator color={Colors.ink} size="small" />
            ) : (
              <Text style={styles.secondaryBtnText}>Testen</Text>
            )}
          </Pressable>
        </View>

        {serverUrl !== DEFAULT_VPN_API_URL ? (
          <Pressable onPress={() => void handleResetUrl()} hitSlop={6}>
            <Text style={styles.linkText}>Auf VPN-Standard ({DEFAULT_VPN_API_URL}) zurücksetzen</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>MetaCore & Zukunftsgraph</Text>
        <Text style={styles.helper}>
          Gleicht das Foto-Archiv idempotent mit allen Weltlinien, Prognosen und Zielampeln ab.
        </Text>
        <Pressable
          onPress={() => void handleSyncMetaCore()}
          disabled={busyAction !== null}
          style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
        >
          {busyAction === "sync" ? (
            <ActivityIndicator color={Colors.ink} size="small" />
          ) : (
            <Text style={styles.secondaryBtnText}>MetaCore jetzt synchronisieren</Text>
          )}
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>App-Info</Text>
        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>Version</Text>
          <Text style={styles.kvVal}>1.0.0</Text>
        </View>
        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>Build</Text>
          <Text style={styles.kvVal}>{buildId}</Text>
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
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: 10,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitle: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: Colors.ink,
  },
  helper: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 19,
    color: Colors.muted,
  },
  label: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.muted,
    textTransform: "uppercase",
    marginTop: 4,
  },
  input: {
    backgroundColor: Colors.paper,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Fonts.mono,
    fontSize: 13,
    color: Colors.ink,
  },
  statusBox: {
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.sm,
    padding: 10,
  },
  statusText: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    color: Colors.ink,
  },
  btnRow: {
    flexDirection: "row",
    gap: 8,
  },
  primaryBtn: {
    flex: 1,
    minHeight: 44,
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
  secondaryBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    backgroundColor: Colors.paper,
    borderWidth: 1,
    borderColor: Colors.lineStrong,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    fontFamily: Fonts.sans,
    fontSize: 14,
    fontWeight: "600",
    color: Colors.ink,
  },
  linkText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.rust,
    fontWeight: "600",
  },
  kvRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  kvLabel: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.muted,
  },
  kvVal: {
    fontFamily: Fonts.mono,
    fontSize: 13,
    color: Colors.ink,
  },
  pressed: {
    opacity: 0.78,
  },
});
