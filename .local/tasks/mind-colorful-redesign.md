# Mind-Screen im Referenz-Design (Farb-Ausnahme)

## What & Why
Der Mind-Pillar-Screen (Hero, Player, Karten) wird 1:1 auf das vom User bereitgestellte Referenzbild (`@assets/image_1783268457334.png`) umgestellt: weiche Pastell-Farbverläufe (Blau/Pink/Lila), abgerundete Glow-Karten, große "Currently Playing"-Player-Karte mit Fortschrittsbalken und Play/Pause. Der User hat sich bewusst entschieden, dass Mind eine **sanktionierte Farb-Ausnahme** vom sonst strikt monochromen FoodLoop-Design wird — analog zur bestehenden Ausnahme bei Connect/Studio-Booking (`connectAccent.ts`) und dem hellblauen Zwilling-Hologramm.

## Done looks like
- Der Mind-Detailscreen sieht optisch wie im Referenzbild aus: pastellige Verlaufskarten (Mood/Mindfulness-Tracks/Mini-Courses-Optik übersetzt auf FoodLoops bestehende Sektionen), abgerundete Ecken, weiche Schatten/Glows.
- Ein "Currently Playing"-Player (analog Atem-/Guided-Protocol-Player) übernimmt die große Kompositionskarte mit Cover-Gradient, Titel, Fortschrittsbalken (mm:ss / mm:ss) und rundem Play/Pause-Button — 1:1 wie im zweiten Referenz-Screen.
- Alle anderen App-Bereiche (Recover/Move/Fuel/Twin/Home/Profil etc.) bleiben unverändert streng schwarz-weiß.
- Die App bleibt voll funktionsfähig: bestehende Mind-Tabs (Track/Einblicke/Verlauf), Check-in, Protokolle, Bibliothek funktionieren weiterhin — nur die visuelle Hülle ändert sich.
- Score-Berechnung, Datenverträge und Navigation bleiben unangetastet — reine Optik-Änderung.

## Out of scope
- Keine Änderung an `lib/scoreEngine.ts`, `lib/pillarEngines.ts` oder sonstigen Score-Verträgen.
- Keine Farbänderung außerhalb von Mind (Recover/Move/Fuel/Twin/Home/Profil/Connect bleiben wie sie sind).
- Keine neuen Audio-/Content-Assets (Sounds wie "Clean water noise") — Player nutzt weiterhin bestehende FoodLoop-Protokolle/Sessions, nur mit neuer Optik.
- Keine Änderung der Mind-Tab-Struktur (Track/Einblicke/Verlauf bleibt wie in `mind-pillar-ia.md` festgelegt).

## Steps
1. **Mind-Farbpalette als Scoped Accent anlegen** — Neue Datei nach Vorbild von `constants/connectAccent.ts` mit den Pastell-Tokens aus dem Referenzbild (Blau/Pink/Lila-Verläufe, weiche Hintergründe, Glow-Farben). Niemals in `constants/colors.ts` einfügen; nur lokal in Mind-Komponenten importieren.

2. **Mind-Hero & Karten im Referenzstil** — `MindDetailScreen.tsx` / `MindFeatures.tsx` Kartenoptik (Hero-Card, Check-in-Karte, Protokoll-/Guided-Protocol-Karten) auf abgerundete Pastell-Verlaufskarten mit weichen Schatten umstellen, analog zur Bildsprache "Your Mood" / "Mindfulness tracks" / "Mini Courses" — Inhalte bleiben FoodLoop-eigen (Check-in, Protokolle, Bibliothek), nur die Kartenhülle wird 1:1 im neuen Look gebaut.

3. **"Currently Playing"-Player-Komponente** — Neue oder erweiterte Player-Karte (aufbauend auf `ProtocolPlayer.tsx` / Atem-Player-Logik) mit großer Cover-Fläche (weicher Verlauf statt Foto), Titel, mm:ss-Fortschrittsbalken und rundem Play/Pause-Button exakt wie im zweiten Referenz-Screenshot. Wird für laufende Mind-Sessions (Atemübung, geführte Meditation) verwendet.

4. **Visuelle Feinabstimmung & Konsistenzprüfung** — Abgleich gegen das Referenzbild (Eckenradien, Abstände, Schriftgewicht, Verlaufsrichtungen), sicherstellen dass `useReducedMotion` weiterhin respektiert wird und dass kein anderer Screen versehentlich mitgefärbt wurde (App-weiter Grep auf neue Accent-Datei).

## Relevant files
- `artifacts/health-coach/components/pillar/MindDetailScreen.tsx`
- `artifacts/health-coach/components/pillar/MindFeatures.tsx`
- `artifacts/health-coach/components/pillar/PillarHeroShell.tsx`
- `artifacts/health-coach/components/pillar/PillarSharedParts.tsx`
- `artifacts/health-coach/components/ProtocolPlayer.tsx`
- `artifacts/health-coach/app/breathwork.tsx`
- `artifacts/health-coach/constants/connectAccent.ts`
- `artifacts/health-coach/constants/colors.ts`
- `attached_assets/image_1783268457334.png`
