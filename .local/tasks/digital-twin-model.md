# Digital Twin – Körpermodell & Gesundheitsintelligenz

## What & Why
Build a "Digital Twin" screen into the FoodLoop mobile app (health-coach artifact). The feature shows the user a living, animated model of their own body – a premium monochrome abstract human silhouette surrounded by the four orbiting pillar nodes (Fuel / Move / Recover / Mind), with animated data-streams flowing from each pillar into the central Biological Score. All logic is deterministic, composed exclusively from existing pillar engines and demo data. A new LLM-powered "insight narrative" layer (same pipeline as the Coach) generates cross-pillar pattern descriptions in German. The goal: the user feels that FoodLoop understands their body as a connected system, not just a collection of numbers.

## Done looks like
- **Today screen** shows a new "Your Digital Twin" hero card (monochrome, premium) with Biological Score, current status badge (Balanced / Building / Recovering / Overloaded), top change since yesterday, and an "Open Digital Twin" CTA.
- Tapping opens `app/digital-twin/index.tsx` (Screen 1: **Twin Home**): the animated abstract human figure SVG – a front-facing body outline with four grayscale pillar nodes at anatomical zones (head=Mind, chest/heart=Recover, core/stomach=Fuel, legs=Move), pulsing Reanimated lines connecting each node to a central orb showing the Biological Score, and animated strokeDashoffset data-stream dots flowing inward (same pattern as `HealthGraphConstellation`). Node fill intensity reflects pillar score (higher score = darker fill). Below: status, biggest change, and top recommendation row.
- **Screen 2: Body System Map** – a static/animated view of cross-pillar links (e.g. "Dein Schlaf ist aktuell der stärkste Treiber deines Recovery-Scores"). Each link card shows two connected pillars, the detected pattern, a confidence badge (Hoch / Mittel / Niedrig), and a deep-link to the relevant pillar screen.
- **Screen 3: Timeline** – segmented control 7/30/90 days; a monochrome multi-metric SVG line chart (Biological Score + Sleep + HRV + Training Load + Stress, each as a separate toggleable line in different grayscale shades); overlaid annotations for notable events.
- **Screen 4: Was hat sich verändert?** – a chronological list of detected changes ("Deine HRV verbesserte sich um 8 % über 14 Tage", "Deine Trainingsbelastung stieg schneller als deine Erholung"), each with pillar tag, confidence score, and Feedback-Chips (Hilfreich / Stimmt nicht / Ausblenden).
- **Screen 5: Simulationen** – a scenario picker (Better Sleep +30 min / More Zone 2 / Less Stress / More Protein / More Recovery / Longevity Routine). Selecting a scenario runs a deterministic delta-projection using existing engine formulas and shows projected Biological Score impact + pillar deltas, framed as uncertainty-aware prognoses ("könnte … positiv beeinflussen").
- **Screen 6: Deep Health Report** – for Longevity tier; shown as a premium locked placeholder (monochrome "coming soon" card with PDF export icon) in the demo.
- New **consent block "L" (`digital_twin`)** added to the Privacy Center with explicit opt-in wording; the feature is gated behind it.
- All animations use Reanimated + react-native-svg only (no Skia, no Three.js). Reduced-motion path renders everything static. SVG Defs IDs are instance-unique via `useId`.
- Strictly monochrome throughout (g1–g7 palette from `constants/colors.ts`). No hues anywhere.
- Sub-tab bar inside the Digital Twin screen (Home / System / Timeline / Änderungen / Simulationen) navigated via `?tab=` query param, same pattern as the Connect screen.

## Out of scope
- Real wearable integrations, HL7 FHIR, Multi-Modal Ingestion (demo data only, as today).
- Biological Age calculation (shown as locked Longevity placeholder).
- PDF export (placeholder only).
- Admin dashboard additions for Digital Twin analytics.
- Shop recommendations from the Twin.
- Tier/subscription enforcement beyond the existing demo-tier pattern already used in the app.

## Steps

1. **Consent block L (`digital_twin`)** — Add block "L" to the server `CONSENT_CATALOG` (`artifacts/api-server/src/lib/consent.ts`), app `CONSENT_BLOCK_IDS` and a named selector in `lib/consentGates.ts`, `defaultConsents` in `lib/demoData.ts`, and the Privacy Center UI so it shows as an explicit opt-in toggle with the DSGVO-by-design wording from the spec.

2. **`lib/digitalTwin.ts` – deterministic engine** — Create the core engine that composes existing pillarEngines and scoreEngine outputs into the Digital Twin data model: `DigitalTwinStatus` (Balanced / Building / Recovering / Overloaded, derived from score band + burnoutRisk + ACWR), `CrossPillarLinks` (5–7 deterministic pattern strings with confidence levels, derived purely from existing demo metrics), `TwinRecommendations` (top-3 lever list, ranked by weakest pillar + burnout + ACWR), `SimulationResult` (delta projection per scenario, deterministic arithmetic on existing engine inputs), and `WhatChangedEntries` (7/14-day change detection on score, HRV, sleep, training load from demo history). No new data sources. All seeded deterministic per today's date via the existing mulberry32 RNG pattern.

