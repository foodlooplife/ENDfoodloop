# Atemübung X-Button: Position, Abbruch-Dialog & Pausieren mit Fortsetzen

## What & Why
Der X-Button oben rechts im Atem-Player (`/breathwork`) sitzt auf falscher Höhe und zeigt beim Drücken keinen Bestätigungsdialog. Während einer laufenden Session soll der User zwischen echtem Abbruch (kein Tracking), partiellem Abschließen (anteiliges Tracking) und Pausieren wählen können. Eine pausierte Session soll den Screen schließbar machen und später über einen Schnellzugriff auf Home („Nächste Aktionen") exakt an der pausierten Stelle fortgesetzt werden können.

## Done looks like
- Der X-Button erscheint in der korrekten System-Headerzeile (via `Stack.Screen headerRight`), nicht manuell positioniert — passt automatisch zur Safe-Area auf allen Geräten.
- Während Stage `"running"` und **laufender** Session: Tippen auf X öffnet einen Bestätigungs-Dialog mit drei Optionen:
  - **„Abbrechen"** → schließt die Session ohne jede Tracking-Wirkung (`router.back()`, kein `completeProtocol`), pausierter Zustand wird verworfen.
  - **„Abschließen"** → wie heute der „Beenden"-Button: übernimmt die bereits abgeschlossenen Zyklen (z. B. 10 von 20 Min), ruft `completeProtocol` mit den Teil-Ergebnissen auf (Stage `"done"`).
  - **„Pausieren"** → Session wird pausiert, Dialog schließt sich, User bleibt im Screen (kann dann per erneutem X den Screen verlassen).
- Während Stage `"running"` und **bereits pausierter** Session: X schließt den Screen direkt ohne Dialog. Der pausierte Fortschritt (Pattern, Preset/Zielrunden, Phase, Restsekunden, abgeschlossene Runden) wird persistiert.
- Auf Home erscheint unter „Nächste Aktionen" eine Karte „Atemübung fortsetzen" (z. B. „Box Breathing · Runde 3/8 pausiert"), solange eine pausierte Session existiert.
- Tippen auf die Karte öffnet den Atem-Player wieder im pausierten Zustand (gleicher Screen wie zuvor geschlossen); über „Fortsetzen" läuft die Übung an exakt der Stelle weiter.
- Wird die Session danach abgeschlossen oder abgebrochen, verschwindet die Home-Karte (pausierter Zustand wird gelöscht).
- In Stage `"setup"` und `"done"`: X schließt ohne Dialog (wie ein normaler Back-Button).
- Die bestehenden Buttons „Pause/Fortsetzen" und „Beenden" im Running-View bleiben erhalten; manuelles Pausieren über den Pause-Button zählt gleichwertig als „pausiert" für das X-Verhalten.

## Out of scope
- Änderungen an der Score-Engine oder `completeProtocol`-Logik (partielle Zyklen sind bereits in `minutesDone` berechnet).
- Pausieren/Fortsetzen für andere Player (Fokus-Timer, Protocol Player, Workouts).
- Mehrere gleichzeitig pausierte Sessions (es gibt maximal eine).
- Neue Animationen oder Design-Änderungen über die Karte hinaus.

## Steps
1. **Header-Button einbauen** — `Stack.Screen` um `headerRight` erweitern: ein `Pressable` mit Feather-Icon `"x"` (`c.ink`). Systemkonforme Höhe in der Navigationsleiste; bestehender `title: "Atem-Player"` bleibt.

2. **Stage-abhängige X-Logik** — Im `onPress` des X-Buttons: In `"setup"`/`"done"` einfach `router.back()`. In `"running"` mit laufender Session den Bestätigungs-Dialog öffnen (Session dabei anhalten). In `"running"` mit bereits pausierter Session: pausierten Zustand persistieren und Screen direkt schließen.

3. **Bestätigungs-Dialog mit drei Optionen** — Dialog (z. B. `Alert.alert` mit drei Buttons oder ein eigenes Sheet, falls drei Alert-Buttons auf iOS/Web nicht sauber funktionieren) mit „Abbrechen" (kein Tracking, pausierten Zustand verwerfen, zurück), „Abschließen" (`finishEarly()` → Teil-Zyklen ins Tracking) und „Pausieren" (Session pausiert, im Screen bleiben).

4. **Pausierte Session persistieren** — Neuen State `pausedBreathworkSession` (Pattern-ID, Zielrunden/Preset-Index, Phase-Index, Restsekunden, abgeschlossene Runden, Zeitstempel) im `FoodLoopContext` inkl. AsyncStorage-Persistenz anlegen. Wichtig: das `Persisted`-Interface im Context muss um das neue Feld erweitert werden. Beim Abschließen/Abbrechen einer Session den State löschen.

5. **Wiederaufnahme im Atem-Player** — Der Atem-Player akzeptiert einen Resume-Modus (z. B. Query-Param `resume=1`): lädt die pausierte Session aus dem Context, startet direkt in Stage `"running"` im pausierten Zustand an der exakten Stelle; „Fortsetzen" lässt die Übung weiterlaufen.

6. **Home-Karte „Nächste Aktionen"** — Auf dem Today-Screen im Bereich „Nächste Aktion" eine Karte „Atemübung fortsetzen" rendern, wenn `pausedBreathworkSession` existiert; Untertitel mit Pattern-Name und Fortschritt; Tap navigiert zu `/breathwork?resume=1`.

7. **Verifizieren** — Expo-Workflow neu starten (typed routes), dann `pnpm --filter @workspace/health-coach run typecheck`; Flow manuell prüfen: Starten → Pausieren → X → Home-Karte → Fortsetzen → Weiter/Abschließen.

## Relevant files
- `artifacts/health-coach/app/breathwork.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx:766-793`
