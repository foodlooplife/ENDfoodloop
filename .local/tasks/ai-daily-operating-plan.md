# AI Daily Operating Plan

## What & Why
Baue den Today-Screen zu **„Today by FoodLoop"** aus: einem einzigen, klaren KI-Tagesplan, der jeden Morgen die eine Frage beantwortet — „Was soll ich heute tun?". Statt 20 Screens öffnen zu müssen, bekommt der Nutzer einen deterministisch generierten Tagesplan aus Score, Pillars, Check-in, Trainingslast und Zielen.

## Done looks like
- Today zeigt oben den Life Score und darunter einen strukturierten Tagesplan mit konkreten, score-abgeleiteten Empfehlungen: Tagesziel, je eine Fuel-/Move-/Recover-/Mind-Empfehlung, beste Trainingszeit, beste Essenszeiten, Koffein-Cutoff, Schlafenszeit, Social-Media-Cutoff, Wasserziel, Supplement-Hinweis, Fokusfenster und Warnhinweise.
- Jede Zeile nennt eine kurze Begründung („HRV 11 % unter Baseline → heute Zone 2") und ist mit dem passenden Pillar/Detail-Screen oder Protokoll verlinkt.
- Der Plan ist vollständig deterministisch aus vorhandenen Demo-Metriken + Check-in abgeleitet und ändert sich live, wenn der Check-in oder geloggte Aktionen den Score bewegen.
- Bei limitierender Pillar/niedrigem Score schlägt der Plan Reduktion vor (z. B. Mobility statt HIIT), bei starkem Score mehr Belastung — mit Medizin-sicheren Formulierungen.
- Bestehende Today-Inhalte (Fokus-Card, Check-in-CTA, Coach-Card, Pillar-Readout, Trend) bleiben sinnvoll integriert, nicht doppelt.

## Out of scope
- Echte Kalender-/Wearable-Integration (Demo-Daten).
- Autopilot-Automatik (separater Task) — hier nur Anzeige/Empfehlung, keine automatische Ausführung/Buchung.
- Push-Notifications.

## Steps
1. **Tagesplan-Engine** — Erweitere die Empfehlungs-/Plan-Logik um einen deterministischen „Daily Operating Plan"-Builder, der aus Score, Pillars, Drivern, Check-in und Trainingslast die oben gelisteten Tagesplan-Felder erzeugt (jeweils mit Begründung + Zielroute).
2. **Today-Redesign zu „Today by FoodLoop"** — Strukturiere den Today-Screen als Tagesbriefing mit dem Plan als Kern; integriere bestehende Elemente ohne Redundanz.
3. **Verlinkung & Live-Update** — Jede Plan-Zeile routet zum passenden Pillar/Protokoll/Connect/Shop und reagiert live auf Check-in-/Aktions-Änderungen.
4. **Tests** — Deterministische Tests für den Plan-Builder (gleiche Inputs → gleicher Plan; limitierende Pillar steuert die Reduktions-/Aufbau-Empfehlung).

## Relevant files
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/lib/recommendations.ts`
- `artifacts/health-coach/lib/scoreEngine.ts`
- `artifacts/health-coach/lib/protocols.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/components/PlanTimeline.tsx`
- `artifacts/health-coach/app/checkin.tsx`
