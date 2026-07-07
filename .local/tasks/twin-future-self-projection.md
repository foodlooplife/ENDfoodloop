# Digital Twin: Future-Self-Projektion

## What & Why
Zeige dem Nutzer zwei Versionen seiner Zukunft auf dem Twin-Tab: „Aktuelle Bahn" (Extrapolation des bisherigen Trends) vs. „Optimiert" (wenn die Top-3-Loopy-Empfehlungen umgesetzt werden). Das macht den Score greifbar, erzeugt konkrete Motivation und ist ein Feature, das kein Konkurrent in dieser Form bietet.

## Done looks like
- Neuer Sub-Tab „Zukunft" im Twin (zwischen Timeline und Szenarien oder als Erweiterung des bestehenden Szenarien-Tabs).
- Zwei Panels nebeneinander (oder per Swipe): **„Bei aktueller Bahn"** und **„Mit Loopy-Plan"**, beide zeigen:
  - Biological Score in 30 Tagen (deterministisch extrapoliert)
  - Biologisches Alter-Delta (aufbauend auf Task „Biologisches Alter", aber nicht abhängig davon — eigener Fallback)
  - 3 Schlüssel-Metriken (Schlaf, HRV, Energie) als Vorher/Nachher-Werte
- Darunter: Loopy-Statement in 2 Sätzen, was den größten Unterschied macht.
- Ein CTA-Button „Plan starten" navigiert zum relevanten Pillar-Detailscreen.
- Alle Berechnungen deterministisch und rein lokal — keine LLM-Calls.
- Streng monochrom.

## Out of scope
- Keine 3D-Körper-Morphing-Animation zwischen den zwei Zuständen (das wäre V2).
- Keine 60/90-Tage-Projektion in diesem Task (nur 30 Tage).
- Kein Server-seitiges Speichern der Projektion.

## Steps
1. **Extrapolations-Engine** — Neue Pure-Funktion `computeTrajectory(history90d, recommendations)` in `lib/trajectory.ts`. Lineare Regression auf den letzten 14 Tagen pro Metrik für „aktuelle Bahn". Für „optimiert" wird jede Metrik um den durch die Empfehlung adressierten Anteil angehoben (konservative ±-Bounds, kein Overpromise). Output: `{ baseline: TrajectoryDay[], optimized: TrajectoryDay[] }`.
2. **Empfehlungs-Anbindung** — Die Top-3-Empfehlungen aus dem bestehenden `twinMemory`/`coachConfidence`-System als Input nutzen; keine neuen Datenquellen.
3. **UI — Zukunfts-Panel** — Neue Komponente `FutureSelfPanel.tsx` in `components/twin/`. Zwei-Spalten-Layout (oder Swipe-Cards) für Baseline vs. Optimized. Score-Delta-Anzeige mit einfacher Balken-Visualisierung (kein Sparkline-Overload). Loopy-Statement. CTA.
4. **Integration in twin.tsx** — Neuen Sub-Tab „Zukunft" registrieren (oder bestehenden Szenarien-Tab ersetzen/erweitern, je nachdem was sauberer ist). Navigation zum Pillar-Screen via `router.push`.
5. **Typecheck** — `pnpm --filter @workspace/health-coach run typecheck` grün.

## Relevant files
- `artifacts/health-coach/app/(tabs)/twin.tsx`
- `artifacts/health-coach/lib/twinMemory.ts`
- `artifacts/health-coach/lib/twinAccuracy.ts`
- `artifacts/health-coach/lib/scoreEngine.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/constants/colors.ts`
