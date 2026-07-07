# Digital Twin: Biologisches Alter

## What & Why
Berechne ein "Biologisches Alter" aus den bereits vorhandenen Metriken (HRV, Schlafqualität, Bewegungsbelastung, Ernährungs-Adherence) und zeige es prominent auf dem Twin-Tab. Das erzeugt den stärksten emotionalen Erstmoment: „Dein Körper ist 31 — du bist 35." Kein Konkurrent zeigt das auf einem 3D-Körper.

## Done looks like
- Auf dem Twin-Tab (Übersicht-Sub-Tab), direkt unter dem 3D-Körper, erscheint eine neue Karte: **Biologisches Alter** mit großer Zahl (z. B. „31") und dem Delta zur chrono­logischen Alter (z. B. „4 Jahre jünger").
- Unter der Zahl steht ein einzeiliges Loopy-Statement, das erklärt, welcher Faktor den größten Einfluss hat.
- Die Karte zeigt eine Mini-Trend-Linie der letzten 90 Tage (wie sich das biol. Alter entwickelt hat).
- Das biologische Alter wird deterministisch aus vorhandenen Scores berechnet — kein neues Tracking erforderlich.
- Chronologisches Alter kommt aus dem bestehenden `HealthProfile` (Geburtstag-Feld).
- Alles streng monochrom, kein neues Farbtoken.

## Out of scope
- Keine medizinischen Claims oder Disclaimer-Flows (das ist V2).
- Keine Server-seitige Speicherung des biologischen Alters.
- Kein Export / Teilen-Feature in diesem Task.

## Steps
1. **Berechnungslogik** — Neue Pure-Funktion `computeBiologicalAge(metrics, chronologicalAge)` in `lib/biologicalAge.ts`. Gewichtete Formel aus HRV-Score (30%), Schlafqualität (25%), Bewegungslast vs. Baseline (25%), Ernährungs-Adherence (20%). Output: `{ biologicalAge, delta, dominantFactor, trend90d }`. Keine neuen Metriken — nur bereits berechnete Pillar-Outputs aus `scoreEngine`.
2. **HealthProfile-Alter** — `chronologicalAge` aus bestehendem `HealthProfile.birthYear` (oder `birthDate`) ableiten; falls nicht gesetzt, Fallback auf Nullpunkt (kein Crash).
3. **UI-Komponente** — Neue Karte `BiologicalAgeCard.tsx` in `components/twin/`. Große Ziffern-Darstellung für das biologische Alter, Delta-Badge (± Jahre), Loopy-Erklärungszeile, 90-Tage-Sparkline aus `trend90d`. Streng monochrom.
4. **Integration in twin.tsx** — Karte in den Übersicht-Sub-Tab einbauen, direkt nach dem 3D-Körper und vor den bestehenden Empfehlungen.
5. **Typecheck** — `pnpm --filter @workspace/health-coach run typecheck` grün.

## Relevant files
- `artifacts/health-coach/lib/scoreEngine.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/app/(tabs)/twin.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/constants/colors.ts`
