# Mind Check-In Überarbeitung

## What & Why
Der bestehende 15-Sekunden-Check-in bekommt drei Upgrades: (1) mehr Datendimensionen für bessere Empfehlungen über alle Säulen hinweg, (2) ein Accordion unter dem Atemübungs-Toggle das erklärt was Box-Breathing & NSDR sind, (3) ein „Nächste Aktion"-Widget auf dem Homescreen das den Check-in situativ anzeigt, und (4) eine Update-statt-Doppel-Eintrag-Logik mit visuellem Diff.

## Done looks like
- **Erweiterte Fragen:** Der Check-in enthält zusätzlich zu den 5 bisherigen Feldern (recovery, stress, mood, focus, soreness) drei neue 1-5-Chip-Fragen: Energielevel, Angst/Unruhe und subjektive Schlafqualität. Jede Frage bleibt mit einem Chip in unter 3 Sekunden beantwortbar. Die neuen Felder fließen in `scoreEngine` / `pillarEngines` ein (Energie → Fuel+Move, Angst → Mind, Schlafqualität → Recover).
- **Atemübungs-Accordion:** Die „Atemübung gemacht?"-Karte zeigt rechts ein Chevron-Icon. Tippen auf das Chevron klappt einen Erklärungsbereich auf (was ist Box-Breathing, was ist NSDR, je 2-3 Sätze + kurzer Ablauf). Das Checkbox-Toggle zum Abhaken und das Aufklappen sind getrennte Touch-Ziele.
- **„Nächste Aktion"-Widget auf Home:** Direkt unterhalb der BIOLOGISCHER SCORE-Karte erscheint bedingt eine Karte mit Eyebrow „NÄCHSTE AKTION" und dem Titel „Mind Check-In ausfüllen" + kurzem Kontext-Satz. Sie ist nur sichtbar, wenn `checkin === null || checkin.date !== todayDate`. Tippen navigiert zu `/checkin`. Sobald Check-in erledigt, verschwindet das Widget sofort.
- **Einmaliger Check-in pro Tag, Update-Flow:** Wenn der User heute bereits eingecheckt hat, zeigt die Check-in-Seite oben ein graues Info-Banner „Bereits eingecheckt um HH:MM Uhr – deine Änderungen überschreiben den heutigen Eintrag". Die Chips zeigen als Hintergrund-Overlay die vorher gespeicherten Werte (z. B. als subtiler Label „Zuletzt: 3"), sodass der User visuell sieht was er hatte vs. was er jetzt wählt. Der Submit-Button heißt „Check-in aktualisieren". Es gibt keine zweiten Einträge – `submitCheckin` überschreibt immer (das tut es bereits, aber die UI muss es klar kommunizieren).

## Out of scope
- Neue Pillar-Säule oder Scoring-Gewichtungsänderungen beyond der neuen Felder
- Notification/Push-Reminder für den Check-in (eigener Task)
- Onboarding-Erklärung des Check-ins (besteht bereits)

## Steps

1. **`DailyCheckin`-Typ erweitern** — `lib/types.ts`: drei optionale Felder hinzufügen: `energy?: number` (1–5), `anxiety?: number` (1–5), `sleepQuality?: number` (1–5). Optional für Rückwärtskompatibilität mit persistierten Daten.

2. **Score-Engine einbinden** — `lib/pillarEngines.ts` + `lib/scoreEngine.ts`: `energy` fließt in Move- und Fuel-Pillar ein (Energie-Malus bei ≤2, Boost bei ≥4), `anxiety` fließt in Mind-Pillar ein (spiegelt `stress` analog, additive Gewichtung), `sleepQuality` fließt in Recover-Pillar ein (komplementiert `subjectiveRecovery`). Neutrale Baseline (kein Wert gesetzt = kein Effekt) sicherstellen, damit ältere Einträge ohne die Felder Score-stabil bleiben.

3. **Check-in-Screen: neue Fragen einfügen** — `app/checkin.tsx`: die drei neuen `ScaleField`-Einträge im `fields`-Array ergänzen (Energielevel / Angst & Unruhe / Schlafqualität). Die vorhandene Chips-UI wird direkt wiederverwendet. `values`-State und `submitCheckin`-Aufruf um die drei Felder erweitern.

4. **Atemübungs-Accordion** — `app/checkin.tsx`: Die bestehende Breathwork-Karte bekommt einen eigenen `expanded`-State und ein Chevron-Icon (`chevron-down` / `chevron-up`). Tippen auf das Chevron-Icon (rechts) toggled den Expand-State; Tippen auf den Rest der Karte toggled `breathwork`. Im aufgeklappten Bereich zwei Blöcke mit Abstand: „Box-Breathing (4-4-4-4)" mit kurzem Ablauf-Text, und „NSDR (Non-Sleep Deep Rest)" mit kurzem Erklärungs-Text. Keine externe Navigation — rein informativer Inline-Text.

5. **Update-Flow / visueller Diff** — `app/checkin.tsx`: Beim Screen-Mount prüfen ob `checkin !== null && checkin.date === todayDate`. Falls ja: (a) Info-Banner mit Uhrzeit (via `new Date(checkin.at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })`), (b) Die `values`-State-Initialwerte kommen aus dem bestehenden Check-in (das ist bereits so), (c) Jeder Chip zeigt zusätzlich unter dem Wert ein kleines Label „Vorher: N" in Tertiärfarbe, wenn der vorherige Wert von dem aktuellen Selekt abweicht, (d) Submit-Button-Label wechselt auf „Check-in aktualisieren".

6. **„Nächste Aktion"-Widget auf Home** — `app/(tabs)/index.tsx`: Vor dem bestehenden „BESTE AKTION HEUTE"-Block eine bedingte Karte einfügen. Sie erscheint nur wenn `!checkinToday` (das Flag existiert bereits im Context via `checkinDates`). Eyebrow „NÄCHSTE AKTION", Body „Dein heutiger Mind Check-in fehlt noch — dauert unter 30 Sekunden." mit einem kleinen Mond/Wind-Icon, Chevron-right, navigiert zu `/checkin`. Monochrom, gleiches Card-Styling wie „BESTE AKTION HEUTE".

## Relevant files
- `artifacts/health-coach/app/checkin.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/lib/types.ts:818-827`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/scoreEngine.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
