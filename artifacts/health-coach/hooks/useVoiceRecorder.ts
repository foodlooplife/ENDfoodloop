import { Audio } from "expo-av";
import { useCallback, useEffect, useRef, useState } from "react";

export interface VoiceRecorderResult {
  isRecording: boolean;
  permissionGranted: boolean | null;
  elapsedMs: number;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<{ uri: string; durationMs: number } | null>;
  cancelRecording: () => Promise<void>;
}

/**
 * Encapsulates expo-av recording lifecycle for voice input.
 *
 * - Requests microphone permission on first call to startRecording.
 * - Returns permissionGranted = null until the first permission check.
 * - If permission is denied, permissionGranted = false and the mic button
 *   should be hidden gracefully.
 * - stopRecording resolves with the file URI + duration, or null on failure.
 * - cancelRecording discards the audio without returning a URI; no transcript
 *   will be produced from a cancelled session.
 */
export function useVoiceRecorder(): VoiceRecorderResult {
  const [isRecording, setIsRecording] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);

  const recordingRef = useRef<Audio.Recording | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (recordingRef.current) {
        recordingRef.current.stopAndUnloadAsync().catch(() => {});
      }
    };
  }, []);

  const _clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const startRecording = useCallback(async () => {
    try {
      const { status } = await Audio.requestPermissionsAsync();
      const granted = status === "granted";
      setPermissionGranted(granted);
      if (!granted) return;

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY,
      );
      recordingRef.current = recording;

      startTimeRef.current = Date.now();
      setElapsedMs(0);
      setIsRecording(true);

      timerRef.current = setInterval(() => {
        setElapsedMs(Date.now() - startTimeRef.current);
      }, 250);
    } catch {
      setIsRecording(false);
    }
  }, []);

  const stopRecording = useCallback(async (): Promise<{
    uri: string;
    durationMs: number;
  } | null> => {
    _clearTimer();
    setIsRecording(false);

    const rec = recordingRef.current;
    if (!rec) return null;
    recordingRef.current = null;

    try {
      await rec.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
      const uri = rec.getURI();
      const status = await rec.getStatusAsync();
      const durationMs = status.durationMillis ?? (Date.now() - startTimeRef.current);
      return uri ? { uri, durationMs } : null;
    } catch {
      return null;
    }
  }, []);

  /**
   * Discard the current recording without producing a transcript.
   * Safe to call even when not recording (no-op).
   */
  const cancelRecording = useCallback(async () => {
    _clearTimer();
    setIsRecording(false);

    const rec = recordingRef.current;
    if (!rec) return;
    recordingRef.current = null;

    try {
      await rec.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
    } catch {
      // Swallow — we're discarding intentionally; no need to surface errors.
    }
  }, []);

  return { isRecording, permissionGranted, elapsedMs, startRecording, stopRecording, cancelRecording };
}
