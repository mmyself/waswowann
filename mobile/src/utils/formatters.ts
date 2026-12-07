import type { Environment, GoalEvaluation, GoalStatus } from "@/src/types/waswowann";

export function formatRelativeTime(isoOrMs: string | number | null | undefined, nowMs = Date.now()): string {
  if (isoOrMs === null || isoOrMs === undefined || isoOrMs === "") return "Ohne Datum";
  const ms = typeof isoOrMs === "number" ? isoOrMs : Date.parse(isoOrMs);
  if (!Number.isFinite(ms)) return "Ohne Datum";

  const diffMs = ms - nowMs;
  const absMin = Math.round(Math.abs(diffMs) / 60000);
  const future = diffMs > 0;

  if (absMin < 1) return "gerade eben";
  if (absMin < 60) return future ? `in ${absMin} Min.` : `vor ${absMin} Min.`;

  const absHours = Math.round(absMin / 60);
  if (absHours < 24) return future ? `in ${absHours} Std.` : `vor ${absHours} Std.`;

  const absDays = Math.round(absHours / 24);
  if (absDays < 30) return future ? `in ${absDays} T.` : `vor ${absDays} T.`;

  return formatShortDate(ms);
}

export function formatShortDate(isoOrMs: string | number | null | undefined): string {
  if (isoOrMs === null || isoOrMs === undefined || isoOrMs === "") return "—";
  const ms = typeof isoOrMs === "number" ? isoOrMs : Date.parse(isoOrMs);
  if (!Number.isFinite(ms)) return "—";
  try {
    return new Intl.DateTimeFormat("de-DE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

export function formatDateTime(isoOrMs: string | number | null | undefined): string {
  if (isoOrMs === null || isoOrMs === undefined || isoOrMs === "") return "—";
  const ms = typeof isoOrMs === "number" ? isoOrMs : Date.parse(isoOrMs);
  if (!Number.isFinite(ms)) return "—";
  try {
    return new Intl.DateTimeFormat("de-DE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
  }
}

export function formatSigmaMeters(sigma: number | null | undefined): string {
  if (sigma === null || sigma === undefined || !Number.isFinite(sigma)) return "unbekannt";
  if (sigma >= 1000) return `± ${(sigma / 1000).toFixed(1)} km`;
  return `± ${Math.round(sigma)} m`;
}

export function formatCoords(
  lat: number | null | undefined,
  lon: number | null | undefined,
  sigmaMeters?: number | null
): string {
  if (lat === null || lat === undefined || lon === null || lon === undefined) {
    return "Kein Standort";
  }
  const base = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  if (sigmaMeters !== null && sigmaMeters !== undefined && Number.isFinite(sigmaMeters)) {
    return `${base} (${formatSigmaMeters(sigmaMeters)})`;
  }
  return base;
}

export function formatDuration(seconds: number | null | undefined, sigmaSeconds?: number | null): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return "—";
  const formatUnit = (s: number) => {
    if (s >= 86400) return `${(s / 86400).toFixed(1).replace(/\.0$/, "")} d`;
    if (s >= 3600) return `${(s / 3600).toFixed(1).replace(/\.0$/, "")} h`;
    if (s >= 60) return `${Math.round(s / 60)} min`;
    return `${Math.round(s)} s`;
  };
  const base = formatUnit(seconds);
  if (sigmaSeconds && Number.isFinite(sigmaSeconds) && sigmaSeconds > 0) {
    return `${base} ± ${formatUnit(sigmaSeconds)}`;
  }
  return base;
}

export function formatProbability(prob: number | null | undefined): string {
  if (prob === null || prob === undefined || !Number.isFinite(prob)) return "—";
  return `${Math.round(Math.max(0, Math.min(1, prob)) * 100)} %`;
}

export function goalStatusLabel(status: GoalStatus | string | null | undefined): string {
  switch (status) {
    case "on_track":
      return "Auf Kurs";
    case "at_risk":
      return "Gefährdet";
    case "broken":
      return "Verfehlt";
    case "cancelled":
      return "Abgebrochen";
    default:
      return "Offen";
  }
}

export function environmentLabel(env: Environment | string | null | undefined): string {
  switch (env) {
    case "indoor":
      return "Indoor";
    case "outdoor":
      return "Outdoor";
    default:
      return "Unbekannt";
  }
}

export function dimensionLabel(dim: string): string {
  switch (dim) {
    case "wann":
      return "Wann";
    case "wo":
      return "Wo";
    case "wie_viel":
      return "Wie viel";
    case "vorbedingung":
      return "Vorbedingung";
    default:
      return dim;
  }
}

const GOAL_PRIORITY: Record<GoalStatus, number> = {
  broken: 0,
  at_risk: 1,
  on_track: 2,
  cancelled: 3,
};

export function prioritizeFocusGoals(goals: GoalEvaluation[], maxCount = 3): GoalEvaluation[] {
  return goals
    .filter((g) => g.status !== "cancelled")
    .slice()
    .sort((a, b) => {
      const diff = (GOAL_PRIORITY[a.status] ?? 9) - (GOAL_PRIORITY[b.status] ?? 9);
      if (diff !== 0) return diff;
      return a.goal_probability - b.goal_probability;
    })
    .slice(0, maxCount);
}
