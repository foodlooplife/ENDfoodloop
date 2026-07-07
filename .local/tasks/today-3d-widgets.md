# Today-Bildschirm: 3D-Score + anpassbare Widgets

## What & Why
Den gesamten Today-Tab (Startbildschirm) neu aufbauen: ein neues cinematic 3D-Score-Erlebnis für den Biological Score ersetzt die bestehende Liquid-Orb, und darunter ein Widget-Board, das der Nutzer selbst konfigurieren kann (Reihenfolge, Sichtbarkeit). Das Ziel ist ein echter "Home Screen"-Moment — wie bei einer Premium-Health-App, die auf dem iPhone-Sperrbildschirm starten könnte.

## Done looks like
- **3D Biological Score**: Eine neue `ScoreOrb3D`-Komponente (Reanimated 4 + react-native-svg, kein Skia/Three.js) zeigt den Score als cinematic 3D-Objekt. Die Kugel hat eine perspektivische Tiefe durch gestaffelte SVG-Ellipsen, ein realistisches Glanzlicht (specular highlight), Tiefenschatten und eine Ambient-Occlusion-Andeutung am Rand. Die Flüssigkeit im Inneren zeigt eine 3D-gewölbte Oberfläche statt einer flachen Welle. Ein kontinuierlicher "Breathe"-Puls (Skala + Glow) macht die Kugel lebendig. Score-Zahl zählt per Worklet hoch. Die öffentliche API bleibt identisch mit `ScoreRing` (`score`, `category`, `pillars`), damit alle anderen Screens unverändert bleiben.
- **Widget-Board**: Unterhalb des Score-Heroes erscheint ein editierbares Widget-Grid. Im Normalmodus sieht der Nutzer seine gewählten Widgets in festgelegter Reihenfolge. Ein "Bearbeiten"-Button (erscheint oben rechts) aktiviert den Edit-Modus: Widgets bekommen ein Drag-Handle (Reanimated) und ein ×-Schließen-Icon; der Nutzer kann Reihenfolge per Long-Press-Drag ändern und Widgets ein- oder ausblenden. Unten im Edit-Modus gibt es eine Bibliothek der ausgeblendeten Widgets zum Reaktivieren. Änderungen werden per `AsyncStorage` in `FoodLoopContext` persistiert.
- **Widget-Bibliothek** (alle 8 Widgets sind standardmäßig aktiv, in dieser Reihenfolge):
  1. **NBA** — Next-Best-Action-Karte (die wichtigste Empfehlung des Tages)
  2. **Pillars** — 2×2-Pillar-Grid (Recover / Move / Fuel / Mind)
  3. **Coach** — AI-Coach-Karte mit Sprechen + Chat CTAs
  4. **Timeline** — Tagesablauf-Liste (heutige Schedule-Rows aus `buildDailyOperatingPlan`)
  5. **Score-Verlauf** — 7/30/90-Trend-Chart (`ScoreTrend`)
  6. **Tagesplan** — Tagesziel + Last-Direktive + Pillar-Empfehlungszeilen (komprimierter `OperatingPlan`)
  7. **Rewards** — Punkte-Balance + nächster erreichbarer Reward
  8. **Gesundheitsgraph** — `HealthGraphConstellation`-Karte
  - Konditionelle Widgets (Autopilot, Travel, Rehab, Payment-Alert) erscheinen immer an der richtigen Position, wenn aktiv, und sind nicht aus der Bibliothek entfernbar.
- **Animierter Entry**: Beim Öffnen des Tabs fährt der Score-Orb von klein (scale 0.4, Opacity 0) auf 1.0 mit einem federnden Reanimated-Spring ein; darunter tauchen Widgets gestaffelt per `FadeInUp` auf (12 ms Versatz pro Widget).
- **Reduce-Motion-Pfad**: Alle Animationen respektieren `useReducedMotion` (statische Darstellung ohne Pulse/Spring/Bubble).
- **Typecheck** bleibt grün (`pnpm run typecheck`), keine neuen TypeScript-Fehler.

## Out of scope
- Echter 3D-Renderer (Three.js, Expo GL, Skia) — alles bleibt SVG + Reanimated.
- Drag-and-Drop mit systemweitem Haptic-Feedback jenseits von `tapFeedback`.
- Mehr als 8 Standard-Widgets in dieser Phase.
- Änderungen an anderen Tabs oder Pillar-Screens.
- Dark-Mode (die App ist Light-only).

## Steps

1. **`ScoreOrb3D`-Komponente erstellen** — Neue Datei `components/ScoreOrb3D.tsx`. SVG-Schichtaufbau: äußerer Ambient-Glow (RadialGradient), Hauptkugel (Kreis mit radialem Verlauf für 3D-Tiefe, dunkel oben-links → hellgrau unten-rechts), 3D-gewölbte Flüssigkeitsoberfläche (Bézier-Kurve statt flacher Welle, animiert per Reanimated-Worklet), Specular-Highlight-Ellipse (oben-links, halbtransparent weiß), Tiefenschatten-Ellipse unter der Kugel. Score-Zahl als Two-Tone-SVG-ClipPath (Tinte oben, Weiß unten am Liquid-Level). `useId` für alle Defs-IDs. Gleiche public API wie `ScoreRing`. Reduce-Motion-Pfad: alle `withRepeat`/Spring-Animationen entfallen, statische Darstellung.

2. **Bestehenden `ScoreRing` auf Today ersetzen** — In `app/(tabs)/index.tsx` den Hero-Bereich austauschen: `ScoreRing` → `ScoreOrb3D`, den Spring-Entry-Effekt (scale 0.4→1.0) hinzufügen. Alle anderen Screens, die `ScoreRing` importieren (`app/score-detail.tsx`, `components/PillarCard.tsx` etc.), bleiben unverändert.

3. **Widget-State im Context anlegen** — In `context/FoodLoopContext.tsx` einen neuen State-Slice `widgetConfig: { ids: WidgetId[]; hidden: Set<WidgetId> }` hinzufügen (Typ in `lib/types.ts`). Default-Reihenfolge = die 8 Standard-Widgets. `AsyncStorage`-Key `@foodloop/widgets`. Aktionen `reorderWidgets(ids)` und `toggleWidget(id)`.

4. **Widget-Renderer + Edit-Modus bauen** — Neue Komponente `components/WidgetBoard.tsx`: rendert die Liste der aktiven Widgets in ihrer gespeicherten Reihenfolge. Jedes Widget ist in einem `WidgetSlot` verpackt (Card-Container, gemeinsame Enter-Animation). Im Edit-Modus erscheint oben im Slot ein Drag-Handle-Icon und ein ×-Button. Long-Press aktiviert den Drag-Modus (Reanimated `useSharedValue` für Y-Offset, `GestureDetector` Pan-Gesture zum Umsortieren). Am Ende des Edit-Modus-Scrolls: Bibliothek der versteckten Widgets als Zeilen mit +-Button.

5. **Alle 8 Widget-Komponenten extrahieren/verfassen** — Jeden der 8 Inhaltsblöcke als eigenständige, schlanke Komponente in `components/widgets/` ablegen (z.B. `NBAWidget.tsx`, `PillarsWidget.tsx`, `CoachWidget.tsx`, `TimelineWidget.tsx`, `TrendWidget.tsx`, `DailyPlanWidget.tsx`, `RewardsWidget.tsx`, `HealthGraphWidget.tsx`). Inhalt wird 1:1 aus dem bestehenden `index.tsx` extrahiert — kein neuer Business-Logic-Code. Konditionelle Widgets (Autopilot etc.) bleiben fest im Layout verankert außerhalb des Boards.

6. **Today-Screen zusammenbauen** — `app/(tabs)/index.tsx` wird auf die neue Struktur umgebaut: Header → `ScoreOrb3D`-Hero → konditionelle System-Widgets → `<WidgetBoard />`. "Bearbeiten"-Knopf oben rechts im Header schaltet Edit-Modus um. Gestaffelter Widget-Entry (FadeInUp mit 12 ms Versatz per Index).

7. **Typecheck + manueller Smoke-Test** — `pnpm run typecheck` muss grün bleiben. Kurzer Smoke-Test: Score-Zahl stimmt mit der aus anderen Screens überein, Widget-Reihenfolge überlebt App-Neustart, konditionelle Widgets erscheinen weiterhin korrekt.

## Relevant files
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/components/ScoreRing.tsx`
- `artifacts/health-coach/components/OperatingPlan.tsx`
- `artifacts/health-coach/components/HealthGraphConstellation.tsx`
- `artifacts/health-coach/components/ScoreTrend.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/hooks/useColors.ts`
- `artifacts/health-coach/lib/dailyPlan.ts`
- `artifacts/health-coach/lib/rewardsEngine.ts`
