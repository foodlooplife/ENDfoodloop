# Running — Live-Tracking Screen & Laufanalyse

## What & Why
Baut den vollständigen Live-Run-Screen (Lauf starten → verfolgen → beenden → Analyse) als neuen Modal-Stack in der App. Streng minimal (große Zahlen, keine Ablenkung), mit Pause/Stop, GPS via `expo-location`, und Post-Run-KI-Analyse.

## Done looks like
- Neuer Screen `app/run/active.tsx` (Modal): über „Lauf starten"-CTA im Move-Pillar erreichbar
- **Startscreen**: Lauftyp-Auswahl (Easy/Zone2/Tempo/Intervall/Wettkampf), optionale Distanz/Zeit-Eingabe, GPS-Datenschutz-Hinweis, „Los"-Button
- **Live-Screen** während Lauf: große Pace-Anzeige (MM:SS/km), Distanz + Zeit, simulierte HR-Zeile + Zone-Text, Pause/Resume, Swipe-to-Confirm Stop-Button (Reanimated PanGesture → Threshold), automatische km-Split-Overlays, Warn-Banner bei >2 min über Ziel-HRZ
- **Kartenansicht**: rendert die aufgezeichnete Route als **statisches PNG** über den bestehenden `/api/maps/static`-Proxy (`staticMapUrl()` aus `lib/geo.ts`); encoded Polyline als `path`-Parameter; graceful fallback auf Textzeile „GPS nicht verfügbar" wenn Permission fehlt oder `GOOGLE_MAPS_KEY` nicht gesetzt
- **Post-Run Summary**: Distanz, Zeit, Ø-Pace, Kalorien, HRZ-Verteilung (5 Balken), Splits-Tabelle, KI-Analyse aus `analyzeRun()`, Gefühl 1–5 (monochrome Kreise), Notiz-Feld, „Speichern" → `addRunActivity()` → Dismiss zum Move-Pillar
- „In Connect teilen"-Button öffnet `CreatePostSheet` mit `buildPillarSharePayload("move", ...)`
- Demo-Modus ohne GPS: simulierter Lauf mit seeded Pace-Kurve aus `demoData`
- Streng monochrom; dunkler Hintergrund im Live-Screen, heller auf Summary
- Typecheck sauber

## Out of scope
- Audio-Coach / TTS
- Echte Wearable-HR-Streams
- Route-Datenschutzzonen
- Admin-Dashboard

## Steps

1. **Pakete installieren** — `expo-keep-awake` via `pnpm --filter @workspace/health-coach add expo-keep-awake` (fehlt noch). `expo-location` (~19.0.8) und `expo-camera` sind bereits installiert. **Kein `react-native-maps` installieren** — die App nutzt den bestehenden Static Maps Proxy, kein nativer MapView.

2. **`analyzeRun()` in `lib/moveEngine.ts` ergänzen** — Nimmt `RunActivity` + Verlauf, gibt deterministischen `RunAnalysis`-Text zurück: Was war gut (Pace-Konstanz, Zone-Zeit), Auffälligkeiten (Drift, HR-Spike), Empfehlung morgen (basierend auf ACWR aus `loadStatus`). Seeded RNG für reproduzierbare Demo-Texte. Typ `RunAnalysis` in `lib/types.ts` ergänzen.

3. **Route registrieren** — `app/run/active.tsx` als Modal-Screen anlegen; `expo-router`-Link aus Move-Pillar CTA (`router.push("/run/active?type=easy")`). Route in `app/_layout.tsx` als `<Stack.Screen name="run/active" presentation="fullScreenModal" />` eintragen.

4. **`useRunTracker`-Hook** — `hooks/useRunTracker.ts`: Interval-Timer (1 s), `expo-location` `watchPositionAsync` für GPS-Punkte, Haversine-Distanz, gleitende 30s-Pace, Split-Detection (km-Schwelle), simulierter HR-Stream (Demo-Baselines + deterministisches Noise via `hashStr(date + sekunde)`), `expo-keep-awake` `activateKeepAwakeAsync`/`deactivateKeepAwake` beim Mount/Unmount.

5. **Startscreen-UI** — Lauftyp-Selector (horizontales Scroll-Chip-Row), Distanz/Zeit-Toggle + Input, GPS-Hinweis-Text, „Los"-Button. Bei Tap: `expo-location` Permission anfordern, auf `hasServicesEnabled` prüfen, bei Ablehnung `gpsGranted = false` setzen (kein Error-Crash).

6. **Live-Screen-UI** — Großer Pace-Text zentriert (SF Mono / monospace), Distanz + Zeit darunter, HR-Zeile, Zone-Text. Pause/Resume-Button (halbtransparent über dem unteren Bereich). Stop-Button: Reanimated `PanGesture` → wenn translateX > Threshold → `onStop()` (verhindert versehentliches Beenden). Km-Split-Overlay (kurzes 3s-Einblenden). Warn-Banner wenn `hrZoneViolation >= 120 s`.

7. **Routenkarte** — Wenn `gpsGranted` + mindestens 2 GPS-Punkte: Google Encoded Polyline aus den aufgezeichneten Koordinaten bauen und als `path`-Parameter an `staticMapUrl()` übergeben; Bild als `<Image source={{ uri }}>`  rendern (monochrome Karte via bestehenden Proxy-Style). Wenn kein GPS: Textzeile „GPS nicht aktiviert" statt Karte.

8. **Post-Run Summary** — Screen nach `onStop()`: alle Metriken anzeigen, `analyzeRun()` aufrufen, HRZ-Balken (5 Zonen, streng monochrom), Splits-Tabelle. Gefühl-Abfrage (1–5 monochrome Kreise). Notiz-Textfeld.

9. **Speichern & Teilen** — „Speichern": `addRunActivity()` aus `FoodLoopContext` aufrufen → Rewards-Trigger; dann `router.dismiss()` zurück zum Move-Pillar. „In Connect teilen": `CreatePostSheet` mit `buildPillarSharePayload("move", ...)` öffnen.

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/app/_layout.tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/moveEngine.ts`
- `artifacts/health-coach/lib/geo.ts`
- `artifacts/health-coach/lib/shareStats.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/components/connect/CreatePostSheet.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/rewardsEngine.ts`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/api-server/src/routes/maps.ts`
