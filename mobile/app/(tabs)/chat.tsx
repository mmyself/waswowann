import React from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChatView } from "@/src/components/ChatView";
import { Colors } from "@/src/theme/wasWoWann";

export default function ChatTabScreen() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.paper }} edges={["top", "left", "right"]}>
      <ChatView scopeType="global" scopeId="global" />
    </SafeAreaView>
  );
}
