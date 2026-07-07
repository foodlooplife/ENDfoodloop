# Coach Voice Input & Read-Aloud Controls

## What & Why
Voice input and read-aloud are accessibility-critical surfaces, but the voice capture flow swallows errors, can't be cancelled, and can forward a half-finished transcript to the Coach — a safety risk if a dangerous phrase is cut off before its meaning is complete. Read-aloud is also locked to one default voice/speed. This task makes voice input robust and gives users control over read-aloud, without touching the deterministic engine.

## Done looks like
- **All voice errors give feedback (#143):** the recorder's catch path shows a brief inline message ("Aufnahme konnte nicht verarbeitet werden") for network drops, timeouts, and malformed responses — never a silent reappearing button.
- **Cancel mid-recording (#144):** a swipe-to-cancel or "Abbrechen" affordance during recording discards the audio without transcribing or sending it (no `onTranscript` call, no chat bubble).
- **No advice on partial transcripts (#146):** a minimum length/confidence threshold gates the transcript before it reaches the Coach; below threshold the user is asked to repeat rather than the Coach replying to a truncated message.
- **Choose voice and speed (#147):** a settings row (in Profile → Einstellungen) lets users pick reading speed (0.75× / 1× / 1.25× / 1.5×) and, when multiple German voices exist, a preferred voice; the choice persists and is used by read-aloud.
- **Read-aloud survives a role switch (#148):** a test covers start-speaking → switch Coach role / scroll → speaking state is cleared correctly with no orphaned `speakingId`.
- `pnpm --filter @workspace/health-coach run typecheck` passes.

## Out of scope
- The deterministic Coach engine and its safety term lists (separate Coach Engine task).
- Today/Coach-screen presence and recommendation deep-links (separate Coach UI task).

## Steps
1. **Error feedback in the recorder (#143)** — surface a brief inline message from the catch path for network/timeout/bad-response failures.
2. **Cancel gesture (#144)** — add a swipe-to-cancel / "Abbrechen" affordance during recording that discards without transcribing or sending.
3. **Partial-transcript guard (#146)** — gate forwarding on a minimum length/confidence threshold; prompt to repeat when below threshold.
4. **Read-aloud voice & speed settings (#147)** — persisted speed (0.75×–1.5×) and optional German voice pick in Profile → Einstellungen, consumed by the speech hook.
5. **Read-aloud role-switch test (#148)** — add the test verifying speaking state clears correctly when the role changes mid-playback.

## Relevant files
- `artifacts/health-coach/components/VoiceCaptureBar.tsx`
- `artifacts/health-coach/hooks/useVoiceRecorder.ts`
- `artifacts/health-coach/hooks/useSpeech.ts`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/lib/coach.test.ts`
