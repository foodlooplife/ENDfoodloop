import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { useColors } from "@/hooks/useColors";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import {
  buildTranscribeUrl,
  resolveVoiceCapture,
  transcribeAudio,
  voiceDisabledHint,
  type VoiceDisabledReason,
} from "@/lib/voiceTranscribe";

const DISCLAIMER_KEY = "foodloop_voice_disclaimer_shown";
const NUM_BARS = 5;
const BAR_HEIGHTS = [18, 28, 36, 26, 20];

const domain = process.env.EXPO_PUBLIC_DOMAIN ?? "";

interface Props {
  onTranscript: (text: string) => void;
  autoStart?: boolean;
}

/**
 * VoiceCaptureBar — mic button + animated waveform + transcription pipeline.
 *
 * When idle: a small monochrome mic icon button.
 * When recording: 5 animated bars + "Abbrechen" + elapsed-seconds badge.
 * After stop: "Verarbeite Sprache…" spinner.
 * On transcript: validates minimum length/word-count, then calls onTranscript(text).
 * On error: shows a brief inline error message.
 * Cancel during recording: discards audio, no transcript, no chat bubble.
 *
 * Never silently removed. When recording isn't possible it shows a muted
 * mic-off affordance that, on tap, explains why and that voice is available on
 * the device:
 * - Running on web (expo-av recording is not supported) → reason "web"
 * - Microphone permission denied → reason "permission"
 * - OPENAI_API_KEY not configured on the server (503 after first attempt) → reason "server"
 */
