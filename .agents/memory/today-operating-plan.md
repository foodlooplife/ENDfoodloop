---
name: Digital Twin tab & Home screen design
description: Twin is its OWN centered bottom-tab (app/(tabs)/twin.tsx). The ACTIVE body is the GL 3D body (DigitalTwinBody3D, translucent light-blue hologram, rotatable, white stage); the 2D image body (DigitalTwinBody) is the fallback. Twin is NOT on Home. Home leads with a compact Biological Score card. Score is only visualized, never recomputed.
---

## Tab structure (durable)

- **Twin is its own bottom tab, CENTERED in the nav bar** (`app/(tabs)/twin.tsx`,
  route `/twin`). Tab order: Home, Loop, **Twin (center)**, Connect, Shop. **Coach
  is NOT a bar tab** — it stays a registered route (`href:null`) reached via an "AI
  Coach" pill in the Twin header + from Home. The classic layout uses a custom
  elevated center button (`TwinCenterButton`); forward the original tab props
  (`onPress`/`onLongPress`/`testID`/`accessibilityState`) through it.

## Twin body (durable) — detail in `twin-tab-body.md`

- The ACTIVE hero is the GL **3D** body `components/DigitalTwinBody3D.tsx` (a
  translucent light-blue anatomical HOLOGRAM via a self-lit ShaderMaterial — no
  scene lights, white stage, rotatable around its own Y axis). The 2D
  `DigitalTwinBody.tsx` is the on-error FALLBACK only. Detail: `twin-tab-body.md`.
- Pillar readouts live in `components/twin/PillarInfluenceCards.tsx` BELOW the
  body, never beside/inside it. Do NOT glue pillar markers onto the body.
- Score is only visualized, never recomputed (breathing + hologram glow/density
  via the uScore uniform react to score/warning; engine stays in lib/scoreEngine).

## Scoped color override (twin body only) — durable

- The app is strictly monochrome, but a light-blue HOLOGRAM is approved for the
  Twin body ONLY (translucent body-scan look; replaced the rejected skin-toned
  PBR body). The blue `COL` tokens live in a local const inside the twin body
  file(s). **Do not** add them to `constants/colors.ts`; keep the `twin.tsx`
  wrapper + all other chrome monochrome.

## Home screen (durable)

- Home (`app/(tabs)/index.tsx`) renders NO twin. It leads with a compact, tappable
  **Biological Score card** (big number + status label + four tappable pillar
  mini-bars, limiting pillar inked) → `/score-detail`, then "Beste Aktion heute",
  "Was hat sich geändert", Quick Actions, Coach card. **Dropped from Today, do NOT
  re-add:** ScoreHeroCard, "Fokus heute", "Nächste Schritte", "Deine Supplemente
  heute", Shop spotlight banner, inline `DigitalTwinCard`, the "Empfohlene
  Aktionen" rail + checkable `PlanTimeline`.

## Motion contract (durable)

- Reanimated/SVG/gradient/blur for ALL app chrome (no Skia). **Three.js / GL is
  allowed ONLY for the Twin body** (`DigitalTwinBody3D` via expo-gl + expo-three) —
  the one approved GL surface. Every animated surface honors `useReducedMotion`
  and gives every SVG Defs id a `useId`-unique suffix.

## GL / expo-gl lifecycle (durable gotcha)

- expo-gl `GLView` contexts and three.js renderers/geometries/materials are NOT
  garbage-collected — they MUST be explicitly disposed, and the React unmount
  effect alone is NOT enough:
  1. **Fallback without unmount:** DigitalTwinBody3D renders its 2D fallback by
     RETURNING `<DigitalTwinBody>` while staying mounted, so the unmount cleanup
     never fires on the error path — the `catch` must tear down explicitly.
  2. **Context re-create / remount:** a body-param `key` on `<GLView>` remounts it
     to rebuild the silhouette, firing a fresh `onContextCreate` that must dispose
     the prior context first.
  3. **Async load races:** `onContextCreate` starts the RAF loop, then
     `await loadGltf()`; an unmount/remount during that await can leave a stale
     continuation that clobbers shared refs or a stale `catch` that tears down the
     NEWER valid context.
- **Pattern that works:** a `glGen` generation counter + a single `cleanupGl()`
  that bumps `glGen`, cancels the RAF, disposes all tracked geos/mats + renderer,
  and nulls refs. `onContextCreate` calls `cleanupGl()` at the top, captures
  `myGen = glGen.current`, and every continuation point early-returns when
  `glGen.current !== myGen`. Do not remove the generation guards. Lights need no
  disposal (no GPU buffers).
