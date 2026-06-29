---
name: Digital Twin tab & Home screen design
description: The Digital Twin is its OWN centered bottom-tab (app/(tabs)/twin.tsx). The ACTIVE body is the realistic dark-stage photoreal PNG hologram (DigitalTwinBody); the 3D GL body (DigitalTwinBody3D) is orphaned but kept. NOT on Home. Home leads with a compact Biological Score card. Score is only visualized, never recomputed.
---

## Current state (durable)

- **Twin is its own bottom tab, CENTERED in the nav bar** (`app/(tabs)/twin.tsx`, route
  `/twin`). Tab order: Home, Loop, **Twin (center)**, Connect, Shop. **Coach is NOT a
  bar tab** — it stays a registered route (`href:null` classic) reached via an "AI Coach"
  pill in the Twin header + from Home. The classic layout uses a custom elevated center
  button (`TwinCenterButton`: dark circle + figure icon + small chat badge); forward the
  original tab props (`onPress`/`onLongPress`/`testID`/`accessibilityState`) through it.
- **Twin body = realistic dark-stage photoreal hologram (`components/DigitalTwinBody.tsx`),
  Reanimated + react-native-svg + gradient only (NO GL).** This is the ACTIVE twin wired
  into `twin.tsx`. Built to match the user's own reference image: a photoreal **translucent-
  blue anatomical body PNG** (`assets/images/twin/body-holo-male.png` / `-female.png`,
  3:4, transparent bg, gender-picked) on a **dark radial-blue stage** (deep-navy→blue SVG
  RadialGradient) with a seeded mulberry32 starfield, a score-driven core glow, glowing
  feet pad (warm when warning), a scan-line sweep, calm breathing + a subtle ±4.5° sway
  (perspective 1200), and DATA-DRIVEN proportions via `computeBodyScale` (height→scaleY
  0.92–1.10, BMI+bodyfat→scaleX 0.90–1.18, nulls=neutral 1.0). 4 tappable anatomical
  ZoneNodes glued to the body via the shared transform. Takes `body={{heightCm,weightKg,
  bodyFatPct,gender}}` from `healthProfile` plus the score/pillar visual props. The
  component owns the dark rounded panel (full width); the `twin.tsx` wrapper is now just a
  transparent shadow (shadowColor `#000`, no white card).
- **`DigitalTwinBody3D` (expo-gl + three.js GLB body) is now ORPHANED but kept on purpose**
  (not deleted). It still imports `DigitalTwinBody` as its on-error fallback and now
  forwards `body` to it. If it is ever re-wired as the active twin, the GL-lifecycle gotcha
  below applies; while orphaned it is not rendered.
- **Score is only visualized, never recomputed.** `DigitalTwinBody` takes
  `{score, pillarScores, limitingPillar, warning, zones}` and maps them to visuals only:
  score → blue aura intensity; `pillarScores[pk]` → per-zone "vitality" halo (size +
  opacity); `limitingPillar` → orange accent + attention pulse; `warning` (overload) →
  red pulse. 4 tappable anatomical zones (mind=head, recover=chest, fuel=abdomen,
  move=legs) open a callout (state/influence/recommended action → `router.push(route)`).

## Scoped color override (body only) — durable decision

- The app is strictly monochrome, but a blue medical-hologram look is APPROVED for the Twin
  body ONLY. **The user later approved a DARK radial-blue stage** for the realistic body
  (it matches their own reference image) — this SUPERSEDES the earlier note that a dark/navy
  chamber was rejected (that rejection was about an OLD white-stage 2D body, no longer the
  case). Blue is confined to the twin stage + body; a VERY sparse FoodLoop-orange accent
  (limiting-pillar ring, warning) is allowed; the warm/red tone is overload-warning only;
  all OTHER app chrome stays grayscale. Tokens live in a local `TWIN` const inside
  `DigitalTwinBody.tsx`. **Do not** add them to `constants/colors.ts`, and keep even
  incidental hues (e.g. shadowColor) off the twin wrapper in `twin.tsx` — that stays
  monochrome.

## Twin body-image lesson (durable)

- The CURRENT active body (`assets/images/twin/body-holo-*.png`) is a photoreal
  translucent-blue FRONT-view body with a SERENE face — intentional, since the user's
  reference shows a face and the stage is front-only (light sway, no full turnaround).
  Generate with transparent bg + removeBackground, 3:4, body filling the frame head-to-toe.
- Image-gen gotcha that still holds: a pure SIDE/profile pose RELIABLY renders a face no
  matter the prompt, so a profile frame is unreliable — keep the twin FRONT-only. (An
  EARLIER 2D turntable needed a FACELESS body via explicit positive "no eyes/nose/mouth,
  blank head" prompting; that approach is no longer the active twin.) When regenerating,
  keep the same asset path + 3:4 aspect so the ZoneNode overlay fractions still align.

## Home screen (durable)

- Home (`app/(tabs)/index.tsx`) renders NO twin. It leads with a compact, tappable
  **Biological Score card** (big number + status label + four tappable pillar mini-bars,
  limiting pillar inked) → `/score-detail`, then "Beste Aktion heute", "Was hat sich
  geändert", Quick Actions, Coach card. `lib/dailyPlan.ts` (`buildDailyOperatingPlan`) is
  used only to derive `limitingPillar` + the best-action row, not its `OperatingPlan.tsx`
  rendering. **Dropped from Today, do NOT re-add:** ScoreHeroCard, "Fokus heute",
  "Nächste Schritte", "Deine Supplemente heute", Shop spotlight banner, inline
  `DigitalTwinCard`, the "Empfohlene Aktionen" rail + checkable `PlanTimeline`.

## Motion contract

- Reanimated/SVG/gradient/blur for ALL app chrome (no Skia). **Three.js / GL is allowed
  ONLY for the Twin body** (`DigitalTwinBody3D` via expo-gl + expo-three) — it is the one
  approved GL surface; everything else stays Reanimated/SVG. Every animated surface honors
  `useReducedMotion` (ambient motion snaps static) and gives every SVG Defs id a
  `useId`-unique suffix so concurrent instances never collide.

## GL / expo-gl lifecycle (durable gotcha)

- expo-gl `GLView` contexts and three.js renderers/geometries/materials are NOT
  garbage-collected — they MUST be explicitly disposed, and the standard React unmount
  effect is NOT enough here for three reasons:
  1. **Fallback without unmount:** `DigitalTwinBody3D` renders its 2D fallback by RETURNING
     `<DigitalTwinBody>` while staying mounted, so the unmount cleanup effect never fires on
     the error path — the `catch` must tear down explicitly.
  2. **Context re-create / remount:** a body-param `key` on `<GLView>` (height/weight/
     bodyfat/gender) remounts it to rebuild the silhouette, firing a fresh `onContextCreate`
     that must dispose the prior context first.
  3. **Async load races:** `onContextCreate` starts the RAF loop, then `await loadGltf()`;
     an unmount/remount during that await can leave a stale continuation that clobbers
     shared refs or a stale `catch` that tears down the NEWER valid context.
- **Pattern that works:** a `glGen` generation counter + a single `cleanupGl()` that bumps
  `glGen`, cancels the RAF, disposes all tracked geos/mats + renderer, and nulls refs.
  `onContextCreate` calls `cleanupGl()` at the top, captures `myGen = glGen.current`, and
  every continuation point (render loop tick, after `await loadGltf()`, and the `catch`)
  early-returns when `glGen.current !== myGen`. This is the durable fix — do not remove the
  generation guards.
