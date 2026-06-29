import * as Speech from "expo-speech";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

import type { SpeechRate } from "./useSpeechSettings";

export interface SpeechResult {
  available: boolean;
  speakingId: string | null;
  speak: (id: string, text: string) => void;
  stop: () => void;
}

export interface SpeechOptions {
  rate?: SpeechRate;
  voice?: string | null;
}

/**
 * Thin wrapper around expo-speech for TTS in the Coach screen.
 *
 * - `available` is false on web (expo-speech is unavailable there).
 * - `speakingId` tracks which bubble is currently being read aloud.
 * - `speak(id, text)` starts speech; calling again with the same id stops it.
 * - `stop()` cancels any ongoing playback.
 * - Accepts optional `options.rate` (0.75–1.5) and `options.voice` (BCP-47 identifier).
 */
export function useSpeech(options: SpeechOptions = {}): SpeechResult {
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

      const speechOpts: Speech.SpeechOptions = {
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
      };

      if (options.rate != null) speechOpts.rate = options.rate;
      if (options.voice) speechOpts.voice = options.voice;

      Speech.speak(text, speechOpts);
    },
    [available, stop, options.rate, options.voice],
  );

  return { available, speakingId, speak, stop };
}
