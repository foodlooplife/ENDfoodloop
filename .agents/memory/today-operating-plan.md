---
name: Today / Home screen design
description: The Digital Twin is now its OWN bottom-tab (app/(tabs)/twin.tsx), NOT on Home. Home leads with a compact Biological Score card. The DigitalTwinHero history below (hero-on-home, horizontal layout, scoped colors) is SUPERSEDED — kept only as background for why decisions were made. Score is only visualized, never recomputed.
---

**CURRENT (user pivot) — Digital Twin moved OFF Home into its own nav-bar tab.**
The user explicitly asked to remove the Twin from Home and make it a dedicated slot on
the tab bar. So `app/digital-twin/index.tsx` was MOVED to `app/(tabs)/twin.tsx` (route
`/twin`, tabs group transparent) and registered as a tab (label "Zwilling", SF
`figure.stand` / Feather `user`) in BOTH `NativeTabLayout` and `ClassicTabLayout` of
`app/(tabs)/_layout.tsx`, placed right after Home → 6 visible tabs (Home, Zwilling, Loop,
Connect, Coach, Shop). The moved screen lost its back button (root tab) and its consent
"Nicht jetzt" now routes to `/` instead of `router.back()`. The twin tab uses
`DigitalTwinFigure` (its own sub-tabs: Übersicht/System/Timeline/Änderungen/Szenarien) —
NOT `DigitalTwinHero`. **Home (`app/(tabs)/index.tsx`) no longer renders any twin**: it
now leads with a compact, tappable **Biological Score card** (big number + status label
from `computeDigitalTwinStatus` + four tappable pillar mini-bars, limiting pillar inked)
→ `/score-detail`, then "Beste Aktion heute", "Was hat sich geändert", Quick Actions
(twin quick-action removed), Coach card. `DigitalTwinHero.tsx` is now ORPHANED (left in
place, not imported anywhere). **The hero-on-home detail below is historical context.**

The FoodLoop Today/Home screen (`app/(tabs)/index.tsx`) WAS built around a
**Digital Twin** hero (`components/DigitalTwinHero.tsx`) as the visual
centerpiece, with the deterministic Biological Score integrated into the body core.

**Rule — score is only visualized here, never recomputed.** The Twin core shows
`score.total`; pillar nodes show `score.pillars[*].score`. `lib/dailyPlan.ts`
(`buildDailyOperatingPlan`) is still used, but ONLY to derive `limitingPillar` + the
best-action row — its `OperatingPlan.tsx` rendering is no longer on Today.
`computeTwinAccuracy(sources, signals)` in `lib/digitalTwin.ts` is a pure
data-completeness indicator (connected-source reliability + today's first-party
signals); it must NEVER feed back into the score.

**Decision — scoped color override (home hero only) is BODY-ONLY blue on a LIGHT
stage.** The app is strictly monochrome, but the user approved color for the Digital
Twin hero ONLY. The user explicitly rejected a dark/navy background: the stage must be
a light Apple-style gradient (white → very-light-gray), and the blue is confined to
the BODY + its scan overlay (core ring, data-streams, aura, scan-line, chip rings). A
VERY sparse FoodLoop-orange accent (live dot + the limiting-pillar ring) is still
allowed. Non-body chrome (e.g. the Twin-Genauigkeit footer fill) stays grayscale.
Tokens live in a local `TWIN` const inside `DigitalTwinHero.tsx`. **Do not** add them
to `constants/colors.ts` and do not let the override leak into any other screen.
**Why:** keeps the rest of the app monochrome while making the centerpiece feel like
a living body model, not a dark "chamber".

