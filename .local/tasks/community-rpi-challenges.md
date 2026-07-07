# Community-Ebene vervollständigen

## What & Why
Kapitel 07 des Bauplans (Community, RPI, Challenges, Retention-Moat) ist nur teilweise umgesetzt. Es fehlen: der Relative Performance Index (RPI) mit fairer Baseline und Leaderboards, Challenge-Detailscreens mit Check-ins, eine sichtbare Tandem-/Buddy-Oberfläche („Shared Flame"), das „FoodLoop Wrapped"-Jahresrückblick-Sharing sowie leichte Moderationsregeln. Diese Ebene ist der Retention-Moat.

## Done looks like
- **RPI:** Ein fairer, baseline-relativer Performance-Index wird deterministisch berechnet (Consistency-Multiplier, Recovery-aware) und in einem Leaderboard angezeigt — fair, nicht toxisch.
- **Challenge-Detail:** Jede Challenge hat einen Detailscreen mit Fortschritt, Check-ins, Teilnehmer-Feed und Rewards; Beitreten/Check-in bewegen den Fortschritt sichtbar.
- **Tandem-System:** Die vorhandene `rankBuddies`-Logik bekommt eine echte Oberfläche (Tandem-Match, „Shared Flame"/gemeinsame Streak, gegenseitige Motivation).
- **FoodLoop Wrapped:** Ein deterministischer, teilbarer Jahres-/Zeitraum-Rückblick aus vorhandenen Daten.
- **Moderation:** Leichte Content-Policy/Melde-Möglichkeit für nutzergenerierte Inhalte.
- Alle Werte deterministisch aus vorhandenen Demo-Daten; der Biological Score wird nicht verändert.

## Out of scope
- Echtzeit-Chat zwischen Tandems.
- Admin-Moderations-Backend (separate Admin-Aufgabe) — hier nur die nutzerseitige Melde-/Policy-Oberfläche.

## Steps
1. **RPI-Engine** — Deterministische RPI-Formel mit Baseline, Consistency-Multiplier und Recovery-Anpassung; Unit-Tests für Fairness/Stabilität.
2. **Leaderboard-UI** — RPI-Leaderboard (privacy-first, opt-in) in der Community-Ebene rendern.
3. **Challenge-Detailscreen** — Detailansicht mit Fortschritt, Check-ins, Teilnehmer-Feed und Rewards; an bestehende Challenge-Join-Logik anbinden.
4. **Tandem-Oberfläche** — UI für `rankBuddies`: Tandem-Match, gemeinsame Streak/„Shared Flame", Motivations-Hinweise.
5. **FoodLoop Wrapped** — Deterministischen Rückblick aus vorhandenen Metriken/Erfolgen erzeugen und teilbar machen.
6. **Leichte Moderation** — Melde-Aktion + Content-Policy-Hinweis für nutzergenerierte Inhalte.

## Relevant files
- `artifacts/health-coach/lib/loopMatch.ts`
- `artifacts/health-coach/lib/lifeScore.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/rewardsEngine.ts`
- `artifacts/health-coach/app/rewards.tsx`
