# Recover als Sleep- & Recovery-Coach

## What & Why
Recover soll Sleep-App, HRV-/Readiness-App und Recovery-Coach funktional ersetzen können (vergleichbar mit Sleep Cycle / Oura / Whoop „light") — aber intelligenter, weil Schlaf und Erholung mit Biological Score, Move und Fuel verbunden sind. Aufbauend auf dem Pillar-Fundament wird Recover zum ausführbaren Subsystem mit Plan, Track, Library und History. Recover sagt nicht nur „du hast schlecht geschlafen", sondern erklärt warum wahrscheinlich, was heute anders ist und was morgen zu messen wäre.

## Done looks like
- **Schlaf & Readiness:** Schlafdauer, Schlafqualität, Schlafphasen (Demo), HRV, Ruhepuls, Schlafkonsistenz und Schlafschuld werden dargestellt und mit einer verständlichen Readiness-Erklärung versehen.
- **Routinen & Pläne:** Wind-down-Plan, Koffein-Cutoff-Plan, Schlafroutine und Smart-Alarm-Placeholder; Verbindungen zu Meal-Timing (Fuel) und Training Load (Move) sind sichtbar.
- **Recovery-Protokoll-Player:** Nutzer können ein Recovery-Protokoll (NSDR, Breathwork, Mobility-Recovery, optional Sauna/Cold) auswählen und ausführen (Dauer, Start/Pause/Ende, Feedback). Nach Abschluss zeigt Recover am nächsten Morgen ein Feedback und die Wirkung auf Recover-/Biological-Score (deterministisch, Fundament-Helfer).
- **Library & History:** Recovery-Protokoll-Bibliothek (aus dem Fundament-Provider) durchsuchbar; History zeigt Schlaf-/Recovery-Verlauf und abgeschlossene Protokolle.
- **Connect-Verknüpfung:** Recover kann passende Recovery-Sessions/Partner verlinken (vorhandene Routen nutzen, nicht umbauen).
- Recover füllt die Fundament-Struktur Übersicht/Plan/Track/Library/History; Today zeigt nur die wichtigste nächste Aktion. Streng monochrom, Apple-ruhig.

## Out of scope
- Echte Schlaftracking-Sensorik, echter Smart Alarm, Jetlag-Protokoll (Placeholder/später).
- Move/Fuel/Mind-eigene Features (nur Lesen ihrer Scores/Verbindungen).
- Connect/Community-Umbau (separater Task).

## Steps
1. **Recover-Datenfluss** — Verbinde Recover mit dem Protokoll-Provider und den Completion-Entities aus dem Fundament; baue auf den vorhandenen Recover-Engines auf.

2. **Schlaf & Readiness-Übersicht** — Darstellung von Dauer/Qualität/Phasen/HRV/RHR/Konsistenz/Schlafschuld mit klarer Readiness-Erklärung (warum / was heute anders / was morgen messen).

3. **Routinen & Pläne** — Wind-down-Plan, Koffein-Cutoff, Schlafroutine, Smart-Alarm-Placeholder; sichtbare Verbindungen zu Meal-Timing und Training Load.

4. **Recovery-Protokoll-Player** — Auswahl + Ausführung (Dauer, Start/Pause/Ende, Atem-/Animationselement wo sinnvoll, Feedback) mit Speicherung in History.

5. **Library & History** — Durchsuchbare Recovery-Protokoll-Bibliothek; Verlauf inkl. abgeschlossener Protokolle und Folgetag-Feedback.

6. **Feedback-Loop & Connect** — Wirkung abgeschlossener Protokolle auf Recover-/Biological-Score am Folgetag (Fundament-Helfer); Verlinkung passender Connect-Recovery-Sessions.

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx:88`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/protocols.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/components/pillars/parts.tsx`
- `artifacts/health-coach/lib/types.ts`
