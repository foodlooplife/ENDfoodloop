# FoodLoop Autopilot

## What & Why
Baue einen **Autopilot-Modus**, der den geschlossenen FoodLoop-Loop teilautomatisiert: FoodLoop schlägt proaktiv Trainings-, Mahlzeiten-, Schlaf- und Recovery-Planung sowie Reminder, Wochenplanung und Partner-Buchungs-Vorschläge vor — immer transparent und mit Nutzer-Bestätigung. Setzt auf dem AI Daily Operating Plan und dem Rewards-System auf.

## Done looks like
- Nutzer kann Autopilot aktivieren; FoodLoop erstellt daraus deterministisch einen Wochenplan + tägliche vorgeschlagene Aktionen (Training, Mahlzeiten, Schlafroutine, Check-in-Reminder, Recovery-Warnungen, Supplement-Reminder, Partner-Buchungs-Vorschläge).
- Jede automatisierte Empfehlung ist **transparent**: zeigt „Warum schlägt FoodLoop das vor?", lässt sich vom Nutzer anpassen oder ablehnen, und nichts wird ohne Bestätigung ausgeführt/gebucht.
- Ein Autopilot-Screen zeigt den aktuellen Plan, anstehende Vorschläge und eine nachvollziehbare Begründungs-Historie; Aktivierung/Deaktivierung jederzeit möglich.
- Bestätigte Autopilot-Aktionen laufen über die bestehenden Aktions-/Score-Pfade (bewegen also korrekt den Score) und können Rewards-Punkte auslösen.
- Klare Einwilligungen, keine versteckte Automatisierung, keine medizinischen Diagnosen.

## Out of scope
- Echte automatische Ausführung externer Aktionen (echte Buchungen, echte Bestellungen, echte Reminder/Push) — Vorschläge bleiben In-App und bestätigungspflichtig.
- Hintergrund-Ausführung außerhalb der App.

## Steps
1. **Autopilot-Engine** — Deterministischer Wochen-/Tages-Generator, der aus dem Daily Operating Plan, Score/Pillars und Zielen konkrete, begründete Vorschläge ableitet.
2. **Transparenz-/Override-Modell** — Jeder Vorschlag trägt Begründung, Anpass- und Ablehn-Option; Zustand persistiert im Context.
3. **Autopilot-Screen** — Wochenplan + anstehende Vorschläge + Begründungs-Historie; aktivieren/deaktivieren.
4. **Ausführungs-Anbindung** — Bestätigte Vorschläge über die bestehenden Aktions-/Score-/Rewards-Pfade abwickeln.
5. **Tests** — Deterministische Tests für die Plan-Generierung und dafür, dass ohne Bestätigung nichts ausgeführt wird.

## Relevant files
- `artifacts/health-coach/lib/recommendations.ts`
- `artifacts/health-coach/lib/scoreImpact.ts`
- `artifacts/health-coach/lib/feedbackLoop.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/lib/types.ts`
