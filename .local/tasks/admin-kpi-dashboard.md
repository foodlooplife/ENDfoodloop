# Core-Engine KPI-Dashboard (Admin)

## What & Why
Laut Spezifikation (Kap. 17) soll die Core Engine nicht nur technisch funktionieren, sondern über Engine-, Produkt- und Sicherheits-KPIs messbar gemacht werden. Aktuell existiert im Admin-Dashboard nur ein grober Coverage-Endpunkt; es fehlt eine konsolidierte Auswertung der im Dokument geforderten Kennzahlen.

## Done looks like
- Admin-Dashboard zeigt pro Kategorie die im Dokument gelisteten KPIs (Kap. 17, Tabelle), u. a.:
  - **Daten:** Data Coverage pro Pillar, durchschnittlicher Quality Score.
  - **Score:** Score Stability (unerwartete Sprünge ohne Datenänderung), Score Explainability Rate (Anteil Scores mit Top-Driver/Blocker).
  - **Recommendation/Outcome:** Adherence Rate, Perceived Helpfulness, Next-Day Recovery Delta.
  - **Safety/Compliance:** Unsafe Recommendation Rate (sollte nahe 0 liegen), Export/Delete-SLA-Einhaltung.
- Die Kennzahlen sind über einen wählbaren Zeitraum (z. B. letzte 7/30/90 Tage) aggregierbar und pro Nutzer-Kohorte grob filterbar (aggregiert, nicht re-identifizierbar gemäß Kap. 13 B2B-Schutz).
- Auffällige Werte (z. B. Unsafe Recommendation Rate > 0, Score-Stabilität außerhalb Erwartung) werden visuell hervorgehoben.

## Out of scope
- A/B-Testing-Infrastruktur oder klinische/statistische Validierung (Dokument nennt dies als späteren Schritt, nicht Teil des Dashboards selbst).
- Neue Rohdatenerfassung — das Dashboard liest ausschließlich aus bereits vorhandenen bzw. in den vorgelagerten Tasks neu geschaffenen Datenquellen (Scores, Recommendations, Outcome-Feedback, Versionierung).
- Partner-/B2B-Reporting-UI (bestehendes `partner-dashboards`-Artefakt bleibt unangetastet).

## Steps
1. **KPI-Aggregationsschicht (Server)** — Endpunkte/Queries ergänzen, die Data Coverage, Quality Score-Durchschnitt, Score-Stabilität, Explainability Rate, Adherence Rate, Perceived Helpfulness, Next-Day Recovery Delta und Unsafe-Recommendation-Rate aus den bestehenden bzw. neu versionierten Score-/Recommendation-/Feedback-Daten berechnen.
2. **Admin-KPI-Ansicht** — Neue Übersichtsseite/-sektion im Admin-Dashboard, die die KPIs gruppiert nach Daten/Score/Recommendation/Safety anzeigt, mit Zeitraum-Filter.
3. **Schwellenwert-Hervorhebung** — Visuelle Kennzeichnung kritischer Werte (z. B. Unsafe Recommendation Rate > 0) gemäß Kap. 17.
4. **Tests** — Server-seitige Tests für die KPI-Berechnungslogik anhand vorhandener Demo-/Testdaten.

## Relevant files
- `artifacts/api-server/src/routes/healthData.ts`
- `artifacts/api-server/src/routes/scores.ts`
- `artifacts/api-server/src/routes/recommendations.ts`
- `artifacts/admin-dashboard/src/pages`
- `artifacts/admin-dashboard/src/components`
