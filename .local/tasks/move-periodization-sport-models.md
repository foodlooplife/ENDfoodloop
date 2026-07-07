# Move: Periodisierung & sportartspezifische Leistungsmodelle

## What & Why
Der Investor-Deck bewirbt für die Move-Säule eine **Peak-Performance-Periodisierung** (Makro-/Meso-/Mikrozyklen, automatische Deload-Wochen, Event-Peaking mit Zieldatum) sowie **sportartspezifische Algorithmen** (VDOT/Pace-Zonen fürs Laufen, FTP/Power fürs Radfahren, 1RM fürs Krafttraining, SWOLF/CSS fürs Schwimmen, HIIT/Functional) — „keine generischen Pläne". Heute existiert nur eine einfache Lauf-Periodisierung (`buildRunPlan`: 10 %-Volumen-Ramp + 20 %-Taper) und HR-Zonen via Karvonen. Es fehlt das mehrwöchige, zielorientierte Periodisierungs-Gerüst und die sportartspezifischen Leistungsmodelle für mehr als nur Laufen.

Dies baut auf den vorhandenen, deterministischen Move-Engines auf (kein neues Tracking, keine externen Integrationen) und verändert **niemals** den Biological Score — es plant nur Trainings.

## Done looks like
- Nutzer setzen ein **Ziel + Zieldatum** (z. B. „10 km in 12 Wochen", „erstes 1RM-Ziel") und erhalten einen mehrwöchigen periodisierten Plan, der in Makro-/Meso-/Mikrozyklen gegliedert ist, automatisch Deload-Wochen einplant und zum Zieldatum hin tapert/peakt.
- Der Wochenfortschritt im Plan ist sichtbar (aktuelle Woche, Zyklusphase, nächste Deload-Woche, Tage bis zum Event).
- Pro Sportart wird das passende Leistungsmodell angezeigt: **Laufen** VDOT + abgeleitete Pace-Zonen, **Radfahren** FTP + Power-Zonen, **Kraft** 1RM-Schätzung + Last-Empfehlung, **Schwimmen** SWOLF/CSS, sowie HIIT/Functional.
- Der periodisierte Plan respektiert weiterhin die tägliche Recovery-Kalibrierung: harte Einheiten werden bei niedrigem Recover-Score / hohem ACWR automatisch heruntergestuft (bestehendes Verhalten bleibt erhalten).
- Alles ist im Move-Tab (Plan-Ansicht) erreichbar; Verlauf zeigt absolvierte Einheiten gegen den Plan.

## Out of scope
- Echte externe Geräte-/Sensordaten (Powermeter, Laufuhr-FTP-Tests) — Modelle bleiben aus vorhandenen Demo-Metriken abgeleitet.
- Änderungen an der Score-Engine oder an `DayMetrics`-Scoring-Feldern.
- Mind/Recover/Fuel-Säulen.

## Steps
1. **Periodisierungs-Engine** — Eine deterministische Engine, die aus Ziel + Zieldatum + aktuellem Fitness-/Lastniveau einen mehrwöchigen Plan mit Makro-/Meso-/Mikrozyklen, geplanten Deload-Wochen und Taper/Peak zum Event erzeugt. Auf der vorhandenen Lauf-Periodisierung aufbauen und verallgemeinern, nicht duplizieren.
2. **Sportartspezifische Leistungsmodelle** — Deterministische Modelle pro Sportart (VDOT→Pace-Zonen, FTP→Power-Zonen, 1RM→Last, SWOLF/CSS, HIIT/Functional), aus vorhandenen Demo-Metriken/Profil abgeleitet. Vorhandene Pace-Zonen-/1RM-Logik wiederverwenden.
3. **Plan-Status & -Steuerung** — Zielsetzung (Ziel + Datum + Sportart) persistieren (AsyncStorage über den Context), Wochen-/Zyklusfortschritt berechnen und die tägliche Recover-Kalibrierung weiterhin auf geplante Einheiten anwenden.
4. **Move-Tab-UI** — Plan-Ansicht um Zielsetzung, periodisierte Wochenübersicht (Zyklusphase, Deload, Tage bis Event) und das sportartspezifische Leistungsmodell erweitern; Verlauf zeigt Ist gegen Plan. Strikt monochrom, bestehende Pillar-Bausteine nutzen.
5. **Determinismus-Tests** — Regressionstests analog zu den bestehenden `pillarEngines`-Tests: gleiche Eingaben → gleicher Plan, Deload-Platzierung korrekt, Recover-Downgrade greift, Score bleibt unberührt.

## Relevant files
- `artifacts/health-coach/lib/pillarEngines.ts:589-793`
- `artifacts/health-coach/lib/moveEngine.ts`
- `artifacts/health-coach/lib/runningEngine.ts`
- `artifacts/health-coach/lib/data/exercises.ts`
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/components/pillars/parts.tsx`
- `lib/score-engine/src/types.ts`
- `artifacts/health-coach/lib/pillarEngines.test.ts`