**Decision — the Twin body is two FACELESS transparent body IMAGES (front + back),
rotatable, not a hand-drawn SVG silhouette and not a single static image.**
`DigitalTwinHero` renders `assets/images/twin/body-front.png` and `body-back.png`
(transparent-bg faceless bodies, 9:16, 768×1408, `resizeMode="contain"`, full body
head-to-feet) over the light stage. Overlays (chest-core glow with data-streams
converging on it, scan-line, breathing) are
positioned as fractions of a fixed figure box matching the asset aspect. **Why:**
hand-drawn SVG silhouettes read as a generic "avatar" (rejected); a faceless scan
body reads as "a model of MY body". **How to apply:** keep the same paths + aspect
when regenerating so overlay fractions still align; the head MUST be a smooth blank
ovoid — image generation needs explicit "faceless / no eyes-nose-mouth, blank head"
POSITIVE prompting (negatives alone still produced a face).
**Critical faceless lesson:** a pure SIDE/profile pose RELIABLY renders a face no
matter the prompt — so there is NO side frame. Only a faceless FRONT and BACK frame
exist; a face is never synthesizable.
**Decision — rotation KEPT, hint text REMOVED:** the "Ziehen zum Drehen" label and
the `hintRow` style are permanently gone (user removed them). The Gesture.Pan turntable
stays — user confirmed they still want to be able to rotate. No hint is shown; the
gesture is discovered by touch. `body-back.png` is active and used.
**Decision — Twin-accuracy "nextStep" line REMOVED:** the footer no longer renders
`{accuracy.nextStep}, um deinen Zwilling genauer zu machen` (the "WHOOP verbinden …"
hint). Twin-Genauigkeit bar + label stay; the hint sentence is gone.
**Decision — HORIZONTAL hero layout (current, replaces the vertical stack).** After
repeated "abgeschnitten" complaints the hero was rebuilt: body stands on the LEFT in a
`heroRow` (flexDirection row), the BIOLOGICAL SCORE + four tappable pillar readout bars
sit in a flex:1 `infoCol` on the RIGHT, accuracy + Hauptfaktor footer below. **Why:** a
vertical stack (score header ~109px ABOVE body + footer) made the hero too tall and the
body's lower half fell below the iPhone fold. Side-by-side makes the body height the
limiting dimension, so the whole hero stays short and the full silhouette is always
visible. The body can be BIGGER now (FIG_H=224) since it no longer stacks under the score.
**How to apply:** keep body left / score+pillars right; don't reintroduce a tall vertical
stack. The on-body anatomical pillar CHIPS were removed (pillars are the right-column
bars now); the chest CORE stays as a decorative glow where 4 STREAM_ANCHORS converge.
**CRITICAL "cut off" root cause (keep):** body asset is 768×1408 (aspect 0.546) and
figureBox is FIG_W×FIG_H (aspect ~0.545) → resizeMode is irrelevant, the body ALWAYS
fills the box. "abgeschnitten" is NEVER internal image clipping — it is total hero height
pushing the body below the fold. Fix by shortening the hero, never by enlarging the body.
**Geometry:** FIG_H=224, FIG_W≈122; CORE at (0.5,0.3)·FIG; STREAM_ANCHORS are 4 fixed
FIG fractions. All HUD/core/scan/aura anchors are FIG_W/FIG_H fractions — change only
FIG_H to rescale the body+HUD in lockstep (the right column is independent flex).

**Decision — dropped from Today (do not re-add as redundant):** ScoreHeroCard,
"Fokus heute", "Nächste Schritte", "Deine Supplemente heute", the Shop spotlight
banner, and the older inline `DigitalTwinCard`. Earlier the "Empfohlene Aktionen"
rail + checkable `PlanTimeline` were also removed. `plan` / `togglePlanAction` still
exist in `FoodLoopContext` (untouched) but are not surfaced on Today.

**Motion contract:** Reanimated/SVG/gradient/blur only (no Skia/Three.js). The hero
honors `useReducedMotion` (ambient animations snap static; drag-to-rotate still
works) and gives every SVG Defs id a `useId`-unique suffix.

**Decision — drag-to-rotate gesture composition (avoid double-nav).** Rotation is a
`Gesture.Pan` (with `activeOffsetX(±10)` + `failOffsetY(±14)` so vertical ScrollView
scrolling still wins) writing a `yaw` sharedValue → `perspective(900)` + `rotateY` on
the figure; snaps to nearest 180° (front/back) on release. The front-anchored HUD
(core + chips + streams) fades out as yaw leaves front and a floating score pill fades
in, so the score is never lost. **Do NOT** add a parent `Gesture.Tap` for body-open:
it competes with the inner core/chip `Pressable`s and fires BOTH (double navigation).
Instead the `GestureDetector` carries pan ONLY, body-open is a child `Pressable`
wrapping the body images, and the HUD layer is `pointerEvents="box-none"` (front) /
`"none"` (rotated) so only its chip/core Pressables intercept — a stationary tap
reaches the topmost Pressable, a horizontal drag activates the pan and cancels it.

`/digital-twin` detail screen (`app/digital-twin/index.tsx`) and its
`components/DigitalTwinFigure.tsx` are a SEPARATE surface — the home rebuild left
them untouched. Don't conflate `DigitalTwinHero` (home) with `DigitalTwinFigure`
(detail/inline).
