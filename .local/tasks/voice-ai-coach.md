# Voice AI Coach — Spracheingabe für den Coach

## What & Why
Users currently can only chat with the AI Coach by typing. Adding voice input removes the biggest friction for in-motion usage (post-workout, cooking, morning routine) and makes FoodLoop feel like a true AI health companion. The Coach already has full health context and a deterministic response engine; this task wires a microphone button to a speech-to-text pipeline, sends the transcript to the existing coach logic, and displays the structured reply — all within the existing Coach tab flow.

## Done looks like
- A microphone button appears in the Coach tab input bar alongside the existing text input
- Tapping the mic button starts recording; the button animates into a live audio-waveform indicator (Reanimated-driven bar animation, monochrome) with a "Tippen zum Beenden" hint
- On release / second tap, recording stops and a "Verarbeite…" skeleton row appears in the chat
- The transcript is displayed as the user's message bubble, then the Coach's structured reply streams in (same progressive-reveal animation as today)
- If the device has no microphone or permission is denied, the mic button is hidden gracefully with no crash
- The full conversation (voice-initiated or typed) is saved to existing coach history in context
- The "Sprechen" CTA on the Today screen `AICoachCard` (added in the Home Screen Redesign task) navigates to the Coach tab and immediately opens the mic — no extra tap needed
- A clear one-line medical disclaimer appears the first time voice is used: "FoodLoop ist kein Arzt. Bitte wende dich bei medizinischen Fragen an einen Arzt."
- All safety-layer rules from `lib/coach.ts` (red-flag detection, medical routing) apply to voice-transcribed messages identically to typed ones

## Out of scope
- Text-to-speech / voice output from the Coach (Coach replies are always text)
- Server-side voice processing or Whisper API (STT runs on-device via `expo-speech` recognition or `expo-av` + a lightweight on-device model; if unavailable the feature gracefully degrades to text-only)
- Real-time streaming transcription
- Storing audio recordings anywhere
- Changes to the deterministic score or coach response engines

## Steps

1. **Evaluate and install STT library** — Check whether `expo-speech` provides recognition on iOS (it does not for input). Use `@react-native-voice/voice` (community) or `expo-av` with a native recording flow + the existing api-server as a Whisper proxy. Pick the simpler path: record audio with `expo-av`, POST the blob to a new `/api/coach/transcribe` endpoint that calls OpenAI Whisper, return the transcript. Add the package to `artifacts/health-coach` and add the `POST /api/coach/transcribe` route to the api-server (multipart form, returns `{ transcript: string }`). Gate behind an OpenAI API key secret (`OPENAI_API_KEY`) — if the key is absent, the endpoint returns 503 and the mic button is hidden on the client.

2. **Build `useVoiceRecorder` hook** — Encapsulates `expo-av` recording lifecycle: `startRecording`, `stopRecording` → `{ uri, durationMs }`. Handles microphone permission request on first use (via `Audio.requestPermissionsAsync()`). Returns `{ isRecording, startRecording, stopRecording, permissionGranted }`. If permission is denied, `permissionGranted` is false and the caller hides the mic button.

3. **Build `VoiceCaptureBar` component** — Renders inside the Coach input area. When idle: a small monochrome mic icon button. When recording: a row of animated bars (5 bars, heights driven by a looping Reanimated `withRepeat` spring — not real audio levels, just visual rhythm) + "Tippen zum Beenden" label + a red-ring timer badge showing elapsed seconds. On stop: shows "Verarbeite Sprache…" spinner. Posts the recorded file URI to `/api/coach/transcribe`; on success, calls `onTranscript(text)` prop which inserts the text into the existing Coach send flow.

4. **Integrate into Coach tab** — In `app/(tabs)/coach.tsx`, replace the existing plain text input bar with a composition that includes `VoiceCaptureBar` alongside the text field. The `onTranscript` callback sets the input value and immediately triggers `handleSend()` so the voice message flows through the exact same coach-response pipeline as typed messages. No changes to `lib/coach.ts` or the response rendering.

5. **First-use disclaimer** — On the first voice session (tracked in AsyncStorage key `voiceDisclaimerShown`), show a one-time modal with the medical disclaimer and an "Verstanden" confirm button before recording starts. Subsequent sessions skip the modal.

6. **Deep-link from Today screen** — Add a `useEffect` in `app/(tabs)/coach.tsx` that detects `searchParams.get('intent') === 'voice'` and auto-triggers `startRecording()` after a 300 ms mount delay (gives the tab animation time to settle). The "Sprechen" CTA in the Today screen `AICoachCard` navigates to `/coach?intent=voice`.

7. **API server route** — Add `POST /api/coach/transcribe` to the api-server. Accepts `multipart/form-data` with a `file` field. Forwards to OpenAI Whisper (`whisper-1`, `language: de`). Returns `{ transcript: string }`. If `OPENAI_API_KEY` is not set, returns `{ error: "not_configured", status: 503 }`. Add `openai` package to api-server dependencies.

8. **Typecheck and safety pass** — Run `pnpm --filter @workspace/health-coach run typecheck` and `pnpm --filter @workspace/api-server run typecheck`. Verify the safety layer in `lib/coach.ts` is invoked on transcribed text. Verify the mic button is absent when permission is denied or the API is not configured.

## Relevant files
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/components/ui.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/api-server/src/index.ts`
