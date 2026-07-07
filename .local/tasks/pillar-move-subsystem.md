# Move als vollwertiges Trainings-System

## What & Why
Move soll nicht nur Trainingsbereitschaft anzeigen, sondern Running-App, Gym-App, Workout-Tracker und Übungsbibliothek funktional ersetzen — vergleichbar mit Adidas Running, Strava (Basics), Strong, Freeletics — aber intelligenter, weil jede Empfehlung durch Biological Score, Recover, Fuel und Mind gesteuert wird. Aufbauend auf dem Pillar-Fundament wird Move zum ausführbaren Subsystem mit Plan, Track (Player), Library und History.

## Done looks like
- **Running-System:** Nutzer können einen Lauf starten/pausieren/beenden (Running Player) mit Timer, Distanz- und Pace-Simulation (aktuell + Ø), HF-Zonen-Demo, Kilometer-Splits, RPE und „Wie hast du dich gefühlt?" nach dem Lauf, sowie Routen-Demo als Placeholder. Es gibt Laufhistorie, Wochen-/Monatskilometer, persönliche Bestzeiten und Laufpläne für 5K/10K/Halbmarathon/Marathon mit Lauftypen (Easy/Zone 2/Tempo/Intervall/Long/Recovery).
- **Gym-System:** Ein Workout Builder (Ziel, Dauer, Equipment, Ort, Level, Muskelgruppen, Intensität — heutiger Score wird automatisch berücksichtigt) erstellt Workouts. Ein Workout Player führt durch Sätze/Wiederholungen/Gewicht/RPE mit Pausentimer, Supersätzen und Aktionen „zu schwer / zu leicht / Schmerz / ersetzen / abgeschlossen". Es gibt Workout-Templates (Push/Pull/Legs, Upper/Lower, Full Body, Hybrid, Rehab/Prehab), Progression, persönliche Rekorde, 1RM-Schätzung, Volumen pro Muskelgruppe und Trainingshistorie.
- **Übungsbibliothek:** durchsuchbar nach Kategorie/Muskelgruppe/Equipment, mit Anleitung und Media-/Animations-Placeholder, gespeist aus dem Provider aus dem Fundament.
- **Recovery-Steuerung:** Bei niedrigem Recover empfiehlt Move automatisch weniger Volumen/Intensität, längere Pausen, keine Max-Versuche bzw. Mobility/Easy Run; bei hohem Recover Progression/Performance-Session. Die Begründung ist sichtbar.
- **Sicherheit:** Bei „Schmerz/unangenehm" pusht Move nicht weiter, sondern bricht vorsichtig ab, schlägt eine Alternative vor und empfiehlt bei Bedarf eine Fachperson (Lifestyle-Hinweis, keine Diagnose).
- Move füllt die Fundament-Struktur Übersicht/Plan/Track/Library/History; Today zeigt weiterhin nur die wichtigste nächste Aktion. Streng monochrom, Apple-ruhig.

## Out of scope
- Echtes GPS, echte HF-Sensorik, echte Audio-Coach-Sprachausgabe (alles Demo/Placeholder).
- Fuel/Recover/Mind-eigene Features (nur Lesen ihrer Scores zur Steuerung).
- Connect/Community-Umbau (separater Task) — Move darf vorhandene Challenge-/Connect-Routen verlinken, aber sie nicht umbauen.

## Steps
1. **Move-Datenfluss** — Verbinde Move mit den Fundament-Entities/Providern (Übungen, WorkoutPlan/-Session, ExerciseSet, RunSession) und der deterministischen Score-/Recover-Steuerung.

2. **Running-Player & Lauf-Tracking** — Baue Running Player (Start/Pause/Stop, Timer, Distanz-/Pace-Simulation, HF-Zonen-Demo, Splits, RPE + Feeling, Routen-Placeholder) inkl. Speicherung in History; abgeleitete Wochen-/Monatskilometer und persönliche Bestzeiten.

3. **Laufpläne** — Score-/Ziel-abhängige Pläne für 5K/10K/HM/Marathon mit den Lauftypen; nächste empfohlene Einheit erscheint im Plan-Bereich und in der Übersicht.

4. **Workout Builder** — Regelbasierte, kontrollierbare Übungsauswahl nach Ziel/Dauer/Equipment/Ort/Level/Muskelgruppen/Intensität + heutigem Score; Coach darf erklären, aber nicht die Auswahl bestimmen.

5. **Workout Player** — Durchführung mit Sätzen/Wdh/Gewicht/RPE, Pausentimer, Supersätzen, Alternativ-Übung, „zu schwer/leicht/Schmerz/ersetzen/abgeschlossen" inkl. sicherem Abbruch bei Schmerz; Speicherung in History, PRs, 1RM, Volumen.

6. **Übungsbibliothek-Screen** — Durchsuchbare Library mit Filtern, Detail mit Anleitung/Media-Placeholder.

7. **Recovery-Gating & Feedback** — Implementiere die Anpassungslogik (low/high Recover) sichtbar und verbinde abgeschlossene Einheiten mit dem Feedback-Loop (Wirkung auf Move-/Biological-Score am Folgetag gemäß Fundament-Helfern).

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx:89`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/components/pillars/parts.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/components/ui.tsx`
