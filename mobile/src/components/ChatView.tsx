import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { isLikelyVpnOrNetworkError, mobileApi } from "@/src/api/client";
import { EditorialMarkdown } from "@/src/components/EditorialMarkdown";
import { VoiceRecordButton } from "@/src/components/VoiceRecordButton";
import { VpnNoticeBanner } from "@/src/components/VpnNoticeBanner";
import { useConnection } from "@/src/context/ConnectionContext";
import { Colors, Fonts, Radius, Spacing } from "@/src/theme/wasWoWann";
import type { ChatExecutedAction, ChatMessage, ChatScopeType } from "@/src/types/waswowann";
import { formatDateTime } from "@/src/utils/formatters";

interface ChatViewProps {
  scopeType: ChatScopeType;
  scopeId: string;
  entityTitle?: string;
}

function ActionChips({ actions }: { actions: ChatExecutedAction[] }) {
  const [expanded, setExpanded] = useState(false);
  if (!actions || actions.length === 0) return null;

  return (
    <View style={styles.actionsWrap}>
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        style={styles.actionsSummaryPill}
      >
        <Ionicons
          name={expanded ? "chevron-up" : "sparkles-outline"}
          size={13}
          color={Colors.onTrackText}
        />
        <Text style={styles.actionsSummaryText}>
          {actions.length === 1
            ? `✓ ${actions[0].summary}`
            : `✓ ${actions.length} Aktionen ausgeführt`}
        </Text>
      </Pressable>

      {expanded ? (
        <View style={styles.actionsList}>
          {actions.map((act, idx) => (
            <View key={idx} style={styles.actionItem}>
              <Text style={styles.actionType}>
                {act.ok ? "✓" : "!"} {act.type}
              </Text>
              <Text style={styles.actionText}>{act.summary}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function buildOptimisticUserMessage(
  scopeType: ChatScopeType,
  scopeId: string,
  content: string
): ChatMessage {
  const now = Date.now();
  return {
    id: `local-${now}`,
    scope_type: scopeType,
    scope_id: scopeId,
    role: "user",
    content,
    actions: [],
    created_at_ms: now,
  };
}

export function ChatView({ scopeType, scopeId, entityTitle }: ChatViewProps) {
  const { serverUrl, vpnOffline, checking, recheck, triggerRefresh } = useConnection();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);

  const suggestions =
    scopeType === "entity"
      ? [
          "Wie ist der aktuelle Stand & die Prognose?",
          "Notiere: heute kontrolliert, alles unauffällig.",
          "Setze ein neues Ziel für diesen Fund.",
        ]
      : [
          "Was steht bei meinen Funden als Nächstes an?",
          "Welche Ziele brauchen gerade Aufmerksamkeit?",
          "Fasse meinen aktuellen Weltlinien-Status zusammen.",
        ];

  useEffect(() => {
    let active = true;
    mobileApi
      .chatMessages(serverUrl, scopeType, scopeId)
      .then((res) => {
        if (!active) return;
        setMessages(res.messages);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        if (isLikelyVpnOrNetworkError(err)) {
          void recheck();
        }
        setError(
          err instanceof Error ? err.message : "Chatverlauf konnte nicht geladen werden."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [serverUrl, scopeType, scopeId, recheck]);

  const sendMessage = useCallback(async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);

    const optimisticUser = buildOptimisticUserMessage(scopeType, scopeId, text);
    setMessages((prev) => [...prev, optimisticUser]);
    setDraft("");

    try {
      const res = await mobileApi.sendChatMessage(serverUrl, {
        message: text,
        scope_type: scopeType,
        scope_id: scopeId,
      });
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUser.id),
        res.user_message,
        res.assistant_message,
      ]);
      if (res.executed_actions.length > 0 || res.updated_observation) {
        triggerRefresh();
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      setDraft(text);
      if (isLikelyVpnOrNetworkError(err)) {
        void recheck();
      }
      setError(err instanceof Error ? err.message : "Nachricht konnte nicht gesendet werden.");
    } finally {
      setSending(false);
    }
  }, [sending, serverUrl, scopeType, scopeId, triggerRefresh, recheck]);

  const handleClear = () => {
    Alert.alert(
      "Chatverlauf leeren?",
      "Der Chatverlauf dieser Ansicht wird geleert. Alle Funde, Messwerte und Ziele bleiben erhalten.",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Leeren",
          style: "destructive",
          onPress: async () => {
            try {
              await mobileApi.clearChatMessages(serverUrl, scopeType, scopeId);
              setMessages([]);
            } catch (err) {
              setError(
                err instanceof Error ? err.message : "Verlauf konnte nicht geleert werden."
              );
            }
          },
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      {vpnOffline ? (
        <View style={styles.bannerWrap}>
          <VpnNoticeBanner checking={checking} onRetry={() => void recheck()} />
        </View>
      ) : null}

      {messages.length > 0 ? (
        <View style={styles.subHeader}>
          <Text style={styles.subHeaderTitle} numberOfLines={1}>
            {scopeType === "entity" ? entityTitle || "Objekt-Chat" : "Globaler Weltlinien-Chat"}
          </Text>
          <Pressable onPress={handleClear} hitSlop={8}>
            <Text style={styles.clearLink}>Verlauf leeren</Text>
          </Pressable>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.rust} />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyTitle}>
                {scopeType === "entity"
                  ? entityTitle || "Dieses Ding"
                  : "Frag deine Weltlinien"}
              </Text>
              <Text style={styles.emptyBody}>
                Sprich oder schreibe ganz normal — du kannst Messwerte eintragen, Ziele setzen oder nach dem nächsten Schritt fragen.
              </Text>
              <View style={styles.suggestionsWrap}>
                {suggestions.map((s) => (
                  <Pressable
                    key={s}
                    onPress={() => void sendMessage(s)}
                    style={({ pressed }) => [
                      styles.suggestionChip,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.suggestionText}>{s}</Text>
                    <Ionicons name="arrow-forward" size={14} color={Colors.rust} />
                  </Pressable>
                ))}
              </View>
            </View>
          }
          renderItem={({ item }) => {
            const isUser = item.role === "user";
            return (
              <View style={[styles.bubbleWrap, isUser ? styles.bubbleRight : styles.bubbleLeft]}>
                <View style={[styles.bubble, isUser ? styles.userBubble : styles.assistantBubble]}>
                  {isUser ? (
                    <Text style={styles.userText}>{item.content}</Text>
                  ) : (
                    <EditorialMarkdown content={item.content} />
                  )}
                  <Text style={[styles.timeText, isUser && styles.userTimeText]}>
                    {formatDateTime(item.created_at_ms)}
                  </Text>
                </View>
                {!isUser ? <ActionChips actions={item.actions} /> : null}
              </View>
            );
          }}
        />
      )}

      {sending ? (
        <View style={styles.thinkingRow}>
          <ActivityIndicator size="small" color={Colors.rust} />
          <Text style={styles.thinkingText}>Antwort wird erstellt…</Text>
        </View>
      ) : null}

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <View style={styles.composer}>
        <VoiceRecordButton
          disabled={sending}
          onTranscript={(t) =>
            setDraft((prev) => (prev.trim() ? `${prev.trim()} ${t}` : t))
          }
          onError={(msg) => setError(msg)}
        />
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Nachricht oder Messwert eingeben…"
          placeholderTextColor={Colors.control}
          multiline
          maxLength={4000}
          style={styles.input}
        />
        <Pressable
          onPress={() => void sendMessage(draft)}
          disabled={sending || !draft.trim()}
          style={({ pressed }) => [
            styles.sendBtn,
            (!draft.trim() || sending) && styles.sendBtnDisabled,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="arrow-up" size={20} color={Colors.inverse} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: Colors.paper,
  },
  bannerWrap: {
    padding: Spacing.md,
    paddingBottom: 0,
  },
  subHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.line,
    backgroundColor: Colors.surface,
  },
  subHeaderTitle: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.muted,
    flex: 1,
    marginRight: 12,
  },
  clearLink: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: "600",
    color: Colors.rust,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    padding: Spacing.md,
    gap: 12,
    flexGrow: 1,
  },
  emptyWrap: {
    paddingTop: 28,
    gap: 12,
  },
  emptyTitle: {
    fontFamily: Fonts.serif,
    fontSize: 24,
    color: Colors.ink,
  },
  emptyBody: {
    fontFamily: Fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.muted,
  },
  suggestionsWrap: {
    gap: 8,
    marginTop: 8,
  },
  suggestionChip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    padding: 14,
  },
  suggestionText: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 14,
    fontWeight: "500",
    color: Colors.ink,
  },
  bubbleWrap: {
    maxWidth: "88%",
    gap: 6,
  },
  bubbleLeft: {
    alignSelf: "flex-start",
  },
  bubbleRight: {
    alignSelf: "flex-end",
  },
  bubble: {
    borderRadius: Radius.md,
    padding: 12,
    gap: 6,
  },
  userBubble: {
    backgroundColor: Colors.ink,
  },
  assistantBubble: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
  },
  userText: {
    fontFamily: Fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.inverse,
  },
  timeText: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: Colors.muted,
    alignSelf: "flex-end",
  },
  userTimeText: {
    color: Colors.control,
  },
  actionsWrap: {
    gap: 6,
    alignSelf: "flex-start",
  },
  actionsSummaryPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.onTrackBg,
    borderWidth: 1,
    borderColor: Colors.onTrackBorder,
    borderRadius: Radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  actionsSummaryText: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.onTrackText,
  },
  actionsList: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.sm,
    padding: 8,
    gap: 6,
  },
  actionItem: {
    gap: 2,
  },
  actionType: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: Colors.onTrackText,
  },
  actionText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.ink,
  },
  thinkingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
  },
  thinkingText: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    color: Colors.muted,
  },
  errorBox: {
    marginHorizontal: Spacing.md,
    marginBottom: 6,
    padding: 10,
    backgroundColor: Colors.brokenBg,
    borderWidth: 1,
    borderColor: Colors.brokenBorder,
    borderRadius: Radius.sm,
  },
  errorText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.brokenText,
  },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.line,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    backgroundColor: Colors.paper,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Fonts.sans,
    fontSize: 15,
    color: Colors.ink,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    backgroundColor: Colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    opacity: 0.35,
  },
  pressed: {
    opacity: 0.78,
  },
});
