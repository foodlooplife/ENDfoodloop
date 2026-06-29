---
name: Today / Home screen design
description: Today is centered on the Digital Twin hero; the operating-plan cards and earlier recommendation cards were intentionally dropped. Score is only visualized, never recomputed here.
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

**Decision — scoped color override (home hero only).** The app is strictly
monochrome, but the user explicitly approved a bluish-white glow + VERY sparse
FoodLoop-orange accents for the Digital Twin hero ONLY. Those tokens live in a local
`TWIN` const inside `DigitalTwinHero.tsx`. **Do not** add them to
`constants/colors.ts` and do not let the override leak into any other screen.
**Why:** keeps the rest of the app monochrome while giving the centerpiece depth.

**Decision — the Twin body is a generated FACELESS holographic body-scan IMAGE,
not a hand-drawn SVG silhouette.** `DigitalTwinHero` renders
`assets/images/twin-body.png` (a translucent deep-blue medical-hologram body, 9:16,
768×1408) on a navy scan-chamber gradient; overlays (score in the chest core, four
pillar readout chips with data-streams converging on the core, scan-line sweep,
breathing) are positioned as fractions of a fixed figure box matching the asset's
aspect. **Why:** hand-drawn SVG silhouettes read as a generic "avatar" (the user
explicitly rejected that); a realistic scan image reads as "a model of MY body".
**How to apply:** when regenerating the body asset keep the same path + aspect so the
overlay fractions still align, and the head MUST be a smooth blank ovoid —
image-generation needs explicit "faceless / no eyes-nose-mouth, blank head" POSITIVE
prompting; negative prompts alone still produced a visible face.

**Decision — dropped from Today (do not re-add as redundant):** ScoreHeroCard,
"Fokus heute", "Nächste Schritte", "Deine Supplemente heute", the Shop spotlight
banner, and the older inline `DigitalTwinCard`. Earlier the "Empfohlene Aktionen"
rail + checkable `PlanTimeline` were also removed. `plan` / `togglePlanAction` still
exist in `FoodLoopContext` (untouched) but are not surfaced on Today.

**Motion contract:** Reanimated/SVG/gradient/blur only (no Skia/Three.js). The hero
honors `useReducedMotion` (animations snap static) and gives every SVG Defs id a
`useId`-unique suffix. Tap zones are absolute `Pressable` overlays inside the same
breathing-scaled `Animated.View` as the SVG, so taps stay aligned under the
breathing transform.

`/digital-twin` detail screen (`app/digital-twin/index.tsx`) and its
`components/DigitalTwinFigure.tsx` are a SEPARATE surface — the home rebuild left
them untouched. Don't conflate `DigitalTwinHero` (home) with `DigitalTwinFigure`
(detail/inline).
