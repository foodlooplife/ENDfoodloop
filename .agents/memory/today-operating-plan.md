---
name: Digital Twin tab & Home screen design
description: The Digital Twin is its OWN centered bottom-tab (app/(tabs)/twin.tsx). The ACTIVE body is a realistic translucent-blue PNG hologram (DigitalTwinBody) on a CLEAN LIGHT surface (no dark stage); the 3D GL body (DigitalTwinBody3D) is orphaned but kept. NOT on Home. Home leads with a compact Biological Score card. Score is only visualized, never recomputed.
---

## Current state (durable)

- **Twin is its own bottom tab, CENTERED in the nav bar** (`app/(tabs)/twin.tsx`, route
  `/twin`). Tab order: Home, Loop, **Twin (center)**, Connect, Shop. **Coach is NOT a
  bar tab** — it stays a registered route (`href:null` classic) reached via an "AI Coach"
  pill in the Twin header + from Home. The classic layout uses a custom elevated center
  button (`TwinCenterButton`: dark circle + figure icon + small chat badge); forward the
  original tab props (`onPress`/`onLongPress`/`testID`/`accessibilityState`) through it.
- **Twin body = realistic translucent-blue PNG hologram on a CLEAN LIGHT surface
  (`components/DigitalTwinBody.tsx`), Reanimated + react-native-svg + gradient only (NO GL).**
  This is the ACTIVE twin wired into `twin.tsx`. A photoreal translucent-blue anatomical body
  PNG (`assets/images/twin/body-holo-male.png` / `-female.png`, 896×1280, transparent bg,
  gender-picked) sits on the app's normal light surface (NO dark stage / NO starfield — the
  user explicitly asked to "mach den Hintergrund weg"). Subtle blue effects: score-driven
  core glow + feet contact glow + scan-line sweep, calm breathing, and DATA-DRIVEN proportions
  via `computeBodyScale` (height→scaleY, BMI+bodyfat→scaleX, nulls=neutral 1.0). Takes
  `body={{heightCm,weightKg,bodyFatPct,gender}}` from `healthProfile` plus the score/pillar
  visual props.
- **Body is DRAG-ROTATABLE (durable decision).** User can spin the body (`Gesture.Pan` with
  `activeOffsetX`/`failOffsetY` → `yaw` sharedValue → `withDecay` momentum, same pattern as
  `DigitalTwinHero`). There is NO separate back asset: the single front PNG is rendered twice
  (front normal + back `scaleX:-1` mirror) and crossfaded by normalized yaw bands. Ambient
  ±3° sway was DROPPED in favor of user rotation; the scan HUD fades out when the body turns
  away; a one-time "drehen" hint fades on the first gesture. Respect `useReducedMotion`.
- **Per-pillar points live in influence CARDS BESIDE the body, NOT on it (durable decision).**
  On-body `ZoneNodes` + the callout/selected-state were REMOVED. Layout is body LEFT (~42%
  width) + a RIGHT column of 4 `InfluenceCard`s (icon, label, score/100, state, 1–2 line
  influence text from the `zones` prop), each tappable → `router.push(zone.route)`. Limiting
  pillar = `TWIN.orange` accent; overload (warning && limiting) = `TWIN.warn`; cards otherwise
  monochrome via `useColors()`. Do NOT re-glue pillar markers onto the body.
- **Body box uses explicit width/height, not absolute centering (durable bug fix).** The old
  off-screen-on-device bug came from an absolute body box (`left=(stageW-FIG_W)/2` +
  onLayout-measured `stageW` + `absoluteFill` <Image>). FIX: the <Image> has explicit
  width/height + `resizeMode contain`, and FIG_W is CLAMPED so it can never overflow. Do NOT
  reintroduce onLayout/stageW absolute positioning. `twin.tsx` wrapper stays a plain
  full-width View (no card/shadow — stage is transparent).
- **`DigitalTwinBody3D` (expo-gl + three.js GLB body) is now ORPHANED but kept on purpose**
  (not deleted). It still imports `DigitalTwinBody` as its on-error fallback and now
  forwards `body` to it. If it is ever re-wired as the active twin, the GL-lifecycle gotcha
  below applies; while orphaned it is not rendered.
- **Score is only visualized, never recomputed.** `DigitalTwinBody` takes
  `{score, pillarScores, limitingPillar, warning, zones}` and maps them to visuals only:
  score → blue aura intensity; `limitingPillar` → orange accent + attention pulse;
  `warning` (overload) → red pulse. The `zones` prop now drives the side `InfluenceCard`s
  (see above), not on-body markers.

## Scoped color override (body only) — durable decision

- The app is strictly monochrome, but a blue medical-hologram look is APPROVED for the Twin
  body ONLY. **The dark navy stage was REMOVED** (user: "mach den Hintergrund weg") — the
  body now sits on the app's normal LIGHT surface. Blue is confined to the body PNG + its
  subtle glows (core/feet/scan); a VERY sparse FoodLoop-orange accent (limiting-pillar ring,
  warning) is allowed; the warm/red tone is overload-warning only; all OTHER app chrome stays
  grayscale. Tokens live in a local `TWIN` const inside `DigitalTwinBody.tsx`. **Do not** add
  them to `constants/colors.ts`, and keep the twin wrapper in `twin.tsx` monochrome (no
  card/shadow). **Do not reintroduce the dark stage / starfield.**

## Twin body-image lesson (durable)

- The CURRENT active body (`assets/images/twin/body-holo-*.png`) is a photoreal
  translucent-blue FRONT-view body with a SERENE face — intentional, since the user's
  reference shows a face. There is only ONE asset per gender: drag-rotation mirrors this
  front PNG (`scaleX:-1`) for the "back", so NO separate back/turnaround asset is needed.
  Generate with transparent bg + removeBackground, body filling the frame head-to-toe.
  Current assets are 896×1280 (aspect 0.70); `IMG_ASPECT` in `DigitalTwinBody.tsx` MUST match
  the real PNG dimensions, else `resizeMode contain` letterboxes the body.
- Image-gen gotcha that still holds: a pure SIDE/profile pose RELIABLY renders a face no
  matter the prompt, so a profile frame is unreliable — keep the twin a FRONT-view PNG and
  mirror it for the back. When regenerating, keep the same asset path + 3:4 aspect.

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
