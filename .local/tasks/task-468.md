---
title: Running — Dashboard & Plan-UI im Move-Pillar
---
# Running — Dashboard & Plan-UI im Move-Pillar

## What & Why
Baut die vollständige Running-UI innerhalb des bestehenden Move-Pillar-Screens: ein eigenes Running-Dashboard, Laufplan-Ansicht, Trainingseinheiten-Detail, Run-Statistiken und Cross-Pillar-Links (Fuel/Recover/Mind). Nutzt die Engines und Demo-Daten aus Task #1.

## Done looks like
- Move-Pillar hat einen neuen „Laufen"-Bereich (eigener Sub-Tab oder Sektion, konsistent mit bestehendem Tab-System Übersicht/Plan/Track)
- **Running Dashboard**: Woche/Monat/Gesamt-km Hero-Cards, aktuelle Streak, PBs (1km/5km/10km), VO2max, nächste empfohlene Einheit mit Erklärung, Verletzungsrisiko-Indikator
- **Laufplan-Ansicht**: aktiver Plan (z. B. 10k in 8 Wochen), Wochenübersicht, heutige Einheit prominent mit Warmup/Hauptteil/Cooldown, adaptive Begründung (z. B. „HRV niedrig → Easy Run statt Tempo")
- **Trainingsarten-Cards**: klickbare Einheiten-Karten für alle Typen (Easy/Zone2/Tempo/Intervalle/Long Run/Recovery/Progression), je mit Ziel, Dauer, HRZ, Pace-Bereich
- **Run-Statistiken** (Track-Tab): letzte Läufe als Liste (Datum, Typ, Distanz, Pace, Gefühl), Pace-Trend-Sparkline, HRZ-Verteilung als Balken
- **Cross-Pillar-Links**: Fuel-Karte (Ernährung vor/nach Lauf), Recover-Karte (Schlaf/HRV beeinflusst Intensität), Mind-Karte (mentaler Check-in nach Lauf) — tippen navigiert zu den jeweiligen Pillars
- **Ziel-Setzen-Flow**: Modal/Sheet zur Auswahl des Laufziels (5k/10k/Halbmarathon/Marathon/Ausdauer) → Plan wird aktiviert
- Streng monochrom (B&W), Apple-Designsprache, alle bestehenden `components/pillars/parts.tsx`-Bausteine genutzt
- Typecheck sauber

## Out of scope
- GPS / Live-Tracking-Screen (Task #3)
- Admin-Dashboard (Task #4)
- Echte Wearable-Integration

## Steps
1. **Running-Dashboard-Sektion** — Neue Sektion „Laufen" im Move Plan-Tab: Hero mit Woche/Monat/Gesamt-km, Streak-Badge, PBs; nutzt `buildRunDashboard()` aus der Engine
2. **Heutige Einheit** — Karte mit adaptierter Einheit (Typ, Erklärung warum angepasst, Warmup/Hauptteil/Cooldown als nummerierte Liste, Ziel-HRZ + Pace-Bereich, „Lauf starten"-CTA)
3. **Trainingsarten-Bibliothek** — Horizontale Chip-Reihe oder Accordion mit allen 8+ Einheitstypen; je Typ: Beschreibung, wann sinnvoll, Intensität, Abbruch-Hinweis
4. **Laufplan-Wochenansicht** — Kompakte 7-Tage-Rasteransicht des aktiven Plans; erledigte Einheiten grau, heutige schwarz hervorgehoben, zukünftige hell
5. **Ziel-Setzen-Sheet** — Bottom-Sheet: Zielauswahl (6 Optionen), Level-Einschätzung (Anfänger/Mittel/Fortgeschrittene), verfügbare Tage pro Woche → `setRunningPlan()` aufrufen
6. **Run-Statistiken** (Track-Tab) — Letzte Läufe als swipeable Liste; Pace-Trend über 30 Tage als Sparkline; HRZ-Verteilung als gestapelter Balken; PB-Karten
7. **Cross-Pillar-Karten** — 3 Karten am Ende des Running-Bereichs: Fuel (Makros für Läufer), Recover (HRV-Einfluss), Mind (mentaler Check-in) mit Navigations-Pfeilen
8. **Rewards-Hook** — `computeEarnEntries` kennt bereits `workout`-Regel; beim Abschluss einer Laufeinheit `completeProtocol`-ähnlichen Trigger einbauen

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/components/pillars/parts.tsx`
- `artifacts/health-coach/lib/moveEngine.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/rewardsEngine.ts`