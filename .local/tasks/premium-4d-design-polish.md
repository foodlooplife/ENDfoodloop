# Premium 4D Design- & Motion-Politur

## What & Why
FoodLoop soll sich wie ein futuristisches „Health Command Center" / Premium Health OS anfühlen — hochwertiger, räumlicher, lebendiger und „viral-tauglich". Dies ist ausschließlich eine **visuelle und Motion-Aufwertung** der bestehenden App. Funktionen, Screens, Navigation, Datenlogik und Texte bleiben exakt wie sie sind.

**Harte Rahmenbedingungen (nicht verhandelbar):**
- **Strikt schwarz-weiß / monochrom — keinerlei Farben/Hues.** Tiefe und „Premium" entstehen NUR über Graustufen-Schatten, Glas/Blur, dezenten Graustufen-Glow, Layering, Typografie und Motion. KEINE grünen/Lime-Akzente, KEINE farbigen Glows (das Briefing nennt Grün/Lime — das wird hier bewusst ignoriert).
- **Light-only.** Keine dunklen Premium-Flächen als neue globale Identität; `useColors()` bleibt Light. (Bestehende, bereits vorhandene invertierte/dunkle Einzelflächen wie die Check-in-CTA bleiben unverändert.)
- **Keine Logik-, Score-, Navigations-, Text- oder Strukturänderung.** Nur Darstellung & Motion. Keine neuen Features, keine entfernten Features.
- **Performance zuerst:** Reanimated mit nativem Treiber, keine ruckelnden/schweren Effekte, `useReducedMotion` respektieren wo sinnvoll.

## Done looks like
- Karten wirken räumlich und hochwertiger: weichere, tiefere Graustufen-Schatten, bessere Radien/Abstände/Layering, dezente Glas-/Lichtkanten — Inhalt identisch.
- Eleganter Lade-/Eintritts-Eindruck: Header fährt weich ein, Score baut sich animiert auf, Cards erscheinen gestaffelt, Icons/Buttons mit sanftem Fade/Scale; Listen mit Premium-Skeletons statt hartem Pop-in.
- Der Biological Score wirkt noch stärker als zentrales Element: hochwertiger Ring mit Tiefe/Glow (in Graustufen), sanftes Pulsieren, animiertes Hochzählen, elegantes Erscheinen — **gleiche Score-Logik**.
- Micro-Interactions überall: Press-Scale/leichtes Kippen auf Cards & Buttons, weiche Tab-Wechsel, flüssig füllende Fortschrittsbalken, sanft pulsierende Statuspunkte, kurzer Glow auf Success-/Share-Feedback.
- Weichere Screen-Übergänge (Fade/Scale/dezente Parallax) ohne Navigationsänderung.
- Pillar-Darstellung (Recover/Move/Fuel/Mind) schöner: Mini-Ringe/animierte Pillar-Cards, sanfte Linienanimation, Tiefe — gleiche Werte.
- AI-Coach-Card wirkt wie eine Premium-Entscheidungskarte (Tiefe, sanfte Text-Animation, klar hervorgehobene Actions) — gleicher Inhalt/Funktion.
- Bestehende Share-/Social-Ansichten visuell hochwertiger (klare Typo, sauberer 9:16-Look, dezente Motion/Glow) — keine neuen Share-Funktionen.
- Typografie-Hierarchie premium: stärkere Headlines, klarere Größenstufen, mehr Weißraum, bessere Lesbarkeit — Texte inhaltlich unverändert.
- Die App fühlt sich spürbar hochwertiger an und bleibt auf dem iPhone flüssig; `pnpm --filter @workspace/health-coach run typecheck` bleibt grün.

