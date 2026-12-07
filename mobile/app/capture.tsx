import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { mobileApi, type MobileLocationInput, type MobilePhotoInput } from "@/src/api/client";
import { useConnection } from "@/src/context/ConnectionContext";
import { Colors, Fonts, Radius, Spacing } from "@/src/theme/wasWoWann";
import { formatCoords } from "@/src/utils/formatters";

export default function CaptureScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ observationId?: string }>();
  const targetObservationId = Array.isArray(params.observationId)
    ? params.observationId[0]
    : params.observationId;

  const { serverUrl, triggerRefresh } = useConnection();

  const [photos, setPhotos] = useState<MobilePhotoInput[]>([]);
  const [location, setLocation] = useState<MobileLocationInput | null>(null);
  const [includeLocation, setIncludeLocation] = useState(true);
  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [groupSameLocation, setGroupSameLocation] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchGps = useCallback(async () => {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        setLocError("Standortberechtigung nicht erteilt (Upload klappt auch ohne).");
        setLocation(null);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setLocation({
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
        accuracy_meters:
          typeof pos.coords.accuracy === "number" && pos.coords.accuracy > 0
            ? pos.coords.accuracy
            : 25,
        captured_at: new Date(pos.timestamp || Date.now()).toISOString(),
      });
    } catch {
      setLocError("Standort konnte gerade nicht bestimmt werden.");
    } finally {
      setLocLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Location.requestForegroundPermissionsAsync()
      .then((perm) => {
        if (!active) return null;
        if (!perm.granted) {
          setLocError("Standortberechtigung nicht erteilt (Upload klappt auch ohne).");
          setLocation(null);
          return null;
        }
        return Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      })
      .then((pos) => {
        if (!active || !pos) return;
        setLocation({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          accuracy_meters:
            typeof pos.coords.accuracy === "number" && pos.coords.accuracy > 0
              ? pos.coords.accuracy
              : 25,
          captured_at: new Date(pos.timestamp || Date.now()).toISOString(),
        });
      })
      .catch(() => {
        if (active) setLocError("Standort konnte gerade nicht bestimmt werden.");
      })
      .finally(() => {
        if (active) setLocLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const appendAssets = (assets: ImagePicker.ImagePickerAsset[]) => {
    const mapped: MobilePhotoInput[] = assets.map((asset, i) => ({
      uri: asset.uri,
      name: asset.fileName || `foto_${Date.now()}_${i}.jpg`,
      mimeType: asset.mimeType || "image/jpeg",
    }));
    setPhotos((prev) => [...prev, ...mapped].slice(0, 20));
    setError(null);
  };

  const handleCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError("Kamerazugriff wurde nicht erlaubt.");
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.88,
      exif: true,
    });
    if (!res.canceled && res.assets?.length) {
      appendAssets(res.assets);
    }
  };

  const handleGallery = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError("Zugriff auf die Mediathek wurde nicht erlaubt.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: 10,
      quality: 0.88,
      exif: true,
    });
    if (!res.canceled && res.assets?.length) {
      appendAssets(res.assets);
    }
  };

  const handleUpload = async () => {
    if (photos.length === 0 || uploading) return;
    setUploading(true);
    setError(null);
    try {
      const res = await mobileApi.uploadPhotos(serverUrl, photos, {
        location: includeLocation ? location : null,
        targetObservationId: targetObservationId || undefined,
        groupSameLocation: targetObservationId ? undefined : groupSameLocation,
      });
      triggerRefresh();
      const firstSuccess = res.items.find((i) => i.observation_id);
      if (targetObservationId) {
        router.back();
      } else if (firstSuccess?.observation_id) {
        router.replace({
          pathname: "/fund/[id]",
          params: { id: firstSuccess.observation_id },
        });
      } else {
        const failed = res.items.find((i) => i.result === "error");
        setError(
          failed?.error_code
            ? `Upload fehlgeschlagen (${failed.error_code})`
            : "Kein neues Foto importiert."
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload fehlgeschlagen.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.lead}>
        {targetObservationId
          ? "Weitere Fotos oder Messpunkte zu diesem Fund ergänzen."
          : "Fotografiere deinen Fund — KI-Bestimmung und Weltlinien-Sync starten automatisch."}
      </Text>

      {/* Kamera & Galerie */}
      <View style={styles.pickerRow}>
        <Pressable
          onPress={() => void handleCamera()}
          style={({ pressed }) => [styles.pickerCard, pressed && styles.pressed]}
        >
          <Ionicons name="camera-outline" size={26} color={Colors.rust} />
          <Text style={styles.pickerTitle}>Kamera</Text>
          <Text style={styles.pickerSub}>Direkt aufnehmen</Text>
        </Pressable>

        <Pressable
          onPress={() => void handleGallery()}
          style={({ pressed }) => [styles.pickerCard, pressed && styles.pressed]}
        >
          <Ionicons name="images-outline" size={26} color={Colors.ink} />
          <Text style={styles.pickerTitle}>Galerie</Text>
          <Text style={styles.pickerSub}>Fotos auswählen</Text>
        </Pressable>
      </View>

      {photos.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Ausgewählt ({photos.length})</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbList}>
            {photos.map((p, idx) => (
              <View key={`${p.uri}-${idx}`} style={styles.thumbWrap}>
                <Image source={{ uri: p.uri }} style={styles.thumb} />
                <Pressable
                  onPress={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                  style={styles.removeBadge}
                  hitSlop={6}
                >
                  <Ionicons name="close" size={14} color={Colors.inverse} />
                </Pressable>
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Standort */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.cardTitle}>Handy-Standort mitsenden</Text>
            <Text style={styles.cardSub}>
              {locLoading
                ? "GPS wird bestimmt…"
                : location
                  ? formatCoords(location.lat, location.lon, location.accuracy_meters)
                  : locError || "Kein Standort ermittelt"}
            </Text>
          </View>
          <Switch
            value={includeLocation}
            onValueChange={setIncludeLocation}
            trackColor={{ false: Colors.lineStrong, true: Colors.ink }}
          />
        </View>
        <Pressable
          onPress={() => {
            setLocLoading(true);
            setLocError(null);
            void fetchGps();
          }}
          disabled={locLoading}
          style={styles.refreshGpsBtn}
        >
          <Ionicons name="locate-outline" size={15} color={Colors.rust} />
          <Text style={styles.refreshGpsText}>Standort aktualisieren</Text>
        </Pressable>
      </View>

      {!targetObservationId && photos.length > 1 ? (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.cardTitle}>Alle Fotos in einem Fund bündeln</Text>
              <Text style={styles.cardSub}>
                Ideal, wenn du dasselbe Objekt aus mehreren Winkeln fotografiert hast.
              </Text>
            </View>
            <Switch
              value={groupSameLocation}
              onValueChange={setGroupSameLocation}
              trackColor={{ false: Colors.lineStrong, true: Colors.ink }}
            />
          </View>
        </View>
      ) : null}

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <Pressable
        onPress={() => void handleUpload()}
        disabled={photos.length === 0 || uploading}
        style={({ pressed }) => [
          styles.uploadBtn,
          (photos.length === 0 || uploading) && styles.uploadBtnDisabled,
          pressed && styles.pressed,
        ]}
      >
        {uploading ? (
          <ActivityIndicator color={Colors.inverse} />
        ) : (
          <>
            <Text style={styles.uploadBtnText}>
              {photos.length === 0
                ? "Zuerst Foto wählen"
                : `${photos.length} Foto${photos.length === 1 ? "" : "s"} hochladen`}
            </Text>
            <Ionicons name="cloud-upload-outline" size={19} color={Colors.inverse} />
          </>
        )}
      </Pressable>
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
  lead: {
    fontFamily: Fonts.sans,
    fontSize: 14,
    lineHeight: 20,
    color: Colors.muted,
  },
  pickerRow: {
    flexDirection: "row",
    gap: 12,
  },
  pickerCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.lineStrong,
    borderRadius: Radius.md,
    padding: 18,
    alignItems: "center",
    gap: 6,
  },
  pickerTitle: {
    fontFamily: Fonts.serif,
    fontSize: 17,
    color: Colors.ink,
  },
  pickerSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.muted,
  },
  section: {
    gap: 8,
  },
  sectionLabel: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.muted,
    textTransform: "uppercase",
  },
  thumbList: {
    gap: 10,
  },
  thumbWrap: {
    position: "relative",
  },
  thumb: {
    width: 84,
    height: 84,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceSubtle,
  },
  removeBadge: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(17,17,17,0.8)",
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: 14,
    gap: 10,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  cardTitle: {
    fontFamily: Fonts.sans,
    fontSize: 14,
    fontWeight: "700",
    color: Colors.ink,
  },
  cardSub: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.muted,
  },
  refreshGpsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
  },
  refreshGpsText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: "600",
    color: Colors.rust,
  },
  errorBox: {
    backgroundColor: Colors.brokenBg,
    borderWidth: 1,
    borderColor: Colors.brokenBorder,
    borderRadius: Radius.sm,
    padding: 12,
  },
  errorText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.brokenText,
  },
  uploadBtn: {
    minHeight: 50,
    backgroundColor: Colors.ink,
    borderRadius: Radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: 4,
  },
  uploadBtnDisabled: {
    opacity: 0.4,
  },
  uploadBtnText: {
    fontFamily: Fonts.sans,
    fontSize: 15,
    fontWeight: "700",
    color: Colors.inverse,
  },
  pressed: {
    opacity: 0.78,
  },
});
