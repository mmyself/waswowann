import React from "react";
import { useLocalSearchParams } from "expo-router";
import { ChatView } from "@/src/components/ChatView";

export default function FundChatScreen() {
  const params = useLocalSearchParams<{ id: string; title?: string }>();
  const obsId = Array.isArray(params.id) ? params.id[0] : params.id;
  const title = Array.isArray(params.title) ? params.title[0] : params.title;

  return <ChatView scopeType="entity" scopeId={obsId || ""} entityTitle={title} />;
}