3. **`components/DigitalTwinFigure.tsx` – animated human SVG** — Build the centrepiece: an abstract front-facing human body outline as a monochrome SVG path (g3 stroke, g1 background fill), four circular pillar nodes placed at anatomical zones (Mind=head, Recover=chest, Fuel=abdomen, Move=legs), each node filled in a grayscale shade proportional to its pillar score. Reanimated `strokeDashoffset` animated data-stream dots flow from each node toward the central Biological Score orb (exactly the `HealthGraphConstellation` pattern). The central orb pulses with `withRepeat`/`withSpring`. Node IDs are unique via `useId`. Reduced-motion: all animations snap to static, no repeat/spring.

4. **`app/digital-twin/index.tsx` – Screen 1 (Twin Home) + sub-tab shell** — New route with the `DigitalTwinFigure` hero at top (constrained height ~280px), status badge, "Größte Veränderung heute" row, top recommendation card, and a horizontal sub-tab bar (Home / System / Timeline / Änderungen / Simulationen) navigated via `?tab=` – same dismissTo/effect-sync pattern used in `app/(tabs)/discover.tsx`. Gate the whole screen behind the `digital_twin` consent; show an opt-in gate card if not yet granted.

5. **Screen 2: Body System Map** — Render inside the sub-tab: a vertical list of `CrossPillarLink` cards from the engine. Each card shows two pillar icons connected by a dashed line, the pattern text ("Dein Schlaf ist aktuell der stärkste Treiber deines Recovery-Scores"), a confidence badge (Hoch / Mittel / Niedrig styled as a `StatusPill` from `components/pillars/parts.tsx`), and a "Öffnen →" deep-link to the relevant pillar. No interactive graph; clean editorial layout.

6. **Screen 3: Timeline** — Segmented control (7 / 30 / 90 Tage) and a multi-metric monochrome SVG line chart built with react-native-svg, using the existing `ScoreTrend`-style approach extended to overlay 5 toggleable lines (Biological Score, Schlaf, HRV, Trainingsbelastung, Stress) each in distinct grayscale weights. A legend row of toggleable chips controls visibility. Slice from the existing 90-day `demoData` history.

7. **Screen 4: Was hat sich verändert?** — Render `WhatChangedEntries` from the engine as a chronological list. Each entry: pillar tag chip, change headline, confidence badge, and three feedback chips (Hilfreich / Stimmt nicht / Ausblenden). Tapping a feedback chip persists the user's reaction to AsyncStorage (keyed by entry ID) so dismissed entries don't reappear.

8. **Screen 5: Simulationen** — Grid of scenario cards (Better Sleep / More Zone 2 / Less Stress / More Protein / More Recovery / Longevity Routine). Tapping a card runs `computeSimulation(scenario, today, history)` from the engine and opens a result sheet: projected score delta shown as a delta badge, per-pillar impact bars, uncertainty disclaimer ("Basierend auf deinen bisherigen Daten könnte…"), and a "In Daily Plan übernehmen →" CTA routing to the Coach tab.

9. **Screen 6: Deep Health Report (placeholder)** — A single locked card in the sub-tabs list: premium monochrome card with a "Longevity" badge, a brief description of what the full report includes (Biological Age, Blutwerte, EKG, Körperzusammensetzung), and a blurred/locked overlay with an upgrade CTA consistent with existing tier-gating patterns.

10. **Today screen integration** — Add a "Your Digital Twin" card to `app/(tabs)/index.tsx` directly above the "Dein Gesundheitsgraph" learning card. The card shows the `DigitalTwinFigure` in a compact 140px variant, Biological Score, status badge, and top-1 recommendation, with an "Open Digital Twin" button routing to `app/digital-twin/index`.

11. **Typecheck & reduced-motion verification** — Run `pnpm --filter @workspace/health-coach run typecheck` and confirm all new routes pass. Verify that `useReducedMotion` correctly disables all spring/repeat animations in `DigitalTwinFigure`. Confirm SVG Defs IDs are unique when two `DigitalTwinFigure` instances render simultaneously (Today card + Twin Home).

## Relevant files
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/components/HealthGraphConstellation.tsx`
- `artifacts/health-coach/components/ScoreRing.tsx`
- `artifacts/health-coach/components/pillars/parts.tsx`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/lib/consentGates.ts`
- `artifacts/health-coach/lib/dailyPlan.ts`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/hooks/useColors.ts`
- `artifacts/api-server/src/lib/consent.ts`
