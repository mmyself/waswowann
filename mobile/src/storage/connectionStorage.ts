import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const SERVER_URL_KEY = "waswowann.serverUrl.v1";

export const DEFAULT_VPN_API_URL = (
  process.env.EXPO_PUBLIC_API_URL || "https://waswowann.healthy.net-stuff.de"
).replace(/\/+$/, "");

let webMemoryFallback: string | null = null;

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return DEFAULT_VPN_API_URL;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export async function loadSavedServerUrl(): Promise<string> {
  if (Platform.OS === "web") {
    try {
      const val = globalThis.localStorage?.getItem(SERVER_URL_KEY);
      return val ? normalizeServerUrl(val) : DEFAULT_VPN_API_URL;
    } catch {
      return webMemoryFallback || DEFAULT_VPN_API_URL;
    }
  }
  try {
    const val = await SecureStore.getItemAsync(SERVER_URL_KEY);
    return val ? normalizeServerUrl(val) : DEFAULT_VPN_API_URL;
  } catch {
    return DEFAULT_VPN_API_URL;
  }
}

export async function saveServerUrl(url: string): Promise<string> {
  const normalized = normalizeServerUrl(url);
  if (Platform.OS === "web") {
    webMemoryFallback = normalized;
    try {
      globalThis.localStorage?.setItem(SERVER_URL_KEY, normalized);
    } catch {
      // ignore storage quota errors on web
    }
    return normalized;
  }
  await SecureStore.setItemAsync(SERVER_URL_KEY, normalized);
  return normalized;
}

export async function clearSavedServerUrl(): Promise<string> {
  if (Platform.OS === "web") {
    webMemoryFallback = null;
    try {
      globalThis.localStorage?.removeItem(SERVER_URL_KEY);
    } catch {
      // ignore
    }
    return DEFAULT_VPN_API_URL;
  }
  try {
    await SecureStore.deleteItemAsync(SERVER_URL_KEY);
  } catch {
    // ignore
  }
  return DEFAULT_VPN_API_URL;
}
