# Mikronährstoffe: Track → Insights verschieben

## What & Why
`MicronutrientSection` zeigt die 14 niedrigsten Mikronährstoff-Abdeckungen (RDA %) als analytische Auswertung — kein aktives Tracking-Tool. Sie gehört deshalb in den **Insights**-Tab von `FuelDetailScreen`, nicht in den **Track**-Tab.

## Done looks like
- `MicronutrientSection` erscheint **nicht mehr** im Track-Tab
- `MicronutrientSection` erscheint im Insights-Tab (z. B. nach `FuelTrendChart`, vor oder nach den Feature-Karten wie Stoffwechsel-Fingerprint)
- Kein visueller Bruch; Abstand/Styling passt zur restlichen Insights-Sektion
- Typecheck läuft sauber durch

## Out of scope
- Inhaltliche oder visuelle Änderungen an `MicronutrientSection` selbst
- Änderungen an anderen Pillar-Screens

## Steps
1. **MicronutrientSection aus Track entfernen** — Aus dem Track-Tab (`FuelTrackTab` o. Ä.) den `<MicronutrientSection …/>`-Aufruf entfernen.
2. **MicronutrientSection in Insights einfügen** — Im Insights-Tab (`FuelInsightsTab`) nach dem `FuelTrendChart` und vor den `FuelFeatures`-Karten einfügen; `today`-Prop analog zum bisherigen Aufruf übergeben.
3. **Typecheck** — `pnpm --filter @workspace/health-coach run typecheck` ausführen und sicherstellen, dass keine Fehler entstehen.

## Relevant files
- `artifacts/health-coach/components/pillar/FuelDetailScreen.tsx`
