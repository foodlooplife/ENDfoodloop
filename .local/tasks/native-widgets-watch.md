# Native iOS-Widgets & Apple Watch

## What & Why
FoodLoop hat heute nur In-App-Widget-Karten (`WidgetBoard`), aber keine echten iOS-Home-/Lock-Screen-Widgets (WidgetKit) und keine Apple-Watch-App. Der Biological Score auf dem Sperrbildschirm und am Ziffernblatt wäre ein Flaggschiff-Feature für eine Premium-iOS-Health-App und hält den täglichen Loop präsent, ohne dass die App geöffnet werden muss.

## Done looks like
- Echte WidgetKit-Widgets auf iOS (Home- und Lock-Screen) zeigen mindestens den aktuellen Biological Score und ein bis zwei Schlüsselwerte (z. B. limitierende Pillar / „beste Aktion heute"), im strikt monochromen FoodLoop-Stil.
- Eine Apple-Watch-App und/oder Komplikation zeigt den Score am Ziffernblatt und beim Öffnen eine knappe Tagesübersicht.
- Widgets/Watch lesen denselben deterministischen Score-/Tagesstand wie die App (gemeinsamer Datenstand über ein App-Group-Shared-Storage) und rechnen nichts neu – sie visualisieren nur.
- Die Widgets aktualisieren sich in sinnvollem Rhythmus und nach relevanten In-App-Änderungen (Check-in, Logging), ohne den Score je abweichen zu lassen.
- Funktioniert in einem nativen Dev-/Preview-Build (EAS); klar dokumentiert, dass dies native Targets erfordert und nicht im Web-Preview läuft.

## Out of scope
- Android-Widgets / Wear OS (iOS-first; separat planen).
- Interaktive Widgets mit Schreibaktionen (zunächst nur Anzeige + Deep-Link beim Tippen).
- Neue Score-Logik oder Metriken; ausschließlich Wiederverwendung des bestehenden Score-/Tagesstands.
- Redesign der bestehenden In-App-`WidgetBoard`-Karten (bleiben wie sie sind).

## Steps
1. **Native-Targets-Fundament** — Einen Weg etablieren, native iOS-Widget- und Watch-Targets in der Expo-App bereitzustellen (Config-Plugin/Apple-Targets im Dev-Build) inkl. App-Group-Setup für geteilten Datenzugriff. Dokumentieren, dass ein nativer Build nötig ist.
2. **Geteilter Datenstand** — Den für Widgets/Watch nötigen, schlanken Snapshot (Score, Kategorie, limitierende Pillar, beste Aktion, Zeitstempel) aus der App in den geteilten Speicher schreiben, abgeleitet vom bestehenden deterministischen Score – kein zweiter Rechenpfad.
3. **WidgetKit-Widgets** — Home- und Lock-Screen-Widgets im monochromen FoodLoop-Stil bauen, die den geteilten Snapshot anzeigen und beim Tippen per Deep-Link in die App führen.
4. **Watch-App/Komplikation** — Watch-Komplikation für den Score am Ziffernblatt plus eine minimale Watch-Ansicht mit Tagesübersicht aus demselben Snapshot.
5. **Aktualisierung** — Widget-Refresh nach relevanten In-App-Änderungen (Check-in, Logging) und in sinnvollem Zeitintervall anstoßen.
6. **Build-Doku aktualisieren** — `EAS_BUILD.md` um die für Widgets/Watch nötigen Build-Schritte und Voraussetzungen ergänzen.

## Relevant files
- `artifacts/health-coach/app.json:16-102`
- `artifacts/health-coach/eas.json`
- `artifacts/health-coach/EAS_BUILD.md`
- `artifacts/health-coach/components/WidgetBoard.tsx`
- `artifacts/health-coach/components/widgets/TrendWidget.tsx`
- `artifacts/health-coach/lib/scoreEngine.ts`
- `artifacts/health-coach/lib/serverScoreAdapter.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx:534-1135`
