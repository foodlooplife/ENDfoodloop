# Mind als Mental-Performance-System

## What & Why
Mind soll nicht nur Stimmung tracken, sondern Breathwork-App, Focus-Planner, Stress-Tracker, Journaling- und Mental-Performance-App funktional ersetzen (vergleichbar mit Headspace/Calm „light") — aber intelligenter, weil Stress, Fokus und Energie mit Biological Score, Recover und Move verbunden sind. Aufbauend auf dem Pillar-Fundament wird Mind zum ausführbaren Subsystem mit Plan, Track, Library und History.

## Done looks like
- **Tracking:** Stress-, Mood-, Focus- und Energy-Tracking, angebunden an den bestehenden Daily Check-in; ein Overload-/Burnout-Trend erscheint als Wellbeing-Signal.
- **Breathwork-Player:** Protokolle wie Box Breathing und 4-7-8 mit Atemanimation, Dauer, Start/Pause/Ende und Feedback; nach Abschluss sichtbare Wirkung auf Mind-/Recover-Score am Folgetag (deterministisch, Fundament-Helfer).
- **Fokus & Planung:** Focus-Timer / Deep-Work-Block-Planner, Stress-Reset, NSDR, Journaling-Prompt, Walk-&-Talk und Meditation-Placeholder; ein Mental-Performance-Protokoll fasst die nächste sinnvolle Aktion zusammen.
- **Sicherheit:** Bei kritischen Eingaben greift eine Safety-Layer (vorsichtige Reaktion + Empfehlung einer Fachperson, keine Diagnose), konsistent mit der bestehenden Coach-Safety-Logik.
- **Library & History:** durchsuchbare Mind-Protokoll-Bibliothek (Fundament-Provider); History zeigt Verlauf/Fortschritt und abgeschlossene Sessions. Community-Bezug bleibt strikt privacy-first (nur relative Fortschritte).
- Mind füllt die Fundament-Struktur Übersicht/Plan/Track/Library/History; Today zeigt nur die wichtigste nächste Aktion. Streng monochrom, Apple-ruhig.

## Out of scope
- Echte Meditation-Audio-Inhalte, echte Sprachausgabe (Placeholder).
- Move/Fuel/Recover-eigene Features (nur Lesen ihrer Scores/Verbindungen).
- Digital-Detox/Community-Challenges als eigener Umbau des Community-Systems (separater Task) — Mind darf vorhandene Challenge-Routen verlinken.

## Steps
1. **Mind-Datenfluss** — Verbinde Mind mit dem Protokoll-Provider und den Completion-Entities aus dem Fundament sowie mit dem bestehenden Daily Check-in (Stress/Mood/Focus).

2. **Tracking & Trend** — Stress-/Mood-/Focus-/Energy-Übersicht plus Overload-/Burnout-Trend als Wellbeing-Signal, mit den monochromen Bausteinen.

3. **Breathwork-Player** — Box Breathing & 4-7-8 mit Atemanimation, Dauer, Start/Pause/Ende, Feedback; Speicherung in History.

4. **Fokus & Protokolle** — Focus-Timer/Deep-Work-Planner, Stress-Reset, NSDR, Journaling-Prompt, Walk-&-Talk, Meditation-Placeholder; Mental-Performance-Protokoll als „nächste Aktion".

5. **Safety-Layer** — Vorsichtige Behandlung kritischer Eingaben mit Fachpersonen-Hinweis, konsistent zur vorhandenen Coach-Safety.

6. **Library, History & Feedback** — Durchsuchbare Mind-Protokoll-Bibliothek; Verlauf inkl. abgeschlossener Sessions; Wirkung auf Mind-/Recover-Score am Folgetag gemäß Fundament-Helfern.

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx:91`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/health-coach/app/checkin.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/components/pillars/parts.tsx`
