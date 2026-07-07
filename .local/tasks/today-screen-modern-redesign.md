# Today Screen modernes Redesign

## What & Why
Der Today-Screen (`app/(tabs)/index.tsx`) ist der tägliche Einstiegspunkt der App, wirkt aber aktuell wie ein flacher Stapel gleich gewichteter Karten statt eines geführten, modernen Premium-Screens. Ziel: eine klare visuelle Hierarchie (Score als Hero → eine fokussierte Handlungsempfehlung → Tagesplan → Quick Actions → gebündelte Sekundär-Insights → Discovery) im Stil von Apple/WHOOP, streng monochrom, ohne neue Funktionen oder Score-Logik-Änderungen.

## Done looks like
- Der Score ist der eindeutige visuelle Star oben im Screen (großer Ring/Battery, große Zahl, ein Klartext-Insight-Satz statt Rohdaten).
- Es gibt genau eine prominente "Fokus"-Karte für die aktuell limitierende Säule mit einer klaren Handlung.
- Cross-Pillar-Signale, Bio-Age-Teaser und Twin-Status sind zu einer ruhigen, gleich-großen 2-spaltigen Card-Grid-Sektion gebündelt statt einzelner Vollbreite-Blöcke.
- Rehab-Card (falls aktiv), Active-Challenge und Connect-Promo erscheinen als kleinere, gleich große Cards in einem Discovery-Grid statt als Stapel von Vollbreite-Karten.
- Tagesplan-Fortschritt ist ein dünner Balken statt Text-Badge; erledigte Items sind gedimmt (kein Strike-through).
- Quick-Loop-Icons sind einheitlich groß (56px Kreis) und visuell konsistent.
- Die dunkle Floating-Coach-Karte bleibt der einzige hochkontrastige ("Ink") Akzent im Screen, etwas schlanker.
- Score-Ring füllt sich beim Laden animiert, Zahl zählt hoch; Plan-Item-Häkchen hat eine sanfte Animation; Sekundär-Cards faden gestaffelt beim Scroll ein — alles respektiert `useReducedMotion`.
- App bleibt streng monochrom (keine neuen Farben, keine Änderung an `constants/colors.ts`), alle bestehenden Daten/Funktionen (Score, Plan, Quick Loop, Coach, Rehab, Challenge, Connect) funktionieren unverändert weiter.

## Out of scope
- Keine Änderung der Score-Berechnung, Pillar-Engines oder Empfehlungslogik (`scoreEngine.ts`, `pillarEngines.ts`, `dailyPlan.ts` bleiben unangetastet).
- Kein Redesign anderer Tabs/Screens (Twin, Pillar-Detailscreens, Coach, Profile, Connect) — nur der Today-Screen selbst.
- Keine neuen Farbausnahmen (Fuel/Mind/Connect-Booking-Ausnahmen bleiben wie sie sind, sofern sie auf Today auftauchen).
- Keine neuen Animationsbibliotheken (nur Reanimated/SVG/Gradient/Blur, wie im Projekt vorgeschrieben).
- Keine Änderung an `CoreNavBar` selbst.

## Steps
1. **Hero-Score-Zone neu aufbauen** — Score-Ring/Battery, große Zahl, Klartext-Insight-Satz statt Rohdaten-Badges, kompakte 4er-Segment-Bar-Reihe für die Säulen-Vorschau, mit Lade-Animation (Fill + Count-up).
2. **Fokus-Action-Karte extrahieren** — die bisherige "Limiting Pillar"-Inline-Sektion in eine eigenständige, prominente Karte mit Wasserzeichen-Icon und einem klaren Primary-Button umbauen.
3. **Tagesplan-Optik verfeinern** — Fortschrittsbalken statt Text-Badge, gedimmte statt durchgestrichene erledigte Items, sanfte Check-Animation mit Haptik.
4. **Sekundär-Insights bündeln** — Cross-Pillar-Signale, Bio-Age-Teaser und Twin-Status in eine gemeinsame 2-spaltige Grid-Sektion mit gleich hohen Mini-Cards zusammenführen.
5. **Discovery-Grid für Rehab/Challenge/Connect** — die drei bestehenden Vollbreite-Promo-Karten (Rehab-Quick-Log, Active Challenge, Connect) in kleinere, gleich große Grid-Cards umwandeln, Rehab-Card bleibt bedingt sichtbar wie bisher.
6. **Quick Loop & Header verschlanken** — Icon-Größen/-Stil vereinheitlichen, Header-Vertical-Padding reduzieren, Floating-Coach-Card schlanker gestalten.
7. **Verifikation** — Typecheck (`pnpm --filter @workspace/health-coach run typecheck`), Expo-Workflow neu starten, Bundle-Verifikation statt Web-Screenshots (bekannte LaunchSequence-Blank-Screen-Problematik bei Web-Reloads).

## Relevant files
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/components/BatteryGauge.tsx`
- `artifacts/health-coach/components/CrossPillarSignalsCard.tsx`
- `artifacts/health-coach/components/CoreNavBar.tsx`
- `artifacts/health-coach/components/CoachMark.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/hooks/useColors.ts`
