# FoodLoop

FoodLoop is a premium native Expo (iOS) AI Health Super App. It turns daily health metrics into a deterministic **Biological Score**, explains it via an AI Coach, breaks it into four pillars (Recover / Move / Fuel / Mind), and surrounds it with an ecosystem (Shop, Connect, Privacy Center). German UI, calm Apple-quality **strictly monochrome (black & white)** light design with the FoodLoop logo (plate + fork/spoon) used throughout.

## Run & Operate

- App runs via the Replit workflow `artifacts/health-coach: expo` (never run `expo` directly — use `restart_workflow`).
- `pnpm --filter @workspace/health-coach run typecheck` — typecheck the app
- `pnpm --filter @workspace/api-server run dev` — run the shared API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages

## Stack

- Expo SDK 54, expo-router 6, React Native 0.81, React 19 (React Compiler on)
- TypeScript 5.9, reanimated 4, react-native-svg, expo-blur, expo-linear-gradient
- Persistence: AsyncStorage (no backend/DB in first build)

## Where things live (artifacts/health-coach)

- `constants/colors.ts` — single light design-token palette (source of truth). Access via `hooks/useColors.ts`.
- `lib/types.ts` — all domain types.
- `lib/scoreEngine.ts` — deterministic Biological Score engine (baselines, z-score, EWMA, pillar weights, drivers, confidence, category). **Source of truth for scoring.**
- `lib/demoData.ts` — seeded (mulberry32) 90-day demo "Health Graph" for user Anna + partners, products, consents, sources, audit.
- `lib/recommendations.ts` — ranking + daily plan builder.
- `lib/loopMatch.ts` — deterministic **Connect Loop-Match** engine: per-partner match (boolean) + reason line + 3 grayscale-status LoopFactors (recovery score / last intense session / weekly goal), top recommendation by weakest pillar, session date labels.
- `lib/coach.ts` — AI Coach context builder, safety layer, deterministic structured response generator.
- `lib/pillarEngines.ts` — **deterministic engines for all individual pillar features** (Recover: Schlafphasen, Schlaf-Ursachenanalyse, HRV-Fingerabdruck, Koffein-Timing, Biohacking, **Schlaf-&-Readiness** (`recoveryReadiness`: sleep-need 480, 7-night sleep-debt, RHR/HRV baselines that EXCLUDE today, band, why/what's-different/measure-tomorrow), **Wind-Down + Smart-Alarm** (`windDownPlan`: bedtime-anchored timeline + modeled wake window placeholder + Schlafroutine), **Cross-Pillar-Links** (`recoveryConnections`: Fuel meal-timing + Move load → routes `/pillar/fuel`,`/pillar/move`), **Protokoll-Wirkung** (`protocolEffectEstimate`: deterministic next-morning HRV/Recover estimate for a `Protocol`); Move: Belastung/ACWR, Trainings-Kalibrierung, Verletzungsrisiko, HF-Zonen, VO2max-Schätzung, Mobility; Fuel: Makros, Mikronährstoffe, Supplemente, Chrono-Ernährung, Peri-Workout + `MEAL_LIBRARY`; Mind: kognitive Tagesprognose, Burnout-Risiko, Meditation, Dopamin). Seeded mulberry32 + `hashStr(date)` → per-day determinism, `ASSUMED_AGE=30`. **No fake integrations** — everything is derived from existing demo metrics. **History contract: `hist` always INCLUDES `today` as its last element** (it is `FoodLoopContext.history`); engines never re-append today, derive the prior day via `hist[len-2]`, and exclude today from baselines that are compared against today.
- `context/FoodLoopContext.tsx` — central state, recompute, AsyncStorage persistence. Also holds `loggedMeals` + `logMeal`/`removeMeal`; date-gated meals feed `today.protein/fiber/calories` so the score recomputes live (Fuel **Foto-Logging** is genuinely functional).
- `lib/protocols.ts` — `pillarProtocol(pk, score, today)`: deterministic, score-band-aware daily "Protokoll heute" per pillar (headline, rationale, steps, avoid, CTA route).
- `components/` — `ScoreRing` (cinematic "VolumetricScoreOrb": breathing glow reactive to score + slow-orbiting pillar particles + count-up/ring sweep; optional `pillars` prop), `LaunchSequence` (cold-start wordmark over drifting gradient light field, fades in then unmounts), `PillarCard`, `DriverCard`, `PlanTimeline`, `ScoreTrend` (7/30/90 segmented control + monochrome SVG line chart + min/Ø/max, slices a 90-day series), `HealthGraphConstellation` (cinematic pipeline Quellen→Graph→Score→Coach→Aktion→Feedback with animated SVG strokeDashoffset stream + feedback-loop arc; reduced-motion aware), `ui.tsx` (Card, Badge, ProgressBar, buttons; `tapFeedback()` haptics + press-scale polish).
- `app/(tabs)/` — `index` (Today), `coach`, `pillars`, `discover` (**= Connect**, tab labeled/iconed "Connect"), `community`, `profile`. Stack: `app/score-detail.tsx`, `app/pillar/[key].tsx`, `app/onboarding.tsx`, `app/investor.tsx`, `app/checkin.tsx` (modal), `app/protocol/[id].tsx` (modal — **Recovery-Protokoll-Player**: intro/running/paused/done states, real countdown from `durationMin`, Reanimated breathing orb (BOX 4-4-4-4 for breath protocols = `effect.breathworkDone`/id `nsdr`|`wind-down`, else CALM pulse), Start/Pause/Beenden + "Wie fühlst du dich?" feedback chips → `completeProtocol({...feeling})`), `app/wallet.tsx`, `app/corporate.tsx`, `app/shop.tsx` (Shop moved out of the Connect tab), `app/partner/[id].tsx`, `app/book.tsx`, `app/rate.tsx`.
- `components/connect/` — `parts.tsx` (SectionLabel, StatusChip, LoopFactorList, PartnerCard, LoopMatchHero — each with a `dark` variant), `Gebucht.tsx` (bookings grouped active/past, cancel + Bewerten→`/rate`), `Empfehlen.tsx` (recommend-a-partner form).
- `components/pillars/parts.tsx` — reusable **strictly monochrome** building blocks for the pillar feature screens: `FeatureSection` (collapsible), `Callout`, `StatusPill`, `StackedBar`, `Sparkline`, `BarSeries`, `RangeMeter`, `RdaBar`, `CurveChart`, `BulletList`, `StatGrid` (all grayscale g1–g7).
- Onboarding is gated in `app/(tabs)/_layout.tsx` (`!hydrated → null`, `!onboarded → <Redirect href="/onboarding"/>`); `onboarding.tsx` redirects back to tabs once onboarded. Reset via Profile → "Demo & Mehr".

## Architecture decisions

- **Score is genuinely deterministic.** The engine computes the score from raw metrics → normalization vs 28-day baseline → weighted pillars. The AI Coach only *explains* it; it never invents metrics or changes the score.
- **Daily Check-in is the daily hook that moves the score.** `today` is derived in `FoodLoopContext` from `baseHistory[last]` overridden by a persisted `checkin` (subjective 1–5 inputs + breathwork). The check-in carries a `date` and is only applied when `checkin.date === today.date`, so it auto-expires on day rollover (demo dates are relative to the real calendar via `isoDay`). The score genuinely recomputes from the override; `app/checkin.tsx` shows a live preview via `computeScore`.
- **Light-only identity.** `useColors()` always returns the light palette; no dark mode.
- **Strictly monochrome.** `constants/colors.ts` is fully grayscale (`g1`..`g7` ramp + neutral surfaces/ink). All former hue accents and the four pillar tokens are remapped to grays; hierarchy is carried by shade + weight, never hue. Score category color is a grayscale ramp (`Low`=light → `Peak`=black) in `ScoreRing.colorForCategory`. **Watch for color leaks in data, not just styles** — e.g. `lib/demoData.ts` `investorPipeline` carries its own hex shades and must stay grayscale.
- **Logo is a real asset, tinted per surface.** `components/Logo.tsx` exposes `LogoMark` (plate) and `LogoFull` (lockup) from transparent PNGs in `assets/images/`; tint via the `tintColor` Image prop (black on light, white on dark). Used in `LaunchSequence`, Today header, onboarding, and the app icon/splash (`assets/images/icon.png`).
- **Deterministic demo data** via seeded RNG so the score is stable across reloads (today is engineered so Recover is the limiting pillar).
- **Coach has an offline-safe deterministic generator** with a safety layer (red-flag + medical routing). A real LLM can be layered on later via the shared api-server.
- **Motion is Reanimated/SVG/gradient/blur only** (no Skia/Three.js). All score-derived math in the orb is clamped to 0–100. Haptics (`tapFeedback`) no-op on web. `LaunchSequence` is mounted once as a root sibling in `app/_layout.tsx` and self-unmounts via a `gone` state so it never blocks input.

## Product

Onboarding (Ziel → Datenquellen → Privatsphäre → Baseline, gates the app), Today (an editorial "Tagesbriefing": header with an uppercase date/time eyebrow + large two-line greeting; a boxless cinematic hero — score orb + a big verdict headline naming the limiting pillar + explanation + an inline 4-pillar micro-readout row + a confidence/Score-Details footer; a "Fokus heute" card driven by the live recommendation engine (`recommendations[0]`); an inverted (dark) daily Check-in CTA; AI-Coach card with two distinct CTAs — "Heutigen Plan starten" → coach, "Coach fragen" → `coach?intent=ask` which autofocuses the chat input; Pillars rendered as an editorial readout list with per-pillar status + bar; an embedded "Score-Verlauf" trend (`ScoreTrend`); an "Empfohlene Aktionen" horizontal rail driven by real `recommendations` (score→action→transaction); top drivers; plan; and a "Dein Gesundheitsgraph lernt" learning card embedding the cinematic `HealthGraphConstellation`), AI Coach (chat + daily summary + suggestions; structured replies stream in progressively with a "thinking" indicator, carry inline action chips — `ask` re-sends a question, `route` navigates — and a persistent quick-reply row "Erklär warum / Plan anpassen / Erledigt / Schlechter"), Pillars (4 detail views: metrics + sparkline + pillar-specific visual — Recover sleep stages, Move 7-day load curve, Fuel macro bars, Mind 1–5 gauges — plus a deterministic "Protokoll heute" card with numbered steps + avoid + CTA), Connect (`app/(tabs)/discover.tsx`, a Health-Intelligence layer that also books partners; secondary sub-tab bar reads `?sub=` and stays in sync via effect — Entdecken: location chip + search + sort filter + category chips + "Für dich empfohlen" toggle + expandable Loop-Match hero + partner list with match dot; Gebucht: bookings grouped active/past with cancel + Bewerten; Empfehlen: recommend-a-partner form. Partner profile `app/partner/[id].tsx` (header, bio, Loop-Match block with 3 factors + "passt nicht" feedback + sessions), `app/book.tsx` (booking review → confirmation, returns via `dismissTo("/(tabs)/discover?sub=gebucht")`), `app/rate.tsx` (adaptive one-pager rating). All ranked by weakest pillar via `lib/loopMatch.ts`), Shop (`app/shop.tsx`, evidence-tier products ranked by weakest pillar; reached from Today reco routing `type === "shop"` → `/shop`), Community (privacy-first feed + challenges, likes/joins persisted), Profile (Privacy Center consents A–G, data sources, audit log, data controls, Investor-Demo link + onboarding reset). Score-Detail (`app/score-detail.tsx`, reached by tapping the score orb): hero + interpretation/confidence, a 7/30/90-day "Score-Verlauf" trend (deterministic `buildScoreSeries`), pillar weighting breakdown (Recover 35 % / Move 25 % / Fuel 25 % / Mind 15 %), drivers, an expandable "Warum dieser Score?" explainer, a "Datenqualität & Konfidenz" card with algorithm version, and the animated HealthGraph constellation. Investor/Admin dashboard (KPI grid + revenue bars + pipeline + thesis) at `app/investor.tsx`. Daily Check-in (15-second subjective 1–5 inputs that recompute the score, with live preview) at `app/checkin.tsx`, reachable via a Today-screen CTA. Wallet demo (employer budget + challenge rewards + partner credit ledger with available/held/spent) at `app/wallet.tsx`. Corporate demo (aggregated, anonymized employer dashboard enforcing the n≥10 rule — cohorts under 10 members are suppressed) at `app/corporate.tsx`. Wallet/Corporate are linked from Profile → "Demo & Mehr".

## User preferences

- Communicate with the user in German.
- Native Expo app (not PWA). Apple-quality calm premium light design (glass/blur, high typography).
- **Always strictly black & white (monochrome) — no hues anywhere.** Apple design language throughout. Use the FoodLoop logo everywhere it fits.

## Gotchas

- `@expo/vector-icons` Feather has no `sparkles` icon — use `zap`/`message-circle` etc.
- Tab routes on web are `/coach`, `/pillars`, `/discover`, `/profile` (the `(tabs)` group is transparent in the URL).

## Pointers

- See the `pnpm-workspace` skill for workspace structure and the `expo` skill for mobile conventions.
