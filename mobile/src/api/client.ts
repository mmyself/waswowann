import type {
  ChatHistoryResponse,
  ChatScopeType,
  ChatSendResponse,
  EscalationAction,
  MergeCandidate,
  MutationFeedback,
  ObservationDetail,
  ObservationListResponse,
  PeriodicityReport,
  TemplateCatalogResponse,
  TemplateKind,
  TemplateMaturity,
  UploadResponse,
  WorldlineInspection,
  ZukunftsgraphSnapshot,
} from "@/src/types/waswowann";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function isLikelyVpnOrNetworkError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof ApiError) return false;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes("network request failed") ||
    msg.includes("failed to fetch") ||
    msg.includes("timed out") ||
    msg.includes("timeout") ||
    msg.includes("abort") ||
    msg.includes("could not connect") ||
    msg.includes("econnrefused") ||
    msg.includes("enotfound")
  );
}

export function resolveMediaUrl(serverUrl: string, path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  const base = serverUrl.replace(/\/+$/, "");
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${base}${clean}`;
}

export async function probeServerReachability(serverUrl: string, timeoutMs = 4500): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const base = serverUrl.replace(/\/+$/, "");
    const res = await fetch(`${base}/api/health`, {
      method: "GET",
      headers: { "X-WasWoWann-Client": "mobile" },
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function request<T>(
  serverUrl: string,
  path: string,
  init: RequestInit = {},
  timeoutMs = 25000
): Promise<T> {
  const base = serverUrl.replace(/\/+$/, "");
  const headers = new Headers(init.headers);
  headers.set("X-WasWoWann-Client", "mobile");
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (init.body && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const controller = new AbortController();
  const externalSignal = init.signal;
  const abortFromExternal = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", abortFromExternal, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${base}${path}`, {
      ...init,
      headers,
      signal: controller.signal,
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as {
        error?: { code?: string; message?: string };
        detail?: { error?: { code?: string; message?: string } };
      };
      const errObj = payload.error ?? payload.detail?.error;
      throw new ApiError(
        errObj?.message ?? `Anfrage fehlgeschlagen (${response.status})`,
        response.status,
        errObj?.code || "API_ERROR"
      );
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", abortFromExternal);
    }
  }
}

export interface MobilePhotoInput {
  uri: string;
  name: string;
  mimeType: string;
}

export interface MobileLocationInput {
  lat: number;
  lon: number;
  accuracy_meters: number;
  captured_at: string;
}

