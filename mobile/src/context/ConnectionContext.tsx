import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { probeServerReachability } from "@/src/api/client";
import {
  clearSavedServerUrl,
  DEFAULT_VPN_API_URL,
  loadSavedServerUrl,
  saveServerUrl,
} from "@/src/storage/connectionStorage";

interface ConnectionContextValue {
  serverUrl: string;
  loading: boolean;
  vpnOffline: boolean;
  checking: boolean;
  refreshNonce: number;
  recheck: () => Promise<boolean>;
  updateServerUrl: (nextUrl: string) => Promise<string>;
  resetServerUrl: () => Promise<string>;
  triggerRefresh: () => void;
}

const ConnectionContext = createContext<ConnectionContextValue | null>(null);

export function ConnectionProvider({ children }: { children: React.ReactNode }) {
  const [serverUrl, setServerUrl] = useState<string>(DEFAULT_VPN_API_URL);
  const [loading, setLoading] = useState(true);
  const [vpnOffline, setVpnOffline] = useState(false);
  const [checking, setChecking] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const serverUrlRef = useRef(serverUrl);
  useEffect(() => {
    serverUrlRef.current = serverUrl;
  }, [serverUrl]);

  const recheck = useCallback(async (overrideUrl?: string): Promise<boolean> => {
    const target = overrideUrl || serverUrlRef.current;
    setChecking(true);
    try {
      const ok = await probeServerReachability(target);
      setVpnOffline(!ok);
      return ok;
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    loadSavedServerUrl()
      .then((saved) => {
        if (!active) return;
        setServerUrl(saved);
        serverUrlRef.current = saved;
        return recheck(saved);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [recheck]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void recheck();
      }
    });
    return () => sub.remove();
  }, [recheck]);

  const updateServerUrl = useCallback(
    async (nextUrl: string): Promise<string> => {
      const saved = await saveServerUrl(nextUrl);
      setServerUrl(saved);
      serverUrlRef.current = saved;
      await recheck(saved);
      setRefreshNonce((n) => n + 1);
      return saved;
    },
    [recheck]
  );

  const resetServerUrl = useCallback(async (): Promise<string> => {
    const def = await clearSavedServerUrl();
    setServerUrl(def);
    serverUrlRef.current = def;
    await recheck(def);
    setRefreshNonce((n) => n + 1);
    return def;
  }, [recheck]);

  const triggerRefresh = useCallback(() => {
    setRefreshNonce((n) => n + 1);
  }, []);

  return (
    <ConnectionContext.Provider
      value={{
        serverUrl,
        loading,
        vpnOffline,
        checking,
        refreshNonce,
        recheck,
        updateServerUrl,
        resetServerUrl,
        triggerRefresh,
      }}
    >
      {children}
    </ConnectionContext.Provider>
  );
}

export function useConnection(): ConnectionContextValue {
  const ctx = useContext(ConnectionContext);
  if (!ctx) {
    throw new Error("useConnection must be used inside ConnectionProvider");
  }
  return ctx;
}
