---
name: Today / Home screen design
description: Today is centered on the Digital Twin hero; the operating-plan cards and earlier recommendation cards were intentionally dropped. Score is only visualized, never recomputed here. Score now lives in a header ABOVE the (smaller) body, not inside the chest core.
---

The FoodLoop Today/Home screen (`app/(tabs)/index.tsx`) is built around a
**Digital Twin** hero (`components/DigitalTwinHero.tsx`) as the visual
centerpiece, with the deterministic Biological Score integrated into the body core.

**Current Today sections (and ONLY these):** header (logo + date + coach button +
avatar), greeting + body-status subtitle, `DigitalTwinHero`, "Was hat sich geändert"
(`computeWhatChanged(history)[0]`), "Beste Aktion heute" (the `buildDailyOperatingPlan`
pillar row for the limiting pillar), a Quick Actions row, and a Coach shortcut card.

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
head-to-feet) over the light stage. Overlays (score in the chest core, four pillar
readout chips with data-streams converging on the core, scan-line, breathing) are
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
**Decision — score PULLED OUT of the body into its own header (user-approved).**
The Biological Score is no longer rendered inside the chest core. It is a centered
header block ABOVE the stage (eyebrow "BIOLOGICAL SCORE" + big count-up number +
status row), and that header is the `onCorePress` (→ /score-detail) target. The chest
core is now just a small glowing NODE (halo + thin ring + solid dot) where the four
data-streams converge — no number, no Pressable. The floating rotate-time score pill
was removed too (score is always visible up top now). **Why:** the user wanted the
body ~50 % smaller and fully visible head-to-toe; a readable score can't live inside a
tiny chest, so it moved up. **How to apply:** keep score in the header, keep the core
as a decorative convergence node only.
**Figure sizing (current):** FIG_H=132, FIG_W≈72, STAGE_H=260 (FIG_H+128).
Core node: halo r=26, ring r=14, solid dot r=4.5. chip dot 30×30 unchanged, chipWrap
offset left: n.x-25, top: n.y-16. All HUD/core/chip/scan/aura anchors are FIG_W/FIG_H
fractions — change only FIG_H to resize everything in lockstep.
**CRITICAL "cut off" lesson:** body asset is 768×1408 (aspect 0.546) and figureBox is
FIG_W×FIG_H (aspect ~0.545) → resizeMode is irrelevant, the body ALWAYS fills the box.
So "halber Körper abgeschnitten" / "nur den Kopf" is NOT internal image clipping — it is
the **total hero height** (score header ~109px + STAGE_H + footer) pushing the body's
lower half below the iPhone viewport fold. **Fix by reducing total hero height (smaller
FIG_H/STAGE_H), NOT by enlarging the body.** The score lineHeight:64 fontSize:60 header
is a big fixed contributor. Keep STAGE_H roomy relative to FIG_H for breathing room, but
keep the whole hero short enough that the feet clear the fold.
**Sizing lesson — keep the figure noticeably SMALLER than the stage.** The body asset
fills its 768×1408 frame edge-to-edge (head at top, feet at bottom). With `contain`,
if `STAGE_H ≈ FIG_H` the body touches the panel edges and reads as "cut off". The user
wants the whole body to breathe, so `STAGE_H` must exceed `FIG_H` by a generous margin
(currently `STAGE_H = FIG_H + 184`, ~90px clear above the head and below the feet) and
the figure kept compact. All HUD/core/pillar/scan/aura anchors are FIG_W/FIG_H
fractions, so changing FIG_H alone rescales everything in lockstep — safe to retune.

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