export const mobileApi = {
  health: (serverUrl: string) =>
    request<{ status: string }>(serverUrl, "/api/health", {}, 6000),

  config: (serverUrl: string) =>
    request<{
      google_photos_enabled: boolean;
      local_import_enabled: boolean;
      demo_enabled: boolean;
      analysis_available: boolean;
      analysis_provider: string | null;
    }>(serverUrl, "/api/config"),

  observations: (serverUrl: string, signal?: AbortSignal) =>
    request<ObservationListResponse>(serverUrl, "/api/observations", { signal }),

  observation: (serverUrl: string, id: string, signal?: AbortSignal) =>
    request<ObservationDetail>(serverUrl, `/api/observations/${encodeURIComponent(id)}`, { signal }),

  updateObservation: (serverUrl: string, id: string, body: Record<string, unknown>) =>
    request<ObservationDetail>(serverUrl, `/api/observations/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  mergeCandidates: (serverUrl: string, id: string) =>
    request<{ items: MergeCandidate[] }>(
      serverUrl,
      `/api/observations/${encodeURIComponent(id)}/merge-candidates`
    ),

  mergeObservation: (serverUrl: string, targetId: string, sourceObservationIds: string[]) =>
    request<ObservationDetail>(serverUrl, `/api/observations/${encodeURIComponent(targetId)}/merge`, {
      method: "POST",
      body: JSON.stringify({ source_observation_ids: sourceObservationIds }),
    }),

  uploadPhotos: (
    serverUrl: string,
    photos: MobilePhotoInput[],
    options?: {
      timezone?: string;
      location?: MobileLocationInput | null;
      targetObservationId?: string;
      groupSameLocation?: boolean;
    }
  ) => {
    const body = new FormData();
    for (const photo of photos) {
      body.append("files[]", {
        uri: photo.uri,
        name: photo.name,
        type: photo.mimeType || "image/jpeg",
      } as unknown as Blob);
    }
    const tz =
      options?.timezone ||
      Intl.DateTimeFormat().resolvedOptions().timeZone ||
      "Europe/Berlin";
    body.append("timezone", tz);
    if (options?.location) {
      body.append("browser_location", JSON.stringify(options.location));
    }
    if (options?.targetObservationId) {
      body.append("target_observation_id", options.targetObservationId);
    }
    if (options?.groupSameLocation !== undefined) {
      body.append("group_same_location", options.groupSameLocation ? "true" : "false");
    }
    return request<UploadResponse>(serverUrl, "/api/uploads", { method: "POST", body }, 90000);
  },

  startAnalysis: (serverUrl: string, id: string, question?: string) =>
    request<{ note_id: string; status: string }>(
      serverUrl,
      `/api/observations/${encodeURIComponent(id)}/analysis`,
      {
        method: "POST",
        body: JSON.stringify({ question: question?.trim() || undefined }),
      }
    ),

  zukunftsgraphSnapshot: (serverUrl: string, signal?: AbortSignal) =>
    request<ZukunftsgraphSnapshot>(serverUrl, "/api/zukunftsgraph/snapshot", { signal }),

  syncZukunftsgraph: (serverUrl: string, seedPlans = true) =>
    request<{ sync: Record<string, unknown>; snapshot: ZukunftsgraphSnapshot }>(
      serverUrl,
      "/api/zukunftsgraph/sync",
      { method: "POST", body: JSON.stringify({ seed_plans: seedPlans }) }
    ),

  worldline: (serverUrl: string, itemId: string, signal?: AbortSignal) =>
    request<WorldlineInspection>(
      serverUrl,
      `/api/zukunftsgraph/worldlines/${encodeURIComponent(itemId)}`,
      { signal }
    ),

  recordMetaObservation: (
    serverUrl: string,
    payload: {
      entity_id: string;
      property_name: string;
      label?: string;
      value_num: number;
      value_sigma?: number;
      value_unit?: string;
      time_ms?: number;
    }
  ) =>
    request<{ feedback: MutationFeedback; snapshot: ZukunftsgraphSnapshot }>(
      serverUrl,
      "/api/zukunftsgraph/observations",
      { method: "POST", body: JSON.stringify(payload) }
    ),

  createMetaGoal: (
    serverUrl: string,
    payload: {
      entity_id_or_obs_id: string;
      property_name?: string;
      label: string;
      value_unit?: string;
      target_min?: number;
      target_max?: number;
      target_earliest_ms?: number;
      target_latest_ms?: number;
      target_radius_meters?: number;
    }
  ) =>
    request<{ goal: Record<string, unknown>; snapshot: ZukunftsgraphSnapshot }>(
      serverUrl,
      "/api/zukunftsgraph/goals",
      { method: "POST", body: JSON.stringify(payload) }
    ),

  updateMetaGoal: (
    serverUrl: string,
    goalId: string,
    patch: {
      label?: string;
      value_unit?: string;
      target_min?: number | null;
      target_max?: number | null;
    }
  ) =>
    request<{ goal: Record<string, unknown>; snapshot: ZukunftsgraphSnapshot }>(
      serverUrl,
      `/api/zukunftsgraph/goals/${encodeURIComponent(goalId)}`,
      { method: "PATCH", body: JSON.stringify(patch) }
    ),

  resolveEscalation: (
    serverUrl: string,
    goalId: string,
    action: EscalationAction,
    params: Record<string, unknown> = {}
  ) =>
    request<{ feedback: MutationFeedback; snapshot: ZukunftsgraphSnapshot }>(
      serverUrl,
      `/api/zukunftsgraph/escalations/${encodeURIComponent(goalId)}/resolve`,
      { method: "POST", body: JSON.stringify({ action, params }) }
    ),

  periods: (serverUrl: string, params?: { entity_id?: string; category?: string }) => {
    const qs = new URLSearchParams();
    if (params?.entity_id) qs.set("entity_id", params.entity_id);
    if (params?.category) qs.set("category", params.category);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<PeriodicityReport>(serverUrl, `/api/zukunftsgraph/periods${suffix}`);
  },

  templates: (
    serverUrl: string,
    params?: {
      query?: string;
      maturity?: TemplateMaturity;
      template_kind?: TemplateKind;
      only_roots?: boolean;
    }
  ) => {
    const qs = new URLSearchParams();
    if (params?.query) qs.set("query", params.query);
    if (params?.maturity) qs.set("maturity", params.maturity);
    if (params?.template_kind) qs.set("template_kind", params.template_kind);
    if (params?.only_roots !== undefined) qs.set("only_roots", params.only_roots ? "true" : "false");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<TemplateCatalogResponse>(serverUrl, `/api/zukunftsgraph/templates${suffix}`);
  },

  chatMessages: (serverUrl: string, scopeType: ChatScopeType, scopeId: string) => {
    const qs = new URLSearchParams({ scope_type: scopeType, scope_id: scopeId });
    return request<ChatHistoryResponse>(serverUrl, `/api/chat/messages?${qs.toString()}`);
  },

  sendChatMessage: (
    serverUrl: string,
    payload: { message: string; scope_type: ChatScopeType; scope_id: string }
  ) =>
    request<ChatSendResponse>(
      serverUrl,
      "/api/chat/messages",
      { method: "POST", body: JSON.stringify(payload) },
      65000
    ),

  clearChatMessages: (serverUrl: string, scopeType: ChatScopeType, scopeId: string) => {
    const qs = new URLSearchParams({ scope_type: scopeType, scope_id: scopeId });
    return request<{ deleted: number }>(serverUrl, `/api/chat/messages?${qs.toString()}`, {
      method: "DELETE",
    });
  },

  transcribeAudio: (
    serverUrl: string,
    uri: string,
    mimeType = "audio/m4a",
    filename = "voice.m4a"
  ) => {
    const body = new FormData();
    body.append("audio", {
      uri,
      name: filename,
      type: mimeType,
    } as unknown as Blob);
    return request<{ text: string }>(serverUrl, "/api/chat/transcribe", {
      method: "POST",
      body,
    }, 65000);
  },
};
