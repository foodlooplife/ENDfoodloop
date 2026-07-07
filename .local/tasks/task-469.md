---
title: Running — Live-Tracking Screen & Laufanalyse
---
# Running — Live-Tracking Screen & Laufanalyse

## What & Why
Baut den vollständigen Live-Run-Screen (Lauf starten → verfolgen → beenden → Analyse) als neuen Modal-Stack in der App. Der Screen ist bewusst minimal gehalten (große Zahlen, keine Ablenkung), unterstützt Pause/Stop, erfasst alle Metriken und zeigt nach dem Lauf eine KI-Analyse. GPS wird über `expo-location` angeboten, mit sauberem Permission-Fallback wenn verweigert.

## Done looks like
- Neuer Screen `app/run/active.tsx` (Modal): startet über „Lauf starten"-CTA im Move-Pillar
- **Startscreen**: Lauftyp-Auswahl (Easy/Zone2/Tempo/etc.), optionale Ziel-Distanz oder -Zeit, Datenschutz-Hinweis GPS, „Los"-Button
- **Live-Screen** während des Laufs:
  - Große Pace-Anzeige (MM:SS/km) zentriert, darunter Distanz und Zeit
  - Herzfrequenz (demo-simuliert, live wenn Wearable verbunden)
  - Aktuelle HRZ als farbloser Text (Zone 1–5)
  - Pause-Button (halbtransparent) + Stop-Button mit Swipe-to-Confirm-Geste (verhindert versehentliches Beenden)
  - Optionale Kartenansicht (MapView via `react-native-maps` ODER statische Karte wenn Permission fehlt)
  - Automatische Kilometer-Splits: Toast/Overlay nach jedem km mit Split-Pace
  - Warnung bei zu hoher Intensität (HRZ > Zielzone für >2 Minuten)
  - Screen bleibt aktiv (expo-keep-awake)
- **Nachher-Screen** (Post-Run Summary):
  - Distanz, Zeit, Durchschnittspace, Kalorien, HRZ-Verteilung als Balken
  - Splits-Tabelle (km × Pace × HRZ)
  - KI-Analyse aus `analyzeRun()`: Was war gut, Auffälligkeiten, Empfehlung morgen
  - Gefühl-Abfrage (1–5 Emojis, monochrom) + optionale Notiz
  - „Speichern"-Button → `addRunActivity()`, danach Dismiss zurück zum Move-Pillar
  - „In Connect teilen"-Link (führt zu CreatePostSheet mit pre-filled Lauf-Stats)
- Permission-Fallback: Wenn GPS verweigert, läuft Tracking mit Zeit-basierter Schrittzahl-Schätzung (keine Route-Anzeige, kein GPS-Error-Crash)
- Demo-Modus: Ohne GPS simuliert der Screen einen Lauf mit seeded Pace-Kurve aus `demoData`
- Streng monochrom, Always-on-freundliches Layout (dunkler Hintergrund während Lauf, heller Hintergrund auf Summary)
- Typecheck sauber

## Out of scope
- Audio-Coach (komplexe TTS-Integration, zukünftiger Task)
- Echte Wearable-HR-Streams (nur Simulation)
- Route-Datenschutzzonen (zukünftiger Task)
- Admin-Dashboard (Task #4)

## Steps
1. **Route registrieren** — `app/run/active.tsx` als Modal-Screen anlegen; Route von Move-Pillar CTA aus erreichbar (`router.push("/run/active?type=easy")`)
2. **Startscreen** — Lauftyp-Selector + optionale Distanz/Zeit-Eingabe + GPS-Consent-Erklärung + „Los"-Button; `expo-location`-Permission anfordern, Fallback wenn verweigert
3. **Live-Tracking-State** — `useRunTracker`-Hook: Interval-Timer (1s), GPS-Position-Updates über `expo-location` (watchPositionAsync), Distanz-Berechnung (Haversine), Pace gleitend über 30s gemittelt, Split-Detection, simulierter HR-Stream aus Demo-Baselines + Noise
4. **Live-UI** — Großer Pace-Text, Distanz, Zeit, HR-Zeile, Zone-Indikator; Pause/Resume-Button; Stop-Button mit Swipe-Confirm (Reanimated PanGesture → Threshold)
5. **Karten-Integration** — `MapView` (react-native-maps) zeigt Route als Polyline in Graustufen; fällt back auf Text „GPS nicht verfügbar" wenn Permission fehlt; Kartenansicht toggelbar
6. **Splits & Warnungen** — Nach jedem vollen km: kurzes Overlay mit Split-Pace; wenn HR > Ziel-HRZ-Obergrenze für 120s: Warn-Banner
7. **Post-Run Summary** — `analyzeRun()` aufrufen mit aufgezeichneten Daten; Summary-Screen mit allen Metriken, HRZ-Balken, Splits-Tabelle, Analyse-Text
8. **Gefühl-Abfrage & Speichern** — 5 monochrome Emoji-Buttons (Kreise mit Zahl 1–5); Notiz-Textfeld; „Speichern" → `addRunActivity()` → Rewards-Trigger → Dismiss
9. **Connect-Share** — „Teilen"-Button öffnet `CreatePostSheet` mit pre-filled `buildPillarSharePayload("move", ...)`

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/moveEngine.ts`
- `artifacts/health-coach/lib/shareStats.ts`
- `artifacts/health-coach/components/connect/CreatePostSheet.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/rewardsEngine.ts`