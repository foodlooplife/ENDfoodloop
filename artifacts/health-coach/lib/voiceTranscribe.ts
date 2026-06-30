/**
 * Pure, react-native-free transcription pipeline for the voice Coach input.
 *
 * Extracted out of `components/VoiceCaptureBar.tsx` so the failure modes
 * (network drop, non-ok HTTP, 503, partial transcript) can be unit-tested
 * with a mocked fetch. The component maps the returned outcome onto its UI
 * state; this module owns the decision logic so a dropped connection can
 * never silently fall through without surfacing an error.
 *
 * Has NO react-native / expo imports so `node --import tsx --test` can load it.
 */

/** Minimum word count for a transcript to be forwarded to the Coach. */
export const MIN_WORD_COUNT = 2;
/** Minimum character count (secondary guard). */
export const MIN_CHAR_COUNT = 6;

/** Shown when the request fails (network drop, thrown fetch, or non-ok HTTP). */
export const VOICE_ERROR_PROCESS = "Aufnahme konnte nicht verarbeitet werden";
/** Shown when the server returns ok but no transcript text. */
export const VOICE_ERROR_NO_TEXT = "Kein Text erkannt — bitte wiederholen";
/** Shown when the transcript is too short to be a meaningful message. */
export const VOICE_ERROR_TOO_SHORT = "Zu kurz — bitte deutlicher sprechen";

export function buildTranscribeUrl(domain: string): string {
  if (domain) return `https://${domain}/api/coach/transcribe`;
  return "/api/coach/transcribe";
}

/**
 * Reasons the mic cannot record on this platform / right now. Surfaced as a
 * muted (mic-off) affordance with a friendly hint — NEVER a silently removed
 * button, so the user always understands voice is available on the device.
 */
export type VoiceDisabledReason = "web" | "permission" | "server";

/** Web has no expo-av recording — voice works in the native app instead. */
export const VOICE_HINT_WEB = "Spracheingabe gibt es in der FoodLoop-App auf deinem iPhone";
/** Microphone permission was denied — point the user to Settings. */
export const VOICE_HINT_PERMISSION = "Erlaube den Mikrofon-Zugriff in den Einstellungen für die Spracheingabe";
/** Server has no transcription key configured (503). */
export const VOICE_HINT_SERVER = "Spracheingabe ist gerade nicht verfügbar — versuche es später erneut";

/** Maps a disabled reason to a friendly, user-facing German hint. */
export function voiceDisabledHint(reason: VoiceDisabledReason): string {
  switch (reason) {
    case "web":
      return VOICE_HINT_WEB;
    case "permission":
      return VOICE_HINT_PERMISSION;
    case "server":
      return VOICE_HINT_SERVER;
  }
}

export type TranscribeOutcome =
  | { kind: "unavailable" }
  | { kind: "error"; message: string }
  | { kind: "transcript"; text: string };

/**
 * Run the transcription request and classify the result.
 *
 * Every non-success path resolves to either `unavailable` (503 — feature not
 * configured server-side) or `error` (with a user-facing German message). A
 * thrown fetch (dropped connection) is caught here and mapped to an error, so
 * the caller never has to treat a rejection as a silent no-op.
 */
export async function transcribeAudio(
  fetchFn: typeof fetch,
  url: string,
  body: FormData,
): Promise<TranscribeOutcome> {
  try {
    const res = await fetchFn(url, { method: "POST", body });

    if (res.status === 503) return { kind: "unavailable" };
    if (!res.ok) return { kind: "error", message: VOICE_ERROR_PROCESS };

    const data = (await res.json()) as { transcript?: string };
    if (!data.transcript) return { kind: "error", message: VOICE_ERROR_NO_TEXT };

    const trimmed = data.transcript.trim();
    const wordCount = trimmed.split(/\s+/).filter(Boolean).length;

    if (trimmed.length < MIN_CHAR_COUNT || wordCount < MIN_WORD_COUNT) {
      return { kind: "error", message: VOICE_ERROR_TOO_SHORT };
    }

    return { kind: "transcript", text: trimmed };
  } catch {
    return { kind: "error", message: VOICE_ERROR_PROCESS };
  }
}

export interface RecordingResult {
  uri: string;
  durationMs: number;
}

/**
 * Resolve a capture interaction into an outcome.
 *
 * - `cancel` discards the audio: it calls `cancelRecording` and resolves to
 *   `null` WITHOUT ever invoking `transcribe`, so a cancelled session can
 *   never forward a transcript to the Coach.
 * - `stop` finalizes the recording and, only if a file was produced, runs the
 *   transcription pipeline.
 */
export async function resolveVoiceCapture(opts: {
  action: "stop" | "cancel";
  stopRecording: () => Promise<RecordingResult | null>;
  cancelRecording: () => Promise<void>;
  transcribe: (uri: string) => Promise<TranscribeOutcome>;
}): Promise<TranscribeOutcome | null> {
  if (opts.action === "cancel") {
    await opts.cancelRecording();
    return null;
  }

  const result = await opts.stopRecording();
  if (!result) return null;
  return opts.transcribe(result.uri);
}
