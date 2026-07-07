---
title: Pillar-Features ausbauen
---
# Pillar-Features ausbauen

## What & Why
Die vier Säulen-Detailscreens (Recover / Move / Fuel / Mind) zeigen aktuell nur je *ein* Visual plus „Protokoll heute". Das Investor-Konzept beschreibt pro Säule mehrere Kern-Features. Ziel: jede Säule zu einem vollwertigen, professionell wirkenden Intelligence-Screen ausbauen, mit echten, **deterministisch berechneten** Features aus den vorhandenen Demo-Daten (`DayMetrics` + 90-Tage-History + Score-Engine). Alles streng monochrom (nur Graustufen-Tokens), Apple-Designsprache, deutsche UI.

Wichtig: Features sind **funktional aus echten Daten abgeleitet**, keine Platzhalter und keine erfundenen externen Integrationen (kein echtes CGM/6-Lead-EKG/Apple-Health/Garmin/Oura, kein echtes LLM oder echte Foto-Erkennung). Wo das Konzept Hardware/AI nennt, wird der Wert deterministisch aus der vorhandenen Health-Graph-Demo modelliert (gleicher Ansatz wie der bestehende Score: stabil über Reloads via seeded RNG / History).

## Done looks like
- Jeder Säulen-Detailscreen (`/pillar/recover|move|fuel|mind`) zeigt zusätzlich zur bestehenden Hero/Protokoll/Metrik-Struktur mehrere neue Feature-Karten, die echte Werte aus den Daten berechnen und erklären (kausale Begründung im Stil „weil X → Y").
- **Recover:** Schlafarchitektur mit Defizit-Hinweis; kausale Schlafanalyse („Wahrscheinlichste Ursache: … (NN % Konfidenz)"); HRV-Fingerprint (30-Tage-Baseline + heutige Abweichung); Koffein-Clearance mit personalisierter Cut-off-Zeit; Biohacking-Protokoll-Bibliothek mit erwartetem HRV-Delta.
- **Move:** Belastung & ACWR (Acute:Chronic-Ratio mit Zone unter/optimal/über); tägliche Trainingskalibrierung (Intensitäts-Cap mit Begründung); Verletzungsrisiko-Prognose (Frühwarnung); HR-Zonen (Zone 1–5 in bpm); VO₂max & Fitness-Alter; passende Mobility-Routine.
- **Fuel:** Makro-Verteilung; Mikronährstoff-Tiefenanalyse (35+ mit Status, niedrige mit kausalem Bezug zu Schlaf/Stimmung); Supplement-Intelligenz (Empfehlung + Evidenz-Stufe + Timing); Meal-Timing/Chronobiologie (Mahlzeiten-Timeline + optimale Fenster); Peri-Workout-Nutrition (vor/während/nach, an Move gekoppelt); funktionsfähiges Foto-Logging (Demo: erkennt eine Mahlzeit aus einer Auswahl und schreibt Protein/Ballaststoffe in den heutigen Tag → Score rechnet neu).
- **Mind:** Mentales Fenster; Neuro-Performance & kognitive Tagesprognose (Stunden-Kurve mit Deep-Work-Fenster + Nachmittagstief); Burnout-Risiko-Modell (längsschnittlich, Wochen-Frühwarnung); adaptive Meditation (Länge/Typ je Zustand, messbar); Dopamin-Management (Muster + Protokoll).
- Alle neuen Features sind streng monochrom (keine Hue-Tokens wie `c.blue`/`c.recover`-Hue), nutzen die bestehenden Graustufen-Tokens und Card/ProgressBar/Badge-Bausteine, mit `tapFeedback()` für Interaktionen.
- Werte sind deterministisch und stabil über App-Reloads (kein `Math.random()` zur Renderzeit; abgeleitet aus History/seeded RNG).
- Typecheck sauber; Workflow startet sauber; iOS- und Web-Bundle fehlerfrei.

## Out of scope
- Echte externe Integrationen oder Hardware (Apple Health, Garmin, Oura, Whoop, CGM, KardiaMobile/EKG, DNA/Labor).
- Echtes LLM oder echte Bild-/Foto-Erkennung (Foto-Logging ist ein deterministischer Demo-Flow mit Auswahl).
- Änderungen an der Score-Engine-Gewichtung oder am Connect/Shop/Coach-Feature.
- Mehrsprachigkeit, neue Persistenz-Schemata außer dem, was Foto-Logging minimal braucht (greift auf den bestehenden Check-in/`today`-Override-Mechanismus zurück, wenn möglich).
- Längsschnitt-Features, die mehr als die vorhandenen 90 Tage History brauchen.

## Steps
1. **Deterministische Pillar-Engines (lib).** Neue Berechnungslogik zentral kapseln: kausale Schlafanalyse (gewichtete Faktoren → wahrscheinlichste Ursache + Konfidenz), HRV-Fingerprint (Baseline/Varianz/Abweichung), Koffein-Clearance (Halbwertszeit → Cut-off relativ zur Schlafenszeit), ACWR + Verletzungsrisiko, HR-Zonen, VO₂max & Fitness-Alter, Mikronährstoff-Profil (35+, seeded, mit kausalen Low-Flags), Supplement-Ranking, Meal-Timing-Fenster, Peri-Workout-Plan, Neuro-Performance-Stundenkurve, Burnout-Risiko, adaptive Meditation, Dopamin-Muster. Alles rein/deterministisch aus `DayMetrics`/History.
2. **Wiederverwendbare monochrome Bausteine.** Aufklappbare Feature-Karte (Expand/Collapse), kleine Diagramm-Primitives (Stundenkurve, Ring-/Zonen-Gauge, kausale „weil"-Zeile, Status-Chip), konsequent in Graustufen — vorhandene `components/ui.tsx`-Bausteine wiederverwenden.
3. **Recover-Screen ausbauen** mit Schlafarchitektur (Defizit-Hinweis), kausaler Schlafanalyse, HRV-Fingerprint, Koffein-Clearance, Biohacking-Bibliothek (erwartetes HRV-Delta, „starten" → Check-in/Atmen).
4. **Move-Screen ausbauen** mit ACWR-Gauge, Trainingskalibrierung (Intensitäts-Cap + Begründung), Verletzungsrisiko-Prognose, HR-Zonen, VO₂max & Fitness-Alter, Mobility-Routine.
5. **Fuel-Screen ausbauen** mit Mikronährstoff-Tiefenanalyse, Supplement-Intelligenz, Meal-Timing/Chronobiologie, Peri-Workout-Nutrition und funktionsfähigem Foto-Logging (Auswahl → erkannte Makros werden in den heutigen Tag geschrieben, Score rechnet neu).
6. **Mind-Screen ausbauen** mit Neuro-Performance-Prognose (Stundenkurve), Burnout-Risiko-Modell, adaptiver Meditation, Dopamin-Management.
7. **Säulen-Übersicht (`/pillars`) andocken.** Auf jeder Pillar-Karte eine knappe Vorschau des wichtigsten neuen Feature-Signals (z. B. Verletzungsrisiko, wahrscheinlichste Schlafursache) ergänzen, damit die Tiefe schon in der Übersicht sichtbar ist.
8. **Monochrome-Audit + Verifikation.** Sicherstellen, dass keine Hue-Tokens/Hex-Farben in den neuen Codepfaden landen; Determinismus prüfen (Reload-stabil); Typecheck, Workflow-Neustart, sauberes iOS/Web-Bundle, kurzer visueller Smoke-Test je Säule.

## Constraints
- **Streng monochrom**: nur Graustufen-Tokens aus `constants/colors.ts` (Zugriff via `useColors`); keine `c.blue`/`c.green`/Hue-Pillar-Tokens, kein farbiges Hex. Hierarchie über Shade + Gewicht.
- **Determinismus**: keine Render-Zeit-Zufälligkeit; Werte aus History/seeded RNG ableiten, damit Score & Anzeigen über Reloads stabil bleiben (gleiches Prinzip wie bestehende Demo-Daten).
- **Score bleibt Source of Truth**: neue Features *erklären* oder *speisen über den bestehenden Check-in/Override-Mechanismus* — sie umgehen die Engine nicht.
- Native Expo (kein Web-only Code), Haptik via `tapFeedback()` (no-op auf Web).

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/app/(tabs)/pillars.tsx`
- `artifacts/health-coach/lib/protocols.ts`
- `artifacts/health-coach/lib/scoreEngine.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/components/ui.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/hooks/useColors.ts`