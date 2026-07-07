# Running-Modul Redesign (Move)

## What & Why
Das bestehende Running-Feature in Move (`app/run/active.tsx`) funktioniert bereits technisch (GPS-Tracking, Pace/HR-Simulation, Speichern der Aktivität), aber Optik und Struktur entsprechen nicht dem vorgegebenen Referenzdesign (Screenshot: "Choose One of the Track" → immersiver Live-Tracking-Screen mit Turn-Cue und Runner-Avataren → "Your Running Statistic" mit Routen-Waypoints). Dieser Task baut das komplette Running-Modul optisch und strukturell 1:1 nach diesem Referenzdesign neu, adaptiert an die strikte Schwarz-Weiß-Designsprache von FoodLoop (kein Farbverlauf/Olivgrün wie im Referenzbild — Struktur, Layout, Komponenten-Verhalten und Informationsdichte werden übernommen, die Farbgebung wird auf die App-Palette (`constants/colors.ts`, g1–g7) übersetzt). Alle Buttons und Interaktionen müssen echt funktionieren — keine Dead-Ends.

**Social-Layer-Entscheidung (mit Nutzer abgestimmt):** Die im Referenzbild gezeigten "andere Läufer"-Avatare mit Distanzangabe werden NICHT als echtes Live-Multiplayer-Tracking umgesetzt. Stattdessen: Freunde/Community-Mitglieder aus dem bestehenden Connect-Layer, die dieselbe Strecke bereits gelaufen sind (historische Daten), werden als Avatare mit ihrer damaligen Bestzeit/Distanz auf dieser Strecke angezeigt — kein Echtzeit-Standort anderer Nutzer.

## Done looks like
- **Screen 1 – Streckenauswahl ("Choose One of the Track"-Pendant):** Neuer Screen vor dem eigentlichen Start, der aus einer kuratierten Liste vordefinierter Strecken (Name, Ort, Distanz, Kartenvorschau via bestehendem Google-Maps-Proxy, Anzahl "Läufer, die diese Strecke schon gelaufen sind") wählen lässt, plus weiterhin die Möglichkeit, wie bisher ohne feste Strecke frei zu laufen (Fallback/Alternative, damit kein bestehender Flow verloren geht). Ein klarer "Start"-Button startet den Lauf.
- **Screen 2 – Live-Tracking:** Vollflächiger, immersiver Live-Screen im Stil des Referenzbilds (dunkler Modus wie bisher, monochrom statt farbig): aktuelle Karten-/Streckenansicht groß im Hintergrund, Distanz-/Richtungs-Hinweis zum nächsten Wegpunkt (aus der gewählten Strecken-Geometrie berechnet, kein externer Navigations-Service nötig), Freunde-Avatare mit ihrer historischen Distanz/Zeit auf dieser Strecke, Pause/Stop weiterhin per bestehender Swipe-to-Stop-Geste. Bei freiem Lauf ohne Strecke entfällt der Turn-Cue, alles andere bleibt bestehen.
- **Screen 3 – Laufstatistik ("Your Running Statistic"-Pendant):** Der bisherige Post-Run-Summary-Screen wird durch eine Routen-Visualisierung ersetzt/ergänzt, die pro Kilometer-Split (bereits vorhandene `RunSplit`/HR-Zonen-Daten) einen Wegpunkt auf der Route mit Distanz + Herzfrequenz zeigt, inkl. Scroll-Indikator und Zurück-Navigation — analog zum Referenzbild, aber monochrom.
- Jeder sichtbare Button/Tap-Ziel auf allen drei Screens hat eine echte Funktion (Start, Pause/Resume, Stop, Zurück, Scroll/Details, Strecke wählen, Speichern/Teilen) — keine reinen Deko-Elemente.
- Bestehende Funktionalität (GPS-Tracking, Session-Recovery via `activeSessionStore`, Speichern der Aktivität, Connect-Share, RPE/Feeling-Erfassung, Score-Auswirkung) bleibt vollständig erhalten und ist weiterhin über den neuen Flow erreichbar.
- Strikt monochrome Umsetzung gemäß `constants/colors.ts` — keine neuen Farbtöne (auch keine grün/oliv-Töne aus dem Referenzbild).
- `pnpm --filter @workspace/health-coach run typecheck` ist grün.

## Out of scope
- Echtes Live-Multiplayer-Tracking anderer Nutzer in Echtzeit (siehe Social-Layer-Entscheidung oben).
- Echte Turn-by-Turn-Navigation über einen externen Routing-/Directions-Dienst; die Richtungs-Hinweise werden aus der lokal hinterlegten Strecken-Geometrie plus Live-GPS-Position berechnet.
- Kamera-Passthrough/AR-Ansicht; die Live-Ansicht nutzt weiterhin die bestehende Karten-Darstellung (Static-Map-Proxy + SVG-Overlay), nicht die Gerätekamera.
- Neue Backend-/Server-Änderungen über die bestehende Maps-Proxy-Route hinaus.
- Neue Farbwelt oder Abweichung vom Schwarz-Weiß-Designsystem.

## Steps
1. **Kuratierte Strecken-Bibliothek** — Eine kleine, deterministische Liste vordefinierter Strecken (Name, Ort, Geo-Koordinaten/Polyline, Distanz, Schwierigkeitsangabe) als lokale Datenquelle anlegen, inkl. Kartenvorschau über die bestehende Maps-Proxy-Static-Map-Funktion. Freies Laufen ohne feste Strecke bleibt als Option erhalten.
2. **Streckenauswahl-Screen** — Neuen Screen vor `app/run/active.tsx` (oder als erste Phase darin) bauen, der die Streckenliste im Stil des Referenzbilds zeigt (große Kartenvorschau, Ort, Distanz, "X Läufer haben diese Strecke absolviert" aus historischen Connect-/eigenen Lauf-Daten), mit funktionalem Start-Button, der die gewählte Strecke an den Live-Screen übergibt.
3. **Live-Tracking-Screen neu gestalten** — Bestehende Live-Phase in `app/run/active.tsx` optisch an das Referenzbild angleichen (immersive Vollflächen-Kartenansicht, Wegpunkt-/Richtungs-Hinweis basierend auf gewählter Strecke, monochromes Freunde-Avatar-Overlay mit historischer Bestleistung auf dieser Strecke), bestehende Steuerung (Swipe-to-Stop, Pause/Resume, Intensitäts-Warnung) beibehalten und in die neue Optik integrieren.
4. **Laufstatistik-Screen neu gestalten** — Post-Run-Summary um eine Routen-Wegpunkt-Visualisierung erweitern/ersetzen (Distanz + Herzfrequenz je Split entlang der Route, Scroll-Interaktion, Zurück-Navigation), unter Wiederverwendung der bestehenden `RunSplit`/`RunHRZoneDistribution`-Daten und `RunMapView`-Grundlage.
5. **Freunde-Historie für gewählte Strecke** — Kleine Hilfsfunktion, die aus vorhandenen Connect-/Freundesdaten und eigenen/anderen gespeicherten Läufen ermittelt, welche Freunde eine Strecke bereits gelaufen sind (Distanz/Zeit), für Verwendung in Streckenauswahl und Live-Screen.
6. **Verifizieren** — Alle Buttons/Interaktionen manuell durchgehen (Start, Streckenwahl, Pause/Resume, Stop, Speichern, Teilen, Zurück, Scroll in Statistik) und sicherstellen, dass keiner ohne Funktion bleibt; Typecheck und bestehende Move-/Running-bezogene Tests grün halten.

## Relevant files
- `artifacts/health-coach/app/run/active.tsx`
- `artifacts/health-coach/components/RunMapView.tsx`
- `artifacts/health-coach/lib/runningEngine.ts`
- `artifacts/health-coach/lib/moveEngine.ts`
- `artifacts/health-coach/lib/activeSessionStore.ts`
- `artifacts/health-coach/lib/geo.ts`
- `artifacts/health-coach/lib/types.ts:1167-2200`
- `artifacts/health-coach/components/pillar/PillarSharedParts.tsx:443`
- `artifacts/health-coach/components/pillar/MoveFeatures.tsx`
- `artifacts/health-coach/constants/colors.ts`
