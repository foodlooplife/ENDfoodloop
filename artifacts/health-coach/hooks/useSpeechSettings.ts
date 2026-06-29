import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "foodloop_speech_settings";

export type SpeechRate = 0.75 | 1 | 1.25 | 1.5;
export const SPEECH_RATES: SpeechRate[] = [0.75, 1, 1.25, 1.5];
export const SPEECH_RATE_LABELS: Record<SpeechRate, string> = {
  0.75: "0.75×",
  1: "1×",
  1.25: "1.25×",
  1.5: "1.5×",
};

export interface SpeechSettings {
  rate: SpeechRate;
  voice: string | null;
}

const DEFAULT: SpeechSettings = { rate: 1, voice: null };

export function useSpeechSettings() {
  const [settings, setSettings] = useState<SpeechSettings>(DEFAULT);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as Partial<SpeechSettings>;
            setSettings({ ...DEFAULT, ...parsed });
          } catch {
          }
        }
      })
      .finally(() => setLoaded(true));
  }, []);

  const update = useCallback(async (patch: Partial<SpeechSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  return { settings, loaded, update };
}
