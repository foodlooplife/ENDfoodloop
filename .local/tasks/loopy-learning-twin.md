# Loopy & Lernender Digital Twin

## What & Why
Der Digital Twin soll von einem statischen Analyse-Dashboard zu einem lernenden, personalisierenden System werden. Der AI Coach bekommt den Namen **Loopy** und wird zur Stimme des Digital Twins. Sichtbare Lernentwicklung (Twin Accuracy, Stufen, Muster, Confidence) gibt dem Nutzer das Gefühl: „Loopy versteht meinen Körper jeden Tag besser."

Bestehende Basis: deterministische Mustererkennung in `lib/digitalTwin.ts`, CoachMemory in `coachStream.ts`, TwinCoachBottomSheet, 5 Sub-Tabs im Twin-Screen. Das alles bleibt erhalten und wird erweitert.

## Done looks like
- Der AI Coach heißt überall im Twin-Bereich **Loopy** (Label, Begrüßung, Nachrichten-Header). Im Rest der App (Pillars, Today) bleibt der bisherige Begriff unverändert.
- Auf dem Übersicht-Tab erscheint eine **Twin Accuracy**-Anzeige (z. B. „64 %") plus Stage-Label (Initial / Pattern / Adaptive / Predictive Twin) plus „X Muster erkannt diese Woche".
- Eine neue **Lernanzeige-Sektion** unter dem Body-Modell zeigt: Accuracy, Stage-Fortschritt, Daten-Vollständigkeit, fehlende Quellen, zuletzt erkannte Muster.
- Loopy-Antworten im Chat tragen eine **Confidence-Zeile** (`Confidence: Low / Medium / High` mit kurzem Grund).
- Nach jeder Loopy-Antwort erscheinen **Feedback-Buttons** (Helpful · Not helpful · I did it · Too hard / Too easy · Explain more). Das Feedback wird gespeichert und beeinflusst zukünftige Antworten.
- Ein neuer **Twin Memory**-Tab (oder eigene Sektion auf dem Übersicht-Tab) listet gespeicherte Erkenntnisse des Twins. Jeder Eintrag ist löschbar/editierbar durch den Nutzer.
- Die Quick-Question-Chips im AskYourTwinCard werden um Loopy-spezifische Fragen erweitert: „Was hast du über mich gelernt?", „Wie genau ist mein Twin?", „Was fehlt noch?", „Warum ist meine Empfehlung heute besser?".
- Neue Datenpunkte (Check-in, Food-Log, Training) erhöhen die Accuracy sichtbar – der Nutzer sieht den Fortschritt.
- Alle Daten sind consent-gated (bestehender Consent-Flow). Nutzer kann im Memory-Bereich alles löschen.
- Safety-Formulierungen: Accuracy-Anzeige enthält immer den Disclaimer-Text (kein medizinischer Anspruch). Loopy zeigt bei Unsicherheit transparent den Confidence-Level.

## Out of scope
- Kein echtes ML-Modell – Accuracy und Patterns bleiben deterministisch (regelbasiert aus vorhandenen Daten).
- Keine neuen Backend-Endpunkte für Twin-Daten – alles in AsyncStorage (wie bisher).
- Keine Umbenennung des Coaches außerhalb des Twin-Screens und des Chat-Interfaces.
- Kein Dark-Mode, keine neuen Farben (monochrom bleibt).
- Keine Änderungen an `computeScore` / `lib/scoreEngine.ts`.

## Steps

1. **Datenmodell & Storage** — Neue Typen in `lib/types.ts` definieren: `TwinMemoryItem`, `TwinPattern`, `TwinAccuracy`, `LoopyInteraction`, `LoopyFeedback`. Storage-Helpers in `lib/twinMemory.ts` für CRUD auf AsyncStorage, consent-gated via bestehendem Consent-System. TwinAccuracy ist rein deterministisch berechnet (keine Persistenz), Pattern-Liste wird per Session abgeleitet und gecacht.

2. **TwinAccuracy & Stage berechnen** — `lib/twinAccuracy.ts` erstellen. `computeTwinAccuracy(history, context)` → Wert 0–100 aus: Datenlänge (Tage), Check-in-Konsistenz, Nutrition-Logging, verbundene Wearables, Feedback-Anzahl, Schlafqualität. `getTwinStage(accuracyScore, historyDays)` → eines der vier Levels (Initial / Pattern / Adaptive / Predictive) mit Label-Text (DE). Diese Funktionen sind deterministisch und testbar.

3. **PatternDetection erweitern** — `lib/twinPatterns.ts` erstellen, das auf `computeCrossPillarLinks` (bereits in `lib/digitalTwin.ts`) aufbaut und weitere regelbasierte Muster ableitet: spätes Essen → Schlaf, Zone-2 → HRV, Stress-Check-in → Mind. Jedes Muster enthält `confidence_score` (Low/Medium/High je nach `evidence_count`), `description` (DE), `related_pillars`, `first_detected_at`. Die Funktion arbeitet auf den bestehenden 90-Tage-History-Daten.

4. **Loopy-Branding im Twin** — In `twin.tsx`, `TwinCoachBottomSheet.tsx`, `AskYourTwinCard.tsx` den Coach-Namen auf „Loopy" setzen (Label, Begrüßungstext, Nachrichten-Header, Platzhaltertext). Der Persona-Name wird als Konstante (`COACH_NAME = "Loopy"`) in `constants/coach.ts` definiert, damit er nicht gestreut ist.

5. **Confidence-Layer für Coach-Antworten** — `lib/coachConfidence.ts`: `getResponseConfidence(patterns, historyDays, dataCompleteness)` → `{ level: 'low'|'medium'|'high', reason: string }`. In `generateCoachResponse` (deterministic) und im LLM-System-Prompt (api-server) die Confidence-Zeile an Antworten anhängen. Safety-Formulierungen aus dem Prompt-Dokument übernehmen.

6. **Feedback-Loop** — `components/twin/LoopyFeedbackBar.tsx`: horizontaler Chip-Strip nach jeder Loopy-Antwort (Helpful / Not helpful / I did it / Too hard / Too easy / Explain more). Feedback wird via `lib/twinMemory.ts` gespeichert und im nächsten Coach-Context als kurze Zusammenfassung mitgegeben (ähnlich wie CoachMemory bereits funktioniert). „Explain more" triggert automatisch eine Follow-up-Anfrage.

7. **Twin Accuracy UI-Sektion** — In `twin.tsx` Übersicht-Tab eine neue Card-Sektion einbauen (unterhalb des Body-Modells, oberhalb der Empfehlungen): Twin-Stage-Label, Accuracy-Prozentzahl (groß), dünner Fortschrittsbalken, „X Muster erkannt diese Woche", Datenvollständigkeits-Chips (Check-in ✓, Nutrition ✓, Sleep — fehlend). Disclaimer-Zeile am Ende der Sektion.

8. **Twin Memory Screen** — Neuer 6. Sub-Tab „Memory" in `twin.tsx` oder Sektion im Übersicht-Tab. Zeigt Liste von `TwinMemoryItem`-Einträgen mit Statement, Confidence-Badge, Datum. Swipe-to-delete oder Löschen-Button pro Eintrag. Leerer State: „Loopy hat noch nichts gespeichert – check dich täglich ein." Consent-Hinweis am Kopf.

9. **Quick Questions & Loopy-Dialoge erweitern** — `AskYourTwinCard.tsx`: neue Chips „Was hast du gelernt?", „Wie genau ist mein Twin?", „Was fehlt noch?", „Warum ist die Empfehlung heute besser?". In `generateCoachResponse` Handlers für diese neuen Intent-Kategorien ergänzen, die auf TwinAccuracy, Patterns und Memory zurückgreifen. Musterdialoge aus dem Prompt-Dokument (Abschnitt 13) als Vorlage für die deterministischen Antworten.

10. **Integration in FoodLoopContext** — TwinAccuracy, aktive Patterns und Memory-Items in den Context aufnehmen (oder separater `useTwinLearning`-Hook), damit Today-Screen und Coach-Layer ohne prop-drilling darauf zugreifen können. Auf Check-in / Food-Log / Workout-Completion reagieren: Accuracy neu berechnen und Patterns aktualisieren.

11. **Typecheck & Smoke-Test** — `pnpm --filter @workspace/health-coach run typecheck` muss ohne neue Fehler durchlaufen. Smoke-Test: Twin-Screen öffnen, alle 6 Tabs durchklicken, Loopy-Chat aufrufen, Feedback-Bar tippen, Memory-Eintrag löschen – kein Crash.

## Relevant files
- `artifacts/health-coach/app/(tabs)/twin.tsx`
- `artifacts/health-coach/components/DigitalTwinBody.tsx`
- `artifacts/health-coach/components/twin/TwinCoachBottomSheet.tsx`
- `artifacts/health-coach/components/twin/AskYourTwinCard.tsx`
- `artifacts/health-coach/lib/digitalTwin.ts`
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/health-coach/lib/coachStream.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/api-server/src/routes/coach.ts`
