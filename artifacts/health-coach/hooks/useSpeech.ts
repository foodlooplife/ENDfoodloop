import * as Speech from "expo-speech";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

export interface SpeechResult {
  available: boolean;
  speakingId: string | null;
  speak: (id: string, text: string) => void;
  stop: () => void;
}

/**
 * Thin wrapper around expo-speech for TTS in the Coach screen.
 *
 * - `available` is false on web (expo-speech is unavailable there).
 * - `speakingId` tracks which bubble is currently being read aloud.
 * - `speak(id, text)` starts speech; calling again with the same id stops it.
 * - `stop()` cancels any ongoing playback.
 */
export function useSpeech(): SpeechResult {
  const available = Platform.OS !== "web";
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const activeId = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (available) Speech.stop();
    };
  }, [available]);

  const stop = useCallback(() => {
    if (available) Speech.stop();
    activeId.current = null;
    setSpeakingId(null);
  }, [available]);

  const speak = useCallback(
    (id: string, text: string) => {
      if (!available) return;

      if (activeId.current === id) {
        stop();
        return;
      }

      Speech.stop();
      activeId.current = id;
      setSpeakingId(id);

      Speech.speak(text, {
        language: "de-DE",
        onDone: () => {
          if (activeId.current === id) {
            activeId.current = null;
            setSpeakingId(null);
          }
        },
        onStopped: () => {
          if (activeId.current === id) {
            activeId.current = null;
            setSpeakingId(null);
          }
        },
        onError: () => {
          if (activeId.current === id) {
            activeId.current = null;
            setSpeakingId(null);
          }
        },
      });
    },
    [available, stop],
  );

  return { available, speakingId, speak, stop };
}
