# Score-Engine v2: Gewichtung, Caps & volle Recommendation-Utility

## What & Why
Der Biological Score und die tägliche Empfehlung sollen exakt der FoodLoop-Core-Engine-Spezifikation (Kap. 8-11) entsprechen. Aktuell nutzt die Engine eine abweichende Pillar-Gewichtung, hat keine Sicherheits-Caps/Penalties für kritische Zustände, und die Recommendation-Ranking-Formel deckt nicht alle spezifizierten Faktoren ab. Diese Aufgabe bringt die Kernlogik 1:1 auf den Stand des Dokuments.

## Done looks like
- Pillar-Gewichtung ist Fuel 25% / Move 25% / Recover 30% / Mind 20% (Default), dynamisch je nach Datenverfügbarkeit/Konfidenz anpassbar (Kap. 9.1).
- Sicherheits-Caps/Penalties sind aktiv und wirken auf den finalen Biological Score bzw. die Trainingsempfehlung (Kap. 9.2), u. a.:
  - Recover < 35 → Biological Score max. 70, intensive Move-Empfehlungen werden blockiert.
  - Recover < 45 + hohe Move Load → Penalty 5-15 Punkte, Training wird auf Zone 1/2 begrenzt.
  - Sleep Debt 7 Tage > 5h → Recover-Priorität steigt.
  - Konfidenz eines Pillars < 0.4 → Pillar wird weniger gewichtet, UI zeigt "Datenlage unvollständig".
- Jede Score-Ausgabe liefert Top Driver, Top Blocker und Best Next Action (Kap. 9.3) — nicht nur eine Zahl.
- Cross-Pillar-Rulebook ist auf mindestens die im Dokument (Kap. 10, Tabelle) genannten Signalcluster erweitert (z. B. schlechter Schlaf+niedrige HRV+hoher Ruhepuls → Move-Cap; Kaloriendefizit+hohe Trainingslast+schlechte Stimmung → Fuel-Penalty; viele Termine+hoher Stress+wenig Bewegung → Micro-Workout-Vorschlag), sprachlich klar getrennt in Beobachtung/Hypothese (nie unbelegte Ursachenbehauptung).
- Recommendation-Ranking nutzt explizit alle sechs Faktoren aus Kap. 11: `utility = impact * urgency * feasibility * safety * confidence * preference_fit - friction`.
- Jede Action Card liefert die vollständigen Felder aus Kap. 11.1: Titel, Warum jetzt, Was genau, Aufwand, Erwarteter Effekt, Feedback-Optionen, Datenkonfidenz — inkl. der Empfehlungsarten aus Kap. 11.2 (Daily Action, Plan Adjustment, Recovery/Fuel/Mind Protocol, Education Bite, Community/Accountability).
- Guardrails aus Kap. 11.3 sind als harte Regeln im Ranking verankert (keine Hochintensität bei Erholungsdefizit/Infekt-Hypothese, keine aggressiven Diätvorschläge bei Stress/niedrigem Recover, keine Supplement-Empfehlung ohne Kennzeichnung, Red-Flag → ärztliche Abklärung statt Selbstoptimierung).

## Out of scope
- Modell-/Policy-Versionierung und Feedback-/Outcome-Tracking (eigener Task).
- KPI-Dashboard (eigener Task).
- FHIR-Export (eigener Task).
- Neue Wearable-Connectoren oder ML-Modelle (Dokument sieht MVP explizit regelbasiert vor, kein ML in dieser Phase).

## Steps
1. **Pillar-Gewichtung & Caps/Penalties** — Default-Gewichte auf 25/25/30/20 umstellen (dynamische Anpassung nach Konfidenz/Datenverfügbarkeit beibehalten), die in Kap. 9.2 gelisteten Caps/Penalties als deterministische Regeln in die Score-Berechnung einbauen, inkl. Konfidenz-Schwelle < 0.4 pro Pillar.
2. **Score-Erklärbarkeit** — Jede Score-Ausgabe (App + Server) um Top Driver / Top Blocker / Best Next Action ergänzen, konsistent mit dem bestehenden "History endet mit today"-Vertrag der Pillar-Engines.
3. **Cross-Pillar-Rulebook erweitern** — Die im Dokument tabellierten Signalcluster als benannte Regeln ergänzen (Beobachtung → Hypothese → Effekt auf Pillars → Empfehlung), Sprachregeln (Beobachtung/Hypothese/Ursache) durchsetzen.
4. **Recommendation-Utility-Formel** — Ranking-Funktion um explizite urgency-, safety- und friction-Faktoren erweitern, sodass alle sechs Faktoren aus Kap. 11 nachvollziehbar in die Priorisierung einfließen.
5. **Action-Card-Format & Guardrails** — Card-Datenstruktur um die fehlenden Felder ergänzen (Warum jetzt/Aufwand/Datenkonfidenz/Empfehlungsart), Safety-Guardrails aus Kap. 11.3 als vorgeschaltete Filter vor dem Ranking implementieren.
6. **Regressionstests** — Bestehende Score-/Recommendation-Tests aktualisieren und um Fälle für neue Caps/Penalties, Cross-Pillar-Regeln und Guardrails ergänzen.

## Relevant files
- `lib/score-engine/src/scoreEngine.ts`
- `lib/score-engine/src/recommendations.ts`
- `lib/score-engine/src/types.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/dailyPlan.ts`
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/api-server/src/routes/scores.ts`
- `artifacts/api-server/src/routes/recommendations.ts`
- `artifacts/api-server/src/routes/pillar.ts`
