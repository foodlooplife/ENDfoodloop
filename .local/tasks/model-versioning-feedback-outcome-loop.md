# Modell-/Policy-Versionierung & Outcome-Feedback-Loop

## What & Why
Laut Spezifikation (Kap. 12) muss jeder Score und jede Empfehlung mit versionierten Modellen erzeugt werden, damit FoodLoop nachvollziehen kann, ob eine Änderung an neuen Daten oder an einer Modelländerung liegt. Der bestehende Feedback-Loop wandelt abgeschlossene Aktionen bereits in Score-Effekte um, aber es fehlt strukturiertes Outcome-Tracking (Adhärenz, subjektive Wirkung, biometrische Reaktion) und die Versionsfelder aus Kap. 12.1.

## Done looks like
- Jeder gespeicherte Score-Snapshot und jede Recommendation trägt die Versionsfelder aus Kap. 12.1: `connector_version`, `quality_model_version`, `feature_version`, `score_model_version`, `recommendation_policy_version`, `coach_prompt_version`.
- Bei einer Änderung an Score- oder Recommendation-Logik lässt sich anhand der gespeicherten Version nachvollziehen, ob ein abweichender Score durch neue Daten oder durch eine Modelländerung entsteht.
- Für jede Action Card wird ein strukturiertes Feedback-Signal erfasst (Kap. 12, Tabelle): Adhärenz (erledigt/nicht geschafft/übersprungen), subjektive Wirkung (Check-in nach der Karte), biometrische Reaktion (Delta der relevanten Metrik am Folgetag).
- `outcome_delta` wird für ausgewählte, hochfrequente Empfehlungstypen (z. B. Recovery Protocol, Move-Anpassung) berechnet und gespeichert: `state(t+1) - expected_state_without_action(t+1)`, auf Basis der bereits vorhandenen deterministischen Baseline.
- Das bestehende Feedback-Loop-Verhalten (Aktion → sofortige Score-Auswirkung) bleibt unverändert; das neue Tracking ergänzt es, ersetzt es nicht.
- Sicherheitsfeedback (Abbruch, Red-Flag-Meldung) wird erfasst und ist für spätere Guardrail-Verbesserung auswertbar.

## Out of scope
- Kern-Score-/Recommendation-Logik (Gewichtung, Caps, Utility-Formel) — siehe Task „Score-Engine v2: Gewichtung, Caps & volle Recommendation-Utility", diese Aufgabe baut darauf auf.
- ML-Modelle zur Personalisierung (Dokument sieht das erst ab „Beta mit ausreichend Daten"/Skalierungsphase vor, nicht MVP).
- KPI-Dashboard-UI (eigener Task, konsumiert aber die hier gespeicherten Daten).

## Steps
1. **Versionsfelder im Datenmodell** — Score- und Recommendation-Datensätze um die sechs Versionsfelder aus Kap. 12.1 erweitern; aktuelle Werte als Konstanten pro Deploy setzen (kein volles Model-Registry-System für MVP nötig).
2. **Outcome-Feedback-Erfassung** — Bestehenden Feedback-Loop um strukturierte Signale erweitern: Adhärenz-Status, optionaler Post-Action-Check-in ("Fühlte sich gut/schlecht an"), Verknüpfung zur zugehörigen Recommendation.
3. **Outcome-Delta-Berechnung** — Für die wichtigsten Empfehlungstypen (Recovery, Move-Anpassung) den Vergleich Folgetag-Zustand vs. erwarteter Zustand ohne Aktion implementieren, deterministisch aus vorhandenen Baseline-Daten.
4. **Sicherheitsfeedback-Kanal** — Erfassung von Abbruch/Red-Flag-Meldungen zu einer Empfehlung, damit Guardrails später ausgewertet werden können.
5. **Tests** — Regressionstests für Versionsfeld-Persistenz und Outcome-Delta-Berechnung anhand bestehender Demo-/Testdaten.

## Relevant files
- `artifacts/health-coach/lib/feedbackLoop.ts`
- `artifacts/health-coach/lib/feedbackLoop.test.ts`
- `lib/db/src/schema/scores.ts`
- `lib/db/src/schema/recommendations.ts`
- `lib/score-engine/src/recommendations.ts`
- `artifacts/api-server/src/routes/scores.ts`
- `artifacts/api-server/src/routes/recommendations.ts`
