---
name: Mind pastel color exception gating
description: How the Mind pillar's sanctioned pastel color exception is wired into shared components without leaking into Recover/Move/Fuel/Twin/Home/Profile.
---

# Mind pastel color exception gating

Mind is the one screen sanctioned to break FoodLoop's strict monochrome rule (soft blue/lilac/pink pastel gradients, "Currently Playing" style player). The palette lives in `constants/mindAccent.ts` (`MIND_ACCENT`), fully separate from `constants/colors.ts`.

**Rules:**
- Shared components used by multiple pillars (`ProtocolCard`/`GuidedProtocols` in `PillarSharedParts.tsx`, `ProtocolPlayer.tsx`) branch on an existing discriminator they already receive — `pk === "mind"` (pillar key prop) or `protocol.pillar === "mind"` — never add a new prop just for color. Non-mind branches must stay byte-identical to the original monochrome code (kept as the `else` branch).
- Mind-exclusive standalone screens (e.g. `app/breathwork.tsx`, which is reachable from multiple entry points app-wide but is conceptually always a Mind feature) get the pastel treatment unconditionally — no gating needed there.
- `MIND_ACCENT`/`mindAccent` should only ever be imported by: the Mind hero/player components, `MindDetailScreen.tsx`, the mind-gated branches of `PillarSharedParts.tsx`/`ProtocolPlayer.tsx`, and `breathwork.tsx`. Grep for `MIND_ACCENT|mindAccent` importers as a regression check — any other file picking it up is a leak.
- `expo-linear-gradient` is used for gradient covers/progress/buttons (already an installed dep) — no new dependency needed.

**Why:** the user explicitly authorized color ONLY on Mind (mirrors the earlier Connect/Studio-Booking `connectAccent.ts` exception and the Digital Twin hologram exception); everything else in the app must stay strictly black/white.

**Verification note:** `/pillar/mind` and `/breathwork` screenshots on web often come back blank due to the pre-existing LaunchSequence/onboarding gate re-triggering on web reload (see `screenshot-launch-sequence.md`) — verify visual/compile correctness via `tsc --noEmit` + a full Metro web bundle fetch (check HTTP 200, module count, and grep for the new component/style names), not screenshots.
