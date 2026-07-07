# Share Feature Overhaul

## What & Why
Das Share-Popup (erreichbar z.B. über den Teilen-Button oben rechts im Fuel-Screen) hat zwei kritische Probleme: 1) Die Header-Elemente ("Beitrag teilen"-Titel und X-Schließen-Button) sind zu weit oben und nicht tappbar, weil das Sheet bei langen Inhalten die Safe-Area oben berührt und kein `paddingTop` hat. 2) Der "Beitrag erstellen"-Button postet nur intern ins Community-Feed, generiert aber keine echten Social-Media-Grafiken. Ziel: Header-Fix + Premium Story-Cards (9:16, schwarz, große Typografie à la Referenzbild) die direkt via nativem Share-Sheet geteilt werden können.

## Done looks like
- X-Button und "Beitrag teilen"-Titel im Popup sind immer sichtbar und klickbar (max-height begrenzt das Sheet, kein Safe-Area-Overlap)
- "Beitrag erstellen" (prefilled path) generiert eine hochwertige `PillarShareCard` (oder `ScoreShareCard`) mit react-native-view-shot und öffnet direkt das native Share-Sheet (expo-sharing / Share.share) — kein zusätzlicher Dialog
- Jede Säule (Recover, Move, Fuel, Mind) und der Score haben eine eigene Card-Variante mit großer Zahl als Hero, deutschem Tagline-Text, FoodLoop-Logo oben, Statistiken unten — alles streng monochrom (schwarz/weiß)
- Das Community-Feed-Posting (bestehende Funktion) bleibt erhalten als zweiter Pfad ("In der Community teilen")
- Kein Tipp in colors.ts; alle Card-Tokens sind lokal in der neuen Komponente

## Out of scope
- Instagram / Facebook / Twitter direkte API-Integration (natives Share-Sheet reicht)
- Animierte GIFs oder Videos
- Farbige Karten (streng monochrom)
- Änderungen am Score-Engine oder anderen Pillar-Logiken

## Steps

1. **Modal max-height + Safe-Area Fix in `CreatePostSheet`** — Füge `maxHeight: screenHeight * 0.88` und `paddingTop: Math.max(insets.top, 8)` (nur wenn das Sheet diese Höhe tatsächlich erreicht) zum Sheet-Container hinzu; alternativ: Setze `maxHeight` fix (z.B. 88% der Bildschirmhöhe), damit der Header nie hinter Notch/Status-Bar verschwindet. Stelle sicher dass der X-Pressable einen `hitSlop` von mindestens 12 hat.

2. **Neue `SocialShareCard`-Komponente erstellen** — Eine neue Datei `components/SocialShareCard.tsx` mit fixer 9:16-Ratio (z.B. 360×640 px), schwarz, streng monochrom. Layout: FoodLoop-Logo + Pillar-Label oben; riesige Zahl (Score/Metrik) als Hero; ein bis zwei Zeilen German Tagline-Text (deterministisch aus Wert-Schwellen, z.B. "bewusste Entscheidungen." / "Nicht perfekt. Aber konsequent."); Stats-Zeile unten; "foodloop.life" Wasserzeichen. Varianten: `pillar: PillarKey | "score"` + die zu rendernden Stats. Keine Farben außer schwarz/weiß. `collapsable={false}` für View-Shot.

3. **Share-Flow in `CreatePostSheet` erweitern** — Beim Drücken von "Beitrag erstellen" (prefilled path): rendere `SocialShareCard` off-screen (via `ref` + absolutem View mit `opacity: 0, position: absolute`), capture mit `captureRef` aus `react-native-view-shot`, dann `Sharing.shareAsync(uri)` (expo-sharing). Fallback auf `Share.share({ message: textFallback })` wenn Sharing nicht verfügbar (Web). Zeige einen kurzen Lade-Indikator während des Captures. Den bestehenden Community-Post-Pfad als separate Aktion "In der Community teilen" beibehalten.

4. **Payload für alle Pillar-Varianten sicherstellen** — `buildPillarSharePayload` in `lib/shareStats.ts` hat bereits alle Daten; ergänze ein `heroValue`-Feld (die Hauptzahl für die Card-Hero), `tagline` (deterministischer Text auf Basis Score-Band) und `pillarLabel` (ERNÄHRUNG / BEWEGUNG / ERHOLUNG / MENTAL). Füge entsprechend ein `buildShareCardPayload`-Utility hinzu das `SocialShareCard`-Props zusammenstellt.

5. **Integration in FuelDetailScreen + pillar/[key].tsx** — Beide Share-Buttons öffnen weiterhin `CreatePostSheet`; das Sheet nutzt jetzt den neuen Flow. Stelle sicher dass `prefilledStats` + `prefilledCaption` + ein neues `prefilledHeroValue`-Prop korrekt übergeben werden.

6. **Typecheck & Bundle-Verifikation** — `pnpm --filter @workspace/health-coach run typecheck` sauber; Expo-Workflow neu starten.

## Relevant files
- `artifacts/health-coach/components/connect/CreatePostSheet.tsx`
- `artifacts/health-coach/components/ShareCardView.tsx`
- `artifacts/health-coach/lib/shareStats.ts`
- `artifacts/health-coach/lib/shareCard.ts`
- `artifacts/health-coach/components/pillar/FuelDetailScreen.tsx`
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/components/Logo.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/hooks/useColors.ts`
