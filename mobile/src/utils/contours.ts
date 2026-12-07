import type { GoalStatus, ObservationSummary, SpatialPrediction } from "@/src/types/waswowann";

const CONTOUR_LEVELS = [
  [68, 1.51],
  [95, 2.45],
] as const;

export interface GeoJsonFeature<G, P> {
  type: "Feature";
  id: string;
  geometry: G;
  properties: P;
}

export interface GeoJsonFeatureCollection<G, P> {
  type: "FeatureCollection";
  features: GeoJsonFeature<G, P>[];
}

export interface PolygonGeometry {
  type: "Polygon";
  coordinates: [number, number][][];
}

export interface PointGeometry {
  type: "Point";
  coordinates: [number, number];
}

export function isMappable(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 85.051129 &&
    Math.abs(lon) <= 180
  );
}

export function ellipseRing(lon: number, lat: number, radiusMeters: number): [number, number][] | null {
  if (!Number.isFinite(radiusMeters) || radiusMeters <= 0) return null;
  const latRadius = radiusMeters / 111320;
  const lonScale = 111320 * Math.cos((lat * Math.PI) / 180);
  if (Math.abs(lat) + latRadius > 85.051129 || Math.abs(lonScale) < 1) return null;
  const lonRadius = radiusMeters / lonScale;
  if (Math.abs(lon) + lonRadius > 180) return null;
  return Array.from({ length: 49 }, (_, step) => {
    const angle = ((step % 48) / 48) * Math.PI * 2;
    return [lon + Math.cos(angle) * lonRadius, lat + Math.sin(angle) * latRadius];
  });
}

export function uncertaintyFeatures(
  observations: ObservationSummary[]
): GeoJsonFeatureCollection<PolygonGeometry, { level: number; id: string }> {
  return {
    type: "FeatureCollection",
    features: observations.flatMap(({ id, lat, lon, sigma_meters }) => {
      if (lat === null || lon === null || sigma_meters === null || !isMappable(lat, lon)) {
        return [];
      }
      return CONTOUR_LEVELS.flatMap(([level, multiplier]) => {
        const ring = ellipseRing(lon, lat, sigma_meters * multiplier);
        if (!ring) return [];
        return [
          {
            type: "Feature" as const,
            id: `${id}-${level}`,
            geometry: { type: "Polygon" as const, coordinates: [ring] },
            properties: { id, level },
          },
        ];
      });
    }),
  };
}

export function predictedUncertaintyFeatures(
  predictions: SpatialPrediction[]
): GeoJsonFeatureCollection<
  PolygonGeometry,
  { level: number; id: string; status: GoalStatus | "neutral"; label: string }
> {
  return {
    type: "FeatureCollection",
    features: predictions.flatMap(({ id, lat, lon, sigma_meters, goal_status, label }) => {
      if (!isMappable(lat, lon) || !Number.isFinite(sigma_meters) || sigma_meters <= 0) {
        return [];
      }
      const status = goal_status ?? "neutral";
      return CONTOUR_LEVELS.flatMap(([level, multiplier]) => {
        const ring = ellipseRing(lon, lat, sigma_meters * multiplier);
        if (!ring) return [];
        return [
          {
            type: "Feature" as const,
            id: `pred-${id}-${level}`,
            geometry: { type: "Polygon" as const, coordinates: [ring] },
            properties: { id, level, status, label },
          },
        ];
      });
    }),
  };
}

export function observationPointFeatures(
  observations: ObservationSummary[]
): GeoJsonFeatureCollection<
  PointGeometry,
  { id: string; title: string; category: string; environment: string; sigma_meters: number | null }
> {
  return {
    type: "FeatureCollection",
    features: observations.flatMap((obs) => {
      if (obs.lat === null || obs.lon === null || !isMappable(obs.lat, obs.lon)) return [];
      return [
        {
          type: "Feature" as const,
          id: obs.id,
          geometry: { type: "Point" as const, coordinates: [obs.lon, obs.lat] },
          properties: {
            id: obs.id,
            title: obs.title,
            category: obs.category,
            environment: obs.environment || "unknown",
            sigma_meters: obs.sigma_meters,
          },
        },
      ];
    }),
  };
}

export function predictedPointFeatures(
  predictions: SpatialPrediction[]
): GeoJsonFeatureCollection<
  PointGeometry,
  {
    id: string;
    entity_id: string;
    legacy_obs_id: string;
    label: string;
    status: GoalStatus | "neutral";
    sigma_meters: number;
    goal_probability: number | null;
  }
> {
  return {
    type: "FeatureCollection",
    features: predictions.flatMap((pred) => {
      if (!isMappable(pred.lat, pred.lon)) return [];
      return [
        {
          type: "Feature" as const,
          id: `pred-pt-${pred.id}`,
          geometry: { type: "Point" as const, coordinates: [pred.lon, pred.lat] },
          properties: {
            id: pred.id,
            entity_id: pred.entity_id,
            legacy_obs_id: pred.legacy_obs_id ?? "",
            label: pred.label,
            status: pred.goal_status ?? "neutral",
            sigma_meters: pred.sigma_meters,
            goal_probability: pred.goal_probability,
          },
        },
      ];
    }),
  };
}
