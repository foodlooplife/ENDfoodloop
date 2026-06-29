---
name: Digital Twin tab & Home screen design
description: The Digital Twin is its OWN centered bottom-tab (app/(tabs)/twin.tsx) rendering a REAL 3D GL body (DigitalTwinBody3D via expo-gl + three.js) with a 2D image fallback (DigitalTwinBody). NOT on Home. Home leads with a compact Biological Score card. Score is only visualized, never recomputed.
---

## Current state (durable)

- **Twin is its own bottom tab, CENTERED in the nav bar** (`app/(tabs)/twin.tsx`, route
  `/twin`). Tab order: Home, Loop, **Twin (center)**, Connect, Shop. **Coach is NOT a
  bar tab** — it stays a registered route (`href:null` classic) reached via an "AI Coach"
  pill in the Twin header + from Home. The classic layout uses a custom elevated center
  button (`TwinCenterButton`: dark circle + figure icon + small chat badge); forward the
  original tab props (`onPress`/`onLongPress`/`testID`/`accessibilityState`) through it.
- **Twin body = REAL 3D GL hologram (`components/DigitalTwinBody3D.tsx`), with the 2D
  image body as the on-error fallback.** It uses expo-gl + expo-three (three.js): loads a
  GLB (`assets/models/twin/body.glb`, Mixamo X Bot), poses the idle clip, BAKES the skinned
  verts to world space (applyBoneTransform), merges geometry, then applies a **parametric
  silhouette morph from body params** (sex shoulder/hip taper + bodyfat belly/waist, group
  scale from height/BMI) so the figure ADAPTS to user data. Look = **blue translucent
  medical hologram** (shell shader + 4 pillar zone glows + 4 invisible raycast proxies for
  tappable zones). Rotation is **Y-axis-only, in-place** (camera never moves) with
  drag + inertia + idle spin; breathing; reduced-motion gated. On any GL/model error it
  falls back to `components/DigitalTwinBody.tsx` (the 2D faceless front/back PNG turntable,
  still used as the fallback hero). The 3D body takes `body={{heightCm,weightKg,bodyFatPct,
  gender}}` from `healthProfile` plus the score/pillar visual props.
- **GL lifecycle is a real gotcha — see "GL/expo-gl lifecycle" below.** The component shows
  the fallback by RETURNING `<DigitalTwinBody>` WITHOUT unmounting itself, so the unmount
  cleanup effect does NOT fire on fallback — teardown must be explicit.
- **Score is only visualized, never recomputed.** `DigitalTwinBody` takes
  `{score, pillarScores, limitingPillar, warning, zones}` and maps them to visuals only:
  score → blue aura intensity; `pillarScores[pk]` → per-zone "vitality" halo (size +
  opacity); `limitingPillar` → orange accent + attention pulse; `warning` (overload) →
  red pulse. 4 tappable anatomical zones (mind=head, recover=chest, fuel=abdomen,
  move=legs) open a callout (state/influence/recommended action → `router.push(route)`).

## Scoped color override (body only) — durable decision

- The app is strictly monochrome, but color is APPROVED for the Twin body ONLY, on a
  LIGHT/white stage (the user explicitly rejected a dark/navy "chamber"). Blue is confined
  to the body + scan overlay; a VERY sparse FoodLoop-orange accent (limiting-pillar ring,
  warning) is allowed; non-body chrome stays grayscale. Tokens live in a local `TWIN`
  const inside the component. **Do not** add them to `constants/colors.ts` and don't let
  the override leak into any other screen.

## Faceless body-image lesson (durable, reused by DigitalTwinBody)

- The body asset is a FACELESS transparent body (smooth blank ovoid head). Image
  generation needs explicit POSITIVE "faceless / no eyes-nose-mouth, blank head"
  prompting (negatives alone still produced a face). A pure SIDE/profile pose RELIABLY
  renders a face no matter the prompt — so only faceless FRONT (and optionally BACK)
  frames exist; a profile face is never synthesizable. Keep the same asset path + aspect
  when regenerating so overlay fractions still align.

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
