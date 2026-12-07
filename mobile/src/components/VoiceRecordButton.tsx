import React, { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { mobileApi } from "@/src/api/client";
import { useConnection } from "@/src/context/ConnectionContext";
import { Colors, Radius } from "@/src/theme/wasWoWann";

interface VoiceRecordButtonProps {
  disabled?: boolean;
  onTranscript: (text: string) => void;
  onError: (message: string) => void;
}

export function VoiceRecordButton({
  disabled,
  onTranscript,
  onError,
}: VoiceRecordButtonProps) {
  const { serverUrl } = useConnection();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);
  const [transcribing, setTranscribing] = useState(false);

  const toggleRecording = async () => {
    if (transcribing || disabled) return;

    if (recorderState.isRecording) {
      setTranscribing(true);
      try {
        await recorder.stop();
        const uri = recorder.uri;
        if (!uri) {
          onError("Keine Audioaufnahme gefunden.");
          return;
        }
        const res = await mobileApi.transcribeAudio(serverUrl, uri, "audio/m4a", "voice.m4a");
        if (res.text.trim()) {
          onTranscript(res.text.trim());
        }
      } catch (err) {
        onError(
          err instanceof Error
            ? err.message
            : "Sprachtranskription fehlgeschlagen."
        );
      } finally {
        setTranscribing(false);
        void setAudioModeAsync({ allowsRecording: false });
      }
      return;
    }

    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        onError("Mikrofonberechtigung wurde nicht erteilt.");
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "Mikrofon konnte nicht gestartet werden."
      );
    }
  };

  const recording = recorderState.isRecording;

  return (
    <Pressable
      onPress={() => void toggleRecording()}
      disabled={disabled || transcribing}
      accessibilityRole="button"
      accessibilityLabel={recording ? "Aufnahme stoppen" : "Sprachnachricht aufnehmen"}
      style={({ pressed }) => [
        styles.button,
        recording && styles.buttonRecording,
        (disabled || transcribing) && styles.buttonDisabled,
        pressed && styles.buttonPressed,
      ]}
    >
      {transcribing ? (
        <ActivityIndicator size="small" color={Colors.ink} />
      ) : (
        <Ionicons
          name={recording ? "stop" : "mic-outline"}
          size={20}
          color={recording ? Colors.inverse : Colors.ink}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.lineStrong,
    backgroundColor: Colors.paper,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonRecording: {
    backgroundColor: Colors.rust,
    borderColor: Colors.rust,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonPressed: {
    opacity: 0.78,
  },
});