## Out of scope
- Jegliche neue Funktion, neuer Screen, neuer Hauptbereich, neue Daten oder Dummy-Funktion.
- Änderungen an Score-/Datenlogik, Navigation, User-Flows oder Textinhalten.
- Farbe jeder Art (Grün/Lime/Hues), dunkle Mode-/Theme-Umstellung, neue dunkle Standardflächen.
- Alle bereits separat geplanten Feature-Aufgaben (Move/Fuel/Recover/Mind-Ausbau, Shop, Connect-Merge etc.).

## Steps
1. **Design-Token-Politur (monochrom, nicht-invasiv)** — In der bestehenden Palette nur die Tiefen-/Oberflächen-Primitive verfeinern (Graustufen-Schatten-Stufen, Glas-/Alpha-Overlays, Lichtkanten, Radien-/Spacing-Skala, Typo-Hierarchie) als wiederverwendbare Werte, ohne neue Farben einzuführen. Sicherstellen, dass alles über `useColors()`/`ui.tsx` zentral abrufbar bleibt.

2. **Karten- & UI-Primitive aufwerten** — `ui.tsx` (Card, Badge, ProgressBar, Buttons) und `PillarCard`/`DriverCard`/`ActionCard` mit tieferen weichen Graustufen-Schatten, besserem Layering, dezenten Glas-/Lichtkanten und einheitlichem Press-Scale/Kipp-Feedback. Fortschrittsbalken füllen flüssig, Statuspunkte pulsieren dezent. Inhalt/Props unverändert.

3. **Score-Ring veredeln** — `ScoreRing` mit mehr räumlicher Tiefe und Graustufen-Glow, elegantem Aufbau beim Erscheinen, beibehaltenem animiertem Hochzählen und sanftem Puls. Keine Score-Mathematik anfassen.

4. **Eintritts- & Lade-Choreografie** — Gestaffelte Entry-Animationen (Header-Slide, Score-Aufbau, Cards nacheinander, Icon/Button Fade/Scale) konsistent über die Screens; Premium-Graustufen-Skeletons für Listen/Inhalte beim Laden statt hartem Pop-in. Reduced-Motion respektieren.

5. **Micro-Interactions & Screen-Transitions** — Weiche Tab-Wechsel und dezente Fade/Scale/Parallax-Übergänge (ohne Navigation/Routes zu ändern), Premium-Feedback (kurzer Graustufen-Glow) auf Action-/Share-Buttons und Success-Zustände, durchgehend native/performante Reanimated-Treiber.

6. **Pillar-, Coach- & Share-Darstellung** — Pillar-Visualisierungen (Mini-Ringe/Linien/Tiefe) verschönern bei identischen Werten; AI-Coach-Card als Premium-Entscheidungskarte (Tiefe, sanfte Text-Reveal, klare Action-Hervorhebung); bestehende Share-Ansichten visuell auf sauberen 9:16-Premium-Look heben. Funktion/Inhalt überall unverändert.

7. **Verifikation** — `pnpm --filter @workspace/health-coach run typecheck` muss grün sein; App via Workflow `artifacts/health-coach: expo` neu starten und visuell prüfen, dass alle bestehenden Flows, Texte und Navigation unverändert funktionieren und die App flüssig bleibt.

## Relevant files
- `artifacts/health-coach/components/ui.tsx`
- `artifacts/health-coach/components/ScoreRing.tsx`
- `artifacts/health-coach/components/LaunchSequence.tsx`
- `artifacts/health-coach/components/HealthGraphConstellation.tsx`
- `artifacts/health-coach/components/PillarCard.tsx`
- `artifacts/health-coach/components/DriverCard.tsx`
- `artifacts/health-coach/components/ActionCard.tsx`
- `artifacts/health-coach/components/PlanTimeline.tsx`
- `artifacts/health-coach/components/ScoreTrend.tsx`
- `artifacts/health-coach/components/pillars/parts.tsx`
- `artifacts/health-coach/components/connect/parts.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/app/(tabs)/pillars.tsx`
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/app/score-detail.tsx`
- `artifacts/health-coach/app/pillar/[key].tsx`
