---
title: Running — Datenmodell & Engine
---
# Running — Datenmodell & Engine

## What & Why
Legt das vollständige deterministische Fundament für das Running Feature: Datentypen, Demo-Läufe, erweiterte Engines (Laufpläne, Herzfrequenzzonen, Verletzungsprävention, Analyse nach dem Lauf) und Integration mit dem Biological Score. Alle anderen Running-Tasks bauen darauf auf.

## Done looks like
- `lib/types.ts` hat vollständige Typen: `RunActivity`, `RunningPlan`, `RunningWorkout`, `RunningGoal`, `RunningShoe`, `HeartRateZones`, `RunSplit`, `RunAnalysis`
- `lib/runningEngine.ts` liefert deterministische Funktionen: `buildRunPlan(goal, profile)`, `adaptDailyWorkout(plan, today, hist, score)`, `analyzeRun(activity, hist, score)`, `computeHRZones(age, restingHR, maxHR?)`, `computeRunningInjuryRisk(hist, plan)`, `buildRunDashboard(hist, activities)`
- Demo-Daten: 12 realistische Läufe der letzten 30 Tage in `lib/demoData.ts` (unterschiedliche Typen: Easy, Tempo, Long Run, Intervalle; mit Distanz, Pace, HRZ-Verteilung, Splits, Mood)
- `FoodLoopContext` hält `runActivities`, `runningPlan`, `runningGoal` (AsyncStorage-persistent)
- Die Run-Analyse erklärt konkret: Belastung, HRZ-Treffsicherheit, Pace-Stabilität, Einfluss auf nächsten Plan
- `lib/moveEngine.ts` wird erweitert (nicht neu geschrieben): bestehende Pace-/Plan-Logik bleibt, neue Engine ergänzt sie
- Alle Engines sind vollständig deterministisch (seeded RNG, kein Netzwerk)
- Typecheck sauber

## Out of scope
- UI/Screens (Task #2)
- GPS / Live-Tracking (Task #3)
- Admin-Dashboard-Erweiterung (Task #4)
- Echtes Wearable-API-Mapping (nur Mock-Daten)

## Steps
1. **Typen** — `RunActivity`, `RunningPlan`, `RunningWorkout`, `RunningGoal`, `RunningShoe`, `HeartRateZones`, `RunSplit`, `RunAnalysis`, `RunDashboardData` in `lib/types.ts` ergänzen
2. **HR-Zonen-Engine** — `computeHRZones(age, restingHR, maxHR?)` auf Basis Karvonen-Formel + bestehende `hrZones`-Logik aus `pillarEngines.ts` integrieren (nicht duplizieren)
3. **Laufplan-Engine** — `buildRunPlan(goalType, profile)` erstellt adaptiven Wochenplan (4–16 Wochen) je nach Ziel (5k/10k/Halbmarathon/Marathon/Ausdauer/Fettverbrennung); jede Einheit hat Typ, Dauer, Zielpace, Ziel-HRZ, Warmup/Cooldown, Erklärung
4. **Adaptive Tagesanpassung** — `adaptDailyWorkout(plan, today, hist, score)` passt die geplante Einheit anhand von HRV, Schlaf, Muskelkater, ACWR, Score an (z. B. Intervalle → Easy Run wenn HRV niedrig)
5. **Laufanalyse** — `analyzeRun(activity, hist, score)` gibt strukturierte `RunAnalysis` zurück: Was war gut, Belastung, HRZ-Abweichung, Pace-Stabilität, Empfehlung für morgen
6. **Verletzungsrisiko** — `computeRunningInjuryRisk(hist, recentActivities)` auf Basis ACWR-Spike, Kilometersteigerung >10%/Woche, Schlafdefizit, Schmerzlevel; ergänzt bestehendes `injuryRisk` aus `pillarEngines.ts`
7. **Dashboard-Aggregation** — `buildRunDashboard(hist, activities)` aggregiert: Woche/Monat/Gesamt-km, aktuelle Streak, PBs (1km/5km/10km), durchschnittliche Pace, Trainingsbelastung, nächste Einheit
8. **Demo-Daten** — 12 Läufe der letzten 30 Tage seeded in `demoData.ts`; 1 aktiver Laufplan (10k-Ziel); Laufziel gesetzt
9. **Context-Integration** — `runActivities`, `runningPlan`, `runningGoal`, `addRunActivity`, `setRunningPlan`, `setRunningGoal` in `FoodLoopContext`; AsyncStorage-persistent

## Relevant files
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/moveEngine.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/rewardsEngine.ts`