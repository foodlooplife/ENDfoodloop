# Health-Import-API, Normalisierung & Score-Engine im Backend

## What & Why
Der Kern des "geschlossenen Loops": Health-Daten aufnehmen, normalisieren, in eine Tages-Zusammenfassung verdichten und daraus serverseitig den Biological Score + Empfehlungen berechnen. Damit wandert die heute lokal-deterministische Score-Logik ins Backend und wird pro Nutzer aus echten/importierten Daten gespeist.

## Done looks like
- Endpunkte funktionieren (Master-Prompt Abschnitt 7, Health/Scores/Recommendations): Datenquelle verbinden/trennen, Sync, **Import** (`/api/health/import` nimmt Health-Payloads entgegen), Tages-Zusammenfassung heute/Datum, Metriken; Scores neu berechnen/heute/Verlauf/Erklärung; Empfehlungen heute/generieren/abschließen.
- Rohdaten landen in `raw_health_data`, normalisierte Werte in `health_metrics`, verdichtet in `daily_health_summary`.
- Die bestehende deterministische Score-Engine ist serverseitig verfügbar und berechnet Scores aus `daily_health_summary` → `scores` (gleiche Pillar-Gewichte/Logik wie heute, Score bleibt deterministisch).
- Empfehlungs-Engine erzeugt aus Scores die Tages-Empfehlungen (`recommendations`).
- Die App bezieht Today/Score/Verlauf/Empfehlungen über die generierten React-Query-Hooks aus dem Backend (mit lokalem Fallback, solange keine Quelle verbunden ist).
- Alle sensiblen Operationen sind consent-gated.
- `pnpm run typecheck` ist grün; bestehende Score-Tests bleiben grün.

## Out of scope
- Natives HealthKit/Health-Connect-Lesen auf dem Gerät (eigene Aufgabe) — hier nur der serverseitige Import-Endpunkt + Mock-/Test-Payloads zum Verifizieren.
- KI-Coach-Texte (eigene Aufgabe).

## Steps
1. **Score-Engine teilen** — Die deterministische Engine als gemeinsam nutzbare Logik bereitstellen (Lib), sodass Server und App dieselbe Berechnung verwenden; Determinismus & bestehende Tests erhalten.
2. **Health-Endpunkte** — connect/disconnect/sync/import + summary/metrics in OpenAPI definieren und im Server implementieren (Zod-validiert, `req.log`).
3. **Normalisierung** — Eingehende Payloads in das `health_metrics`-Modell mappen und zu `daily_health_summary` verdichten (Datenqualität/`quality_score` setzen).
4. **Score- & Recommendation-Endpunkte** — Scores aus der Tages-Zusammenfassung berechnen und speichern; Empfehlungen ableiten; Erklärung/Trend bereitstellen.
5. **App-Anbindung** — `FoodLoopContext` so erweitern, dass es bei verbundener Quelle Backend-Daten nutzt (generierte Hooks), sonst lokalen Demo-Pfad behält.

## Architectural notes
- Score bleibt deterministisch; KI erklärt nur, verändert nie den Score (replit.md / Architecture decisions).
- History-Contract beachten: `history` endet MIT heute (siehe Memory `pillar-engine-history-contract`).

## Relevant files
- `artifacts/health-coach/lib/scoreEngine.ts`
- `artifacts/health-coach/lib/recommendations.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/api-server/src/routes/index.ts`
- `lib/api-spec/openapi.yaml`
- `lib/db/src/schema/index.ts`
