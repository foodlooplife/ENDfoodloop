---
name: Digital Twin tab & Home screen design
description: The Digital Twin is its OWN centered bottom-tab (app/(tabs)/twin.tsx) rendering a realistic IMAGE-based body (DigitalTwinBody), NOT on Home and NOT a GL/3D model. Home leads with a compact Biological Score card. Score is only visualized, never recomputed.
---

## Current state (durable)

- **Twin is its own bottom tab, CENTERED in the nav bar** (`app/(tabs)/twin.tsx`, route
  `/twin`). Tab order: Home, Loop, **Twin (center)**, Connect, Shop. **Coach is NOT a
  bar tab** — it stays a registered route (`href:null` classic) reached via an "AI Coach"
  pill in the Twin header + from Home. The classic layout uses a custom elevated center
  button (`TwinCenterButton`: dark circle + figure icon + small chat badge); forward the
  original tab props (`onPress`/`onLongPress`/`testID`/`accessibilityState`) through it.
- **Twin body = realistic IMAGE-based body, NOT GL/3D and NOT finger-rotatable.**
  `components/DigitalTwinBody.tsx` renders the realistic translucent body PNG
  (`assets/images/twin/body-front.png`, 768×1408) on a WHITE Apple stage with calm
  living motion only (breathing, medical scan-line sweep, ground shadow). **Why:** the
  user rejected a primitive/cartoon GL 3D body AND rejected free finger-rotation; chose
  "photo-true realistic on white, best Apple style, sanfte lebendige Animation."
  `components/DigitalTwin3D.tsx` (GL) and `components/DigitalTwinFigure.tsx` (its SVG
  fallback) were DELETED. `DigitalTwinHero.tsx` (old Home hero) is ORPHANED, kept only as
  a reference for the scoped-color techniques. `/digital-twin` route does NOT exist.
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

- Reanimated/SVG/gradient/blur only (no Skia/Three.js). Every animated surface honors
  `useReducedMotion` (ambient motion snaps static) and gives every SVG Defs id a
  `useId`-unique suffix so concurrent instances never collide.
