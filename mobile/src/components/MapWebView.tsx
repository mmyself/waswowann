import React, { useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import { Colors, Fonts, Spacing } from "@/src/theme/wasWoWann";
import type { ObservationSummary, SpatialPrediction } from "@/src/types/waswowann";
import {
  observationPointFeatures,
  predictedPointFeatures,
  predictedUncertaintyFeatures,
  uncertaintyFeatures,
} from "@/src/utils/contours";

interface MapWebViewProps {
  observations: ObservationSummary[];
  predictions: SpatialPrediction[];
  showEllipses: boolean;
  showPredictions: boolean;
  onSelectObservation: (obsId: string) => void;
}

export function MapWebView({
  observations,
  predictions,
  showEllipses,
  showPredictions,
  onSelectObservation,
}: MapWebViewProps) {
  const [loading, setLoading] = useState(true);
  const [mapError, setMapError] = useState<string | null>(null);

  const html = useMemo(() => {
    const obsPoints = JSON.stringify(observationPointFeatures(observations));
    const obsEllipses = JSON.stringify(
      showEllipses ? uncertaintyFeatures(observations) : { type: "FeatureCollection", features: [] }
    );
    const predPoints = JSON.stringify(
      showPredictions ? predictedPointFeatures(predictions) : { type: "FeatureCollection", features: [] }
    );
    const predEllipses = JSON.stringify(
      showPredictions && showEllipses
        ? predictedUncertaintyFeatures(predictions)
        : { type: "FeatureCollection", features: [] }
    );

    const mappable = observations.filter((o) => o.lat !== null && o.lon !== null);
    const centerLon = mappable.length > 0 ? mappable[0].lon : 10.45;
    const centerLat = mappable.length > 0 ? mappable[0].lat : 51.16;

    return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #EAEAE4; font-family: -apple-system, sans-serif; }
    #fallback { display: none; position: absolute; inset: 0; align-items: center; justify-content: center; text-align: center; padding: 24px; color: #52525B; font-size: 14px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <div id="fallback">Karte konnte nicht geladen werden. Bitte prüfe die Internetverbindung oder nutze die Listenansicht.</div>
  <script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
  <script>
    (function() {
      if (typeof maplibregl === "undefined") {
        document.getElementById("fallback").style.display = "flex";
        return;
      }
      var obsPoints = ${obsPoints};
      var obsEllipses = ${obsEllipses};
      var predPoints = ${predPoints};
      var predEllipses = ${predEllipses};

      var map = new maplibregl.Map({
        container: "map",
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [${centerLon}, ${centerLat}],
        zoom: ${mappable.length > 0 ? 11 : 5}
      });

      map.on("error", function() {
        // Non-fatal tile warnings ignored unless style completely fails
      });

      map.on("load", function() {
        map.addSource("obs-ellipses", { type: "geojson", data: obsEllipses });
        map.addLayer({
          id: "obs-ellipses-fill",
          type: "fill",
          source: "obs-ellipses",
          paint: {
            "fill-color": "#D9482B",
            "fill-opacity": ["case", ["==", ["get", "level"], 68], 0.14, 0.06]
          }
        });
        map.addLayer({
          id: "obs-ellipses-line",
          type: "line",
          source: "obs-ellipses",
          paint: {
            "line-color": "#D9482B",
            "line-width": 1.2,
            "line-opacity": 0.65
          }
        });

        map.addSource("pred-ellipses", { type: "geojson", data: predEllipses });
        map.addLayer({
          id: "pred-ellipses-fill",
          type: "fill",
          source: "pred-ellipses",
          paint: {
            "fill-color": [
              "match", ["get", "status"],
              "on_track", "#15803D",
              "at_risk", "#CA8A04",
              "broken", "#DC2626",
              "#2563EB"
            ],
            "fill-opacity": 0.12
          }
        });
        map.addLayer({
          id: "pred-ellipses-line",
          type: "line",
          source: "pred-ellipses",
          paint: {
            "line-color": [
              "match", ["get", "status"],
              "on_track", "#15803D",
              "at_risk", "#CA8A04",
              "broken", "#DC2626",
              "#2563EB"
            ],
            "line-width": 1.5,
            "line-dasharray": [3, 2]
          }
        });

        map.addSource("pred-points", { type: "geojson", data: predPoints });
        map.addLayer({
          id: "pred-points-circle",
          type: "circle",
          source: "pred-points",
          paint: {
            "circle-radius": 7,
            "circle-color": "#FFFFFF",
            "circle-stroke-width": 2.5,
            "circle-stroke-color": [
              "match", ["get", "status"],
              "on_track", "#15803D",
              "at_risk", "#CA8A04",
              "broken", "#DC2626",
              "#2563EB"
            ]
          }
        });

        map.addSource("obs-points", { type: "geojson", data: obsPoints });
        map.addLayer({
          id: "obs-points-circle",
          type: "circle",
          source: "obs-points",
          paint: {
            "circle-radius": 8,
            "circle-color": "#D9482B",
            "circle-stroke-width": 2.5,
            "circle-stroke-color": "#FFFFFF"
          }
        });

        var coords = obsPoints.features.map(function(f) { return f.geometry.coordinates; })
          .concat(predPoints.features.map(function(f) { return f.geometry.coordinates; }));
        if (coords.length > 1) {
          var bounds = new maplibregl.LngLatBounds(coords[0], coords[0]);
          coords.forEach(function(c) { bounds.extend(c); });
          map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 0 });
        } else if (coords.length === 1) {
          map.setCenter(coords[0]);
          map.setZoom(14);
        }

        map.on("click", "obs-points-circle", function(e) {
          if (e.features && e.features[0]) {
            var id = e.features[0].properties.id;
            window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: "selectObs", id: id }));
          }
        });
        map.on("click", "pred-points-circle", function(e) {
          if (e.features && e.features[0]) {
            var obsId = e.features[0].properties.legacy_obs_id;
            if (obsId) {
              window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: "selectObs", id: obsId }));
            }
          }
        });
      });
    })();
  </script>
</body>
</html>`;
  }, [observations, predictions, showEllipses, showPredictions]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const payload = JSON.parse(event.nativeEvent.data) as { type?: string; id?: string };
      if (payload.type === "selectObs" && payload.id) {
        onSelectObservation(payload.id);
      }
    } catch {
      // ignore malformed messages
    }
  };

  if (mapError) {
    return (
      <View style={styles.fallbackBox}>
        <Text style={styles.fallbackTitle}>Kartenansicht nicht verfügbar</Text>
        <Text style={styles.fallbackText}>{mapError}</Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <WebView
        source={{ html }}
        style={styles.webview}
        originWhitelist={["*"]}
        javaScriptEnabled
        domStorageEnabled
        onLoadEnd={() => setLoading(false)}
        onError={(e) => {
          setLoading(false);
          setMapError(e.nativeEvent.description || "Karte konnte nicht geladen werden.");
        }}
        onMessage={handleMessage}
      />
      {loading ? (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color={Colors.rust} />
          <Text style={styles.loadingText}>Karte wird geladen…</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: "#EAEAE4",
  },
  webview: {
    flex: 1,
    backgroundColor: "transparent",
  },
  loadingOverlay: {
    position: "absolute",
    top: 12,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: Colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.line,
  },
  loadingText: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.muted,
  },
  fallbackBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.lg,
    gap: 8,
    backgroundColor: Colors.paper,
  },
  fallbackTitle: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: Colors.ink,
  },
  fallbackText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.muted,
    textAlign: "center",
  },
});