export function VoiceCaptureBar({ onTranscript, autoStart = false }: Props) {
  const c = useColors();
  const { isRecording, permissionGranted, elapsedMs, startRecording, stopRecording, cancelRecording } =
    useVoiceRecorder();

  const [processing, setProcessing] = useState(false);
  // Why the mic can't record right now. `null` = recordable. On web (no expo-av
  // recording), a denied permission, or a server without a transcription key we
  // show a muted mic-off affordance with a friendly hint — never a silently
  // removed button, so voice stays discoverable and its availability is clear.
  const [disabledReason, setDisabledReason] = useState<VoiceDisabledReason | null>(
    Platform.OS === "web" ? "web" : null,
  );
  const [showDisclaimer, setShowDisclaimer] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoStartHandled = useRef(false);

  const elapsed = Math.floor(elapsedMs / 1000);

  useEffect(() => {
    if (permissionGranted === false) setDisabledReason("permission");
  }, [permissionGranted]);

  const showError = useCallback((msg: string) => {
    setErrorMsg(msg);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => {
      setErrorMsg(null);
    }, 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    };
  }, []);

  const handleStart = useCallback(async () => {
    const shown = await AsyncStorage.getItem(DISCLAIMER_KEY);
    if (!shown) {
      setShowDisclaimer(true);
      return;
    }
    await startRecording();
  }, [startRecording]);

  const handleDisclaimerConfirm = useCallback(async () => {
    await AsyncStorage.setItem(DISCLAIMER_KEY, "1");
    setShowDisclaimer(false);
    await startRecording();
  }, [startRecording]);

  const transcribe = useCallback(async (uri: string) => {
    setProcessing(true);
    try {
      const formData = new FormData();
      formData.append("file", {
        uri,
        name: "voice.m4a",
        type: "audio/m4a",
      } as unknown as Blob);

      return await transcribeAudio(fetch, buildTranscribeUrl(domain), formData);
    } finally {
      setProcessing(false);
    }
  }, []);

  const runCapture = useCallback(
    async (action: "stop" | "cancel") => {
      const outcome = await resolveVoiceCapture({
        action,
        stopRecording,
        cancelRecording,
        transcribe,
      });

      if (!outcome) return; // cancelled or no audio — discard silently.

      if (outcome.kind === "unavailable") {
        // Server has no transcription key (503). Keep a muted, persistent mic-off
        // affordance with a hint instead of removing the button — never silent.
        setDisabledReason("server");
        return;
      }

      if (outcome.kind === "error") {
        showError(outcome.message);
        return;
      }

      onTranscript(outcome.text);
    },
    [stopRecording, cancelRecording, transcribe, onTranscript, showError],
  );

  const handleCancel = useCallback(() => runCapture("cancel"), [runCapture]);

  const handleStop = useCallback(() => runCapture("stop"), [runCapture]);

  const handleToggle = useCallback(() => {
    // When the mic isn't recordable, a tap surfaces the friendly reason rather
    // than doing nothing — the affordance is always discoverable.
    if (disabledReason) {
      showError(voiceDisabledHint(disabledReason));
      return;
    }
    if (isRecording) {
      handleStop();
    } else {
      handleStart();
    }
  }, [disabledReason, isRecording, handleStop, handleStart, showError]);

  useEffect(() => {
    if (autoStart && !autoStartHandled.current && !disabledReason) {
      autoStartHandled.current = true;
      const t = setTimeout(() => handleStart(), 300);
      return () => clearTimeout(t);
    }
  }, [autoStart, disabledReason, handleStart]);

  return (
    <>
      <DisclaimerModal
        visible={showDisclaimer}
        onConfirm={handleDisclaimerConfirm}
        onDismiss={() => setShowDisclaimer(false)}
      />

      {errorMsg ? (
        <View style={[styles.processingRow, { backgroundColor: c.surfaceSunken, borderRadius: c.radius }]}>
          <Feather name="alert-circle" size={14} color={c.secondary} />
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, flex: 1 }}>
            {errorMsg}
          </Text>
        </View>
      ) : processing ? (
        <View style={[styles.processingRow, { backgroundColor: c.surfaceSunken, borderRadius: c.radius }]}>
          <ActivityIndicator size="small" color={c.ink} />
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary }}>
            Verarbeite Sprache…
          </Text>
        </View>
      ) : isRecording ? (
        <View style={[styles.recordingRow, { backgroundColor: c.surfaceSunken, borderRadius: c.radius }]}>
          <Pressable onPress={handleToggle} style={styles.waveformArea} accessibilityRole="button" accessibilityLabel="Aufnahme beenden">
            <WaveformBars color={c.ink} />
          </Pressable>
          <View style={[styles.timerBadge, { backgroundColor: c.ink }]}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#fff" }}>
              {elapsed}s
            </Text>
          </View>
          <Pressable
            onPress={handleCancel}
            style={({ pressed }) => [styles.cancelBtn, { borderColor: c.border }, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel="Aufnahme abbrechen"
          >
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
              Abbrechen
            </Text>
          </Pressable>
        </View>
      ) : disabledReason ? (
        <Pressable
          onPress={handleToggle}
          style={({ pressed }) => [
            styles.micBtn,
            { backgroundColor: c.surfaceSunken, borderColor: c.border },
            pressed && { opacity: 0.7 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={voiceDisabledHint(disabledReason)}
        >
          <Feather name="mic-off" size={18} color={c.tertiary} />
        </Pressable>
      ) : (
        <Pressable
          onPress={handleToggle}
          style={({ pressed }) => [
            styles.micBtn,
            { backgroundColor: c.surface, borderColor: c.border },
            pressed && { opacity: 0.7 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Spracheingabe starten"
        >
          <Feather name="mic" size={18} color={c.ink} />
        </Pressable>
      )}
    </>
  );
}

function WaveformBars({ color }: { color: string }) {
  return (
    <View style={styles.barsRow}>
      {BAR_HEIGHTS.map((h, i) => (
        <AnimatedBar key={i} maxHeight={h} delay={i * 80} color={color} />
      ))}
    </View>
  );
}

function AnimatedBar({ maxHeight, delay, color }: { maxHeight: number; delay: number; color: string }) {
  const reduce = useReducedMotion();
  const h = useSharedValue(6);

  useEffect(() => {
    if (reduce) {
      h.value = maxHeight * 0.6;
      return;
    }
    const t = setTimeout(() => {
      h.value = withRepeat(
        withSequence(
          withTiming(maxHeight, { duration: 280, easing: Easing.inOut(Easing.sin) }),
          withTiming(6, { duration: 280, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      );
    }, delay);
    return () => clearTimeout(t);
  }, [h, maxHeight, delay, reduce]);

  const style = useAnimatedStyle(() => ({ height: h.value }));

  return (
    <Animated.View
      style={[
        { width: 4, borderRadius: 3, backgroundColor: color },
        style,
      ]}
    />
  );
}

function DisclaimerModal({
  visible,
  onConfirm,
  onDismiss,
}: {
  visible: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  const c = useColors();
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalCard, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Feather name="mic" size={26} color={c.ink} style={{ alignSelf: "center", marginBottom: 14 }} />
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, marginBottom: 10, textAlign: "center" }}>
            Sprach-Coach
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, lineHeight: 22, textAlign: "center", marginBottom: 22 }}>
            FoodLoop ist kein Arzt. Bitte wende dich bei medizinischen Fragen an einen Arzt.
          </Text>
          <Pressable
            onPress={onConfirm}
            style={({ pressed }) => [
              styles.confirmBtn,
              { backgroundColor: c.ink },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>
              Verstanden
            </Text>
          </Pressable>
          <Pressable onPress={onDismiss} style={{ marginTop: 12, alignSelf: "center" }}>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary }}>
              Abbrechen
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  micBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  recordingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    height: 40,
  },
  waveformArea: {
    flex: 1,
    justifyContent: "center",
    alignItems: "flex-start",
  },
  processingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    height: 36,
  },
  barsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    height: 36,
  },
  timerBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  cancelBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  modalCard: {
    width: "100%",
    maxWidth: 340,
    borderRadius: 24,
    padding: 28,
    borderWidth: StyleSheet.hairlineWidth,
  },
  confirmBtn: {
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
});
