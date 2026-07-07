# Fuel Screen Farbdesign-Ausnahme

## What & Why
Fuel-Screens (Home-Kalorienkarte, Fuel-Tab, Foto-Scan-Flow) werden 1:1 nach den drei angehängten Screenshots umgebaut: warme Food-Fotografie, grüner Score-Ring/Fortschrittsbalken, oranger "Scan Your Food"-Button, lila Fett-Akzent, dunkles Kamera-Overlay im Scan-Screen. Dies ist eine bewusst gescopte Farbausnahme (analog zur bestehenden Connect-Booking-Ausnahme) — der Rest der App (Recover/Move/Mind, Navigation, restliche Home-Elemente) bleibt strikt monochrom.

## Done looks like
- Die Fuel-Kalorienkarte auf dem Home-Tab sieht wie Screenshot 2 aus: großes Foto-Header-Bild, weiße Karte darunter mit "CALORIE GOAL", grünem Fortschrittsring ("67% Today"), Makro-Zeilen (Carbs orange, Fett lila, Protein grün) mit Fortschrittsbalken, orangem "Scan Your Food"-Button mit Kamera-Icon, "Today's Meals"-Sektion mit Foto-Thumbnail und Segment-Control (Home/Diary/Progress).
- Der Foto-Scan-Flow (Screenshots 1 & 3) sieht wie im Screenshot aus: Vollbild-Kamera-Vorschau mit dunklem Overlay, "What are you eating?"-Headline, weißer Scan-Rahmen ums Essen, Ergebnis-Card unten ("Detected Food", kcal-Zahl, Makro-Werte), Kreis-Auslöser-Button, Flash/Galerie-Icons.
- Farben, Radien, Schrift-Hierarchie, Kartenschichtung und Fotografie-Stil entsprechen den Screenshots so genau wie im bestehenden Komponentenbaum umsetzbar (echte Food-Fotos statt generischer Icons, wo sinnvoll).
- Alle anderen Pillar-Screens (Recover/Move/Mind) sowie Navigation, Tabs und übrige Home-Elemente bleiben unverändert monochrom.
- App bleibt voll funktionsfähig: bestehende Fuel-Logik (Makro-Berechnung, Foto-/Barcode-Logging, Score-Anbindung) funktioniert unverändert weiter — nur die Optik ändert sich.

## Out of scope
- Keine Änderung der Score-Berechnung, Makro-Logik oder Foto-Erkennungs-Logik (`scoreEngine.ts`, `pillarEngines.ts` bleiben unangetastet).
- Kein Umbau von Recover/Move/Mind oder der globalen Navigation.
- Keine Änderung an `constants/colors.ts` (Farben nur lokal, wie beim Connect-Muster).
- Kein Redesign der Plan/Insights/Verlauf-Tabs im Fuel-Pillar, sofern sie in den Screenshots nicht vorkommen (diese behalten das bestehende Fuel-Look-and-Feel, ggf. leicht an neue Akzentfarben angeglichen für Konsistenz innerhalb des Fuel-Bereichs — Executor entscheidet nach bestem Ermessen, Kernprinzip: nur Fuel farbig, alles andere monochrom).

## Steps
1. **Fuel-Akzentfarben-Konstante anlegen** — Neue lokale Konstante nach dem Muster von `connectAccent.ts` mit den Screenshot-Farben (Grün/Orange/Lila + Foto-Overlay-Töne), niemals in `colors.ts` einfügen.
2. **Home-Kalorienkarte redesignen** — Die Fuel-bezogene Karte im Home-Tab (`app/(tabs)/index.tsx`) auf das Layout aus Screenshot 2 umstellen: Foto-Header, Kalorienziel-Text, grüner Fortschrittsring, farbige Makro-Balken, oranger Scan-Button, "Today's Meals"-Liste mit Foto-Thumbnail.
3. **Foto-Scan-Flow redesignen** — Den bestehenden Foto-Logging-Screen (`PhotoFoodLogger.tsx` / zugehöriger Kamera-Screen) auf das Layout aus Screenshot 1 & 3 umstellen: Vollbild-Kamera mit dunklem Overlay, Headline, Scan-Rahmen, Ergebnis-Card mit kcal/Makros, Auslöser-Button.
4. **Konsistenz innerhalb Fuel prüfen** — Restliche Fuel-Tabs (Track/Plan/Insights/Verlauf) auf die neue Akzentfarbe abstimmen, damit der Fuel-Bereich stimmig wirkt, ohne den Rest der App zu berühren.
5. **Verifikation** — Typecheck (`pnpm --filter @workspace/health-coach run typecheck`), Workflow neu starten, Bundle/Screenshots der betroffenen Screens gegen die drei Referenzbilder prüfen (Web-Screenshots von `/twin`-ähnlichen dynamischen Screens sind unzuverlässig — bevorzugt Bundle-Verifikation, wo zutreffend).

## Relevant files
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/components/pillar/FuelDetailScreen.tsx`
- `artifacts/health-coach/components/pillar/FuelFeatures.tsx`
- `artifacts/health-coach/components/PhotoFoodLogger.tsx`
- `artifacts/health-coach/components/BarcodeScanner.tsx`
- `artifacts/health-coach/components/StandardMealsSection.tsx`
- `artifacts/health-coach/constants/connectAccent.ts`
- `artifacts/health-coach/components/ScoreRing.tsx`
- `attached_assets/image_1783269159061.png`
- `attached_assets/image_1783269175294.png`
- `attached_assets/image_1783269184324.png`
