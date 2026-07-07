# Durchgängiges Guidance-System

## What & Why
FoodLoop ist tief und feature-reich, aber nach dem Onboarding (das nur Daten sammelt) landet ein neuer Nutzer ohne Führung in einer komplexen App. Erklärungen existieren, sind aber hinter Tippen versteckt („Warum dieser Score?", „Coach fragen") — niemand weiß, dass es sie gibt. Es fehlt eine zusammenhängende Schicht, die (a) beim ersten Mal kurz erklärt, was ein Screen tut, (b) Fachbegriffe überall einheitlich erklärbar macht, (c) sich merkt, was schon gezeigt wurde, und (d) leere Screens in Startmomente verwandelt. Ziel: bessere Verständlichkeit und Auffindbarkeit, ohne den ruhigen, streng monochromen Apple-Look zu stören.

## Done looks like
- Beim ersten Besuch jedes Tabs (Today, Twin, Pillars, Coach, Connect/Discover, Loop, Profile) erscheint ein kurzer Spotlight/Coach-Mark in 1–2 Sätzen, der erklärt, wozu der Screen da ist. Er lässt sich wegtippen und kommt danach nie wieder.
- An Fachbegriffen und Kennzahlen (z. B. HRV, Baseline, Limiting Pillar, Biological Score vs. Life Score, z-Score-Normalisierung, Recover/Move/Fuel/Mind) steht ein einheitliches, dezentes Info-Icon (ⓘ). Tippen öffnet ein kurzes Erklär-Sheet, dessen Texte aus EINEM zentralen Glossar stammen.
- Die App merkt sich pro Nutzer, welche Tour-Schritte und Tipps bereits gesehen wurden, und zeigt sie genau einmal. Neue Tipps in späteren Versionen erscheinen auch für Bestandsnutzer (Merge über die Defaults, kein „alles-oder-nichts").
- Jeder leere Screen erklärt aktiv „so fängst du hier an" mit einer klaren nächsten Aktion, statt nur „nichts vorhanden" zu zeigen.
- Direkt nach dem Onboarding läuft ein kurzes Mini-Recap am echten ersten Score: „so liest du deinen Score" (Gesamtscore, Säulen, limitierende Säule, wo du mehr erfährst). Auch dieses Recap erscheint nur einmal.
- Alles respektiert `useReducedMotion`, bleibt streng schwarz-weiß (keine neuen Farbtöne in `colors.ts`), und ändert NICHTS an der Score-Berechnung — Guidance erklärt nur.

## Out of scope
- Keine Änderung an `lib/scoreEngine.ts` / `@workspace/score-engine` oder der Score-/Life-Score-Logik. Guidance erklärt, berechnet nie neu.
- Keine neue Backend-/Server-Route nötig; Persistenz läuft lokal über AsyncStorage wie der restliche App-State.
- Kein Umbau der bestehenden „Warum dieser Score?"-Sektion oder des Coaches — sie werden nur über das Glossar/Info-Icons besser auffindbar gemacht, nicht ersetzt.
- Keine neuen Farbtöne, kein Dark Mode, kein Skia/Three.js.
- Keine Canvas-/Mockup-Arbeit.

## Steps
1. **Glossar als Source of Truth** — Ein zentrales Glossar-Modul anlegen, das jeden erklärbaren Begriff/Tipp mit stabiler id, Titel und kurzem Erklärtext (Deutsch) hält. Quelle für Info-Sheets, Coach-Marks und das Mini-Recap, damit Texte nicht über die App verstreut sind.
2. **Guidance-Persistenz mit Merge** — Im zentralen Context einen `seenGuidance`-State (gesehene Tour-Schritte/Tipps/Recap nach id) ergänzen, der wie der übrige State über AsyncStorage hydratisiert und persistiert wird. Beim Hydrate über die Defaults mergen (analog zur bestehenden Consent-Hydrate-Logik), damit neue Tipps Bestandsnutzer noch erreichen und Gesehenes nie doppelt erscheint.
3. **Wiederverwendbares Info-Icon + Erklär-Sheet** — Eine einheitliche, dezente ⓘ-Affordance plus Bottom-Sheet-Komponente bauen, die einen Glossar-Eintrag per id anzeigt. Monochrom, mit Haptik, `useReducedMotion`-konform. An den wichtigsten Begriffen einsetzen (Today-Scorecard, Pillars-Übersicht, Score-Detail, Säulen-Detailscreens, Treiberkarten).
4. **Geführte Ersttour (Coach Marks) pro Tab** — Eine leichte Spotlight-/Callout-Mechanik, die beim ersten Besuch eines Tabs den passenden Glossar-/Tour-Schritt zeigt, sich wegtippen lässt und über `seenGuidance` als gesehen markiert. Pro Tab ein kurzer Schritt; kein mehrseitiger erzwungener Wizard.
5. **Empty States als Startmomente** — Die bestehenden EmptyState-Aufrufe so anreichern, dass sie eine klare nächste Aktion und einen kurzen Erklärsatz bieten (z. B. Community, Feed, Tracking-Listen). Den bestehenden `EmptyState`-Baustein nutzen/erweitern, keinen Parallel-Stil einführen.
6. **Mini-Recap nach Onboarding** — Nach Abschluss des Onboardings einmalig ein kurzes Recap am echten ersten Score zeigen (Gesamtscore → Säulen → limitierende Säule → wo es weitergeht), gesteuert über `seenGuidance`. Verweist auf „Warum dieser Score?" und den Coach.
7. **Reset-Hook im Profil** — Eine kleine Option (z. B. in Profil/Einstellungen), um die Touren/Tipps zurückzusetzen, damit Nutzer die Einführung erneut sehen können; setzt `seenGuidance` zurück.
8. **Verifikation** — App-Typecheck grün; bei neuen Routen/Screens vorher den Expo-Workflow neu starten (typed routes). Verhalten manuell gegen die Erst-/Zweitnutzung prüfen (Tour einmalig, Merge funktioniert).

## Relevant files
- `artifacts/health-coach/context/FoodLoopContext.tsx:1003-1170`
- `artifacts/health-coach/lib/syncStorageKey.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/components/ui.tsx:433-523`
- `artifacts/health-coach/components/StatusToast.tsx`
- `artifacts/health-coach/components/DriverCard.tsx`
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/(tabs)/twin.tsx`
- `artifacts/health-coach/app/(tabs)/pillars.tsx`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/app/score-detail.tsx`
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/app/onboarding.tsx`
