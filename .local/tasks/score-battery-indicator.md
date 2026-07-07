# Akku-Anzeige für Biological Score

## What & Why
Auf dem Today/Home-Screen wird der Biological Score aktuell als große Zahl (`48px`, „NN /100") in der FoodLoop-Score-Karte dargestellt. Statt der reinen Zahl soll eine Akku-Anzeige („Batterie-Look" wie ein Handy-Akku) den Score visualisieren — der Füllstand entspricht dem Score (0–100 %). Das macht den Score auf einen Blick erfassbar und passt zur ruhigen, premium Apple-Ästhetik.

## Done looks like
- In der Score-Karte auf dem Home-Screen ersetzt eine horizontale Akku-Grafik die große Score-Zahl.
- Der Füllstand des Akkus entspricht dem Score (z. B. Score 72 → Akku zu 72 % gefüllt), inkl. der typischen Akku-Silhouette mit kleinem „Plus-Pol"/Nippel an der rechten Seite.
- Die Score-Zahl bleibt weiterhin ablesbar (z. B. als Beschriftung im oder neben dem Akku), damit der genaue Wert nicht verloren geht.
- Die Anzeige ist streng monochrom (schwarz/weiß, nur `colors.ts`-Graustufen) — keine Farbtöne, insbesondere kein Rot/Grün/Gelb für „niedrig/hoch".
- Die bestehenden Sonderzustände bleiben korrekt:
  - `pendingProviderSwitch` → neutraler Platzhalter (leerer/ausgegrauter Akku statt irreführend niedrigem Füllstand).
  - Lade-/Shimmer-Zustand und der Fehler-/Status-Text darunter funktionieren unverändert.
- Die Füll-Animation respektiert `useReducedMotion` (kein Spring/Repeat bei reduzierter Bewegung, sondern statischer Füllstand).
- Der übrige Aufbau der Karte (Pillar-Bars, Status-Label, Share/Chevron, Accordion) bleibt unverändert.

## Out of scope
- Änderungen an der Score-Berechnung (`scoreEngine` / Server-Score) — nur die Visualisierung ändert sich.
- Akku-Anzeigen an anderen Stellen (Zwilling, Säulen-Screens, Wrapped etc.).
- Farbige Zustandskodierung des Akkus.

## Steps
1. **Akku-Komponente bauen** — Eine wiederverwendbare, monochrome Akku-Anzeige (bevorzugt `react-native-svg`) erstellen: Gehäuse-Umriss + Pluspol rechts + Füllbalken proportional zum Score. SVG-Defs-/Gradient-IDs (falls verwendet) per `useId` instanz-eindeutig halten. Füllstand animiert einfahren, `useReducedMotion` beachten.
2. **In die Score-Karte einsetzen** — Im Home-Screen die bestehende `scoreNumRow`/`scoreNum`-Zahl durch die Akku-Komponente ersetzen; genauen Score-Wert weiterhin sichtbar beschriften. Sonderzustand `pendingProviderSwitch` auf einen neutralen/leeren Akku abbilden; Shimmer-Opacity und den darunterliegenden Fehler-/Status-Bereich beibehalten.
3. **Verifizieren** — App-Typecheck (`pnpm --filter @workspace/health-coach run typecheck`) und Bundle prüfen (Screenshots von Home sind wegen der LaunchSequence unzuverlässig → per Typecheck + sauberem Bundle verifizieren).

## Relevant files
- `artifacts/health-coach/app/(tabs)/index.tsx:570-612`
- `artifacts/health-coach/app/(tabs)/index.tsx:1404-1425`
- `artifacts/health-coach/hooks/useColors.ts`
- `artifacts/health-coach/constants/colors.ts`
