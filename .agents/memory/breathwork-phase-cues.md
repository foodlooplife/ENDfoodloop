---
name: Breathwork phase haptics/audio cues
description: How phase-synchronized haptic/speech cues are wired in the breathwork player, and why they live outside the reduced-motion effect.
---

The breathwork player (`app/breathwork.tsx`) has two independent settings, `breathworkHapticsEnabled` / `breathworkAudioEnabled` (both default true, persisted in `FoodLoopContext`), that fire haptics + spoken German phase names via `expo-speech` on every `prog.phaseIdx` change while `stage === "running"`.

This lives in its own `useEffect`, separate from the existing scale/glow-driving effect that early-returns under `useReducedMotion()`. Haptics/audio are sensory cues, not motion, so they must NOT be gated by reduced-motion — keep them in a dedicated effect rather than folding into the animation effect.

**Why:** the animation effect intentionally skips work under reduced motion; reusing it would silently disable haptic/audio guidance for users who have reduced motion on, which is a different (accessibility) intent.

**How to apply:** any new phase-synced sensory feedback in this screen should follow the same pattern — a separate effect keyed on `[stage, running, prog.phaseIdx, ...settingFlags]`, `Platform.OS !== "web"` guards, and explicit `Speech.stop()` cleanup on pause/unmount/finish. No bundled audio files exist in the project; spoken cues via `expo-speech` were chosen over sourcing new sound assets.
