# Breathwork, Meditation & Guided Protocol Player

## What & Why
The Mind pillar's breathwork and meditation flows are placeholders: there is no audio-guided session, no animated player, no smart protocol suggestion, and finished sessions don't reliably land in history or move the score. The same guided-player concept also belongs in Move, Fuel, and Recover protocols. This task delivers the full in-app Mind protocol experience and extends it to all pillars.

## Done looks like
- **Audio-guided breathing (#33):** a real step-by-step animated breathwork player uses expo-av (or the existing expo-audio setup) to play inhale/hold/exhale cues; user follows along in the app.
- **Breathwork session in History (#34):** finishing a session writes a `PillarProtocolCompletion` with `breathworkDone: true`, feeds through `applyActionsToDay`, and the Mind score updates visibly; confirmed by a regression test.
- **Smart protocol suggestion (#35):** the Protocols list surfaces the top-matching protocol for today's score/state as a pinned card instead of listing all equally; deterministic, no LLM.
- **Animated player (#40):** the breathwork screen has an animated circle that breathes with the user (Reanimated 4, respects `useReducedMotion`); strictly monochrome, SVG defs use `useId`.
- **Real guided meditation (#42):** the meditation placeholder screen is replaced with a real step-by-step flow (scripted sessions, no audio required as fallback); no Lorem Ipsum.
- **Protocol player for all pillars (#46):** the breathwork/meditation player pattern (progress indicator, step text, completion hook) is extracted into a shared `GuidedProtocolPlayer` component used by Move, Fuel, and Mind protocol screens.
- **Mind session score test (#41):** a regression test asserts that a completed Mind protocol completion with `breathworkDone: true` increments the Mind pillar score the next day when the new day's baseline includes today's data.
- `pnpm --filter @workspace/health-coach run typecheck` passes.

## Out of scope
- TTS read-aloud of session text (separate voice task, already merged).
- LLM-generated session content.
- Wearable HRV feedback during breathwork.

## Steps
1. **Shared `GuidedProtocolPlayer` component (#46)** — build the reusable animated player (step text, progress ring, breathe circle, completion callback) in `components/`; strictly monochrome, `useReducedMotion`-safe, SVG ids via `useId`.
2. **Breathwork audio integration (#33, #40)** — wire expo-av/expo-audio cue playback into the player for inhale/hold/exhale; animated circle drives Reanimated; fallback to text-only when audio unavailable.
3. **Real meditation flow (#42)** — replace the placeholder with scripted step-by-step sessions using the shared player; at least 3 guided sessions (body scan, focus breath, sleep wind-down).
4. **Smart protocol suggestion (#35)** — add a deterministic `suggestTodayProtocol(score, pillar)` helper in `pillarEngines.ts` that ranks protocols by today's weakest driver and pins the winner at the top of the list.
5. **Score wiring + regression tests (#34, #41)** — ensure protocol completion writes `PillarProtocolCompletion` through `applyActionsToDay` with `breathworkDone: true`; add tests asserting History entry appears and Mind pillar score responds.

## Relevant files
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/feedbackLoop.ts`
- `artifacts/health-coach/lib/feedbackLoop.test.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/pillar/[key].tsx`
