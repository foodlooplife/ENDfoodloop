# FoodLoop App — Komplettes UX-Redesign

## What & Why
Die FoodLoop App wirkt aktuell zu überladen und komplex für normale Nutzer. Das Redesign vereinfacht die gesamte App radikal nach dem Prinzip "Less complexity. More clarity. One clear next step." — exakt wie in den drei Canvas-Mockups (Home Screen, Loop Screen, Coach Screen) spezifiziert und mit dem beigefügten 30-Punkte-Spec umgesetzt.

## Done looks like
- **Bottom Navigation** hat genau 5 Tabs: Home · Loop · Connect · Coach · Profil (kein Fuel/Move/Recover/Mind als eigene Tabs)
- **Home Screen** zeigt: Begrüßung + Status-Satz, großes Biological-Score-Hero-Card (schwarz, Score + Status-Badge + Orb-Hint + primärer CTA „Tagesplan starten"), „Heute Fokus"-Karte, max. 3 „Nächste Schritte"-Actions (Fuel/Move/Recover je eine Zeile), kleine Coach-Karte unten — exakt wie der Canvas-Mockup `HomeScreen.tsx`
- **Loop Screen** zeigt die 4 Pillar-Cards (Recover/Move/Fuel/Mind), der schwächste Pillar ist schwarz hervorgehoben mit „Fokus heute"-Badge, jede Karte hat Score + Progress-Bar + ein-Satz-Insight + kontextuellen Action-Button — exakt wie `LoopScreen.tsx`
- **Coach Screen** hat pinned Daily-Summary-Card oben, Chat-Interface mit schwarzen User-Bubbles + grauen Coach-Bubbles, Smart-Chips (Warum Zone 2? / Plan anpassen), Quick-Suggestions-Liste, Input-Bar unten — exakt wie `CoachScreen.tsx`
- **Pillar-Detailscreens** (erreichbar aus Loop) folgen dem Muster Status → Bedeutung → Next Action → Details (Progressive Disclosure: Details erst nach „Mehr anzeigen"-Tap)
- **Quick-Add-FAB** (schwarzer runder Button „+") öffnet ein Bottom-Sheet mit: Mahlzeit loggen · Workout starten · Check-in · Coach fragen · Wasser · Schlafnotiz
- Alle Texte sind vereinfacht: keine technischen Fachbegriffe auf der Hauptansicht, menschliche Sprache ("Dein Körper ist heute leicht untererholt." statt "Cross-domain recovery correlation indicates...")
- Maximal 5 Karten pro Screen, maximal 1 primärer Button, Details immer hinter „Mehr anzeigen" versteckt
- Die gesamte Businesslogik (Score Engine, pillarEngines, Coach-LLM, etc.) bleibt unverändert — nur die Präsentation ändert sich

## Out of scope
- Keine Änderungen an `lib/scoreEngine.ts`, `lib/pillarEngines.ts`, `lib/coach.ts` oder anderen Engine-Dateien
- Kein Redesign des Partner-Dashboards (`artifacts/partner-dashboards`)
- Kein Redesign des API-Servers
- Kein Onboarding-Redesign (bleibt wie es ist)
- Keine neuen Features — nur UX-Vereinfachung bestehender Screens
- Keine Dark-Mode-Variante

## Steps

1. **Bottom Navigation umbauen** — `app/(tabs)/_layout.tsx` auf 5 Tabs reduzieren: Home (`index`), Loop (`loop` → aktuell `pillars`), Connect (`discover`), Coach (`coach`), Profil (`profile`). Tab-Icons und Labels entsprechend anpassen. Die bisherige `pillars`-Route bleibt als Loop-Tab erhalten, `community`-Tab entfällt aus der Navigation (Content wandert in Connect). Bestehende Route-Dateien bleiben erhalten, nur die Tab-Bar-Konfiguration ändert sich.

2. **Home Screen neu aufbauen** — `app/(tabs)/index.tsx` nach dem Canvas-Mockup `HomeScreen.tsx` umschreiben: Begrüßungszeile + Status-Satz aus `dailyPlan`, großes schwarzes Score-Hero-Card (Score-Zahl + Kategorie-Badge + Pillar-Hinweis + CTA „Tagesplan starten" → `/coach`), „Heute Fokus"-Karte (ein Satz aus `buildDailyOperatingPlan`), genau 3 Next-Steps-Actionrows aus `scheduleRows`/Pillar-Empfehlungen (je mit Kategorie-Label + Text + Chevron → Loop-Tab), kleine Coach-Karte ganz unten. Alle anderen aktuellen Widgets (Trend, HealthGraph, DriverCards, ScoreTrend etc.) auf Unterseiten verschieben (Score-Detail bleibt erreichbar per Tap auf den Score).

3. **Loop Screen bauen** — `app/(tabs)/loop.tsx` (neu, ersetzt `pillars.tsx` als Tab-Einstieg) nach `LoopScreen.tsx`-Mockup: Header „Loop" + Untertitel, 4 Pillar-Cards in Reihenfolge (schwächster Pillar zuerst, schwarz hervorgehoben + „Fokus heute"-Badge), jede Karte: Score + Progress-Bar + ein-Satz-Insight aus pillarEngines + kontextueller Action-Button, der zur bestehenden `app/pillar/[key].tsx` Detailseite navigiert. Coach-Quick-Link-Card am unteren Ende.

4. **Coach Screen vereinfachen** — `app/(tabs)/coach.tsx` nach `CoachScreen.tsx`-Mockup anpassen: pinned Daily-Summary-Card oben (Score + schwächste Kategorie + ein-Satz-Status), Chat-Bereich (User-Bubbles schwarz, Coach-Bubbles grau), Smart-Chips bleiben erhalten, Quick-Suggestions-Liste mit 4–5 vordefinierten Fragen, Input-Bar. Bestehende LLM-Streaming-Logik und Sicherheitsschichten bleiben vollständig erhalten.

5. **Pillar-Detailscreens auf Progressive Disclosure umstellen** — `app/pillar/[key].tsx` bekommt für jeden Pillar einen vereinfachten „Übersicht"-Bereich oben: Status-Satz + Bedeutung + Next Action + primärer Button (Log Food / Workout starten / Recovery-Plan / Check-in). Alle bisherigen Feature-Sections (Tabs Übersicht/Plan/Track/Library/Verlauf + Charts + Tabellen) bleiben vorhanden, aber als „Alle Details anzeigen →"-Bereich darunter eingefaltet (FeatureSection `defaultCollapsed`). Bestehende Pillar-Engine-Daten werden nur anders angeordnet, nicht entfernt.

6. **Quick-Add-FAB einbauen** — Neue Komponente `components/QuickAddFAB.tsx`: schwarzer runder Button (44pt, bottom-right, über der Tab-Bar via `insets.bottom`), öffnet ein Bottom-Sheet mit 6 Aktionen (Mahlzeit loggen → `/pillar/fuel`, Workout starten → `/pillar/move`, Check-in → `/checkin`, Coach fragen → `/coach?intent=ask`, Wasser → addFuelIntake, Schlafnotiz → `/checkin`). FAB in `app/(tabs)/_layout.tsx` als Root-Sibling einbinden (ähnlich wie LaunchSequence). Berücksichtigt `useSafeAreaInsets`.

7. **Sprache & Texte vereinfachen** — Alle `buildDailyOperatingPlan`-Ausgaben (Tagesziel, scheduleRows Reason-Felder, Pillar-Reco-Texte) und Pillar-Engine-Ausgaben (Insights, Callouts) auf einfache deutsche Alltagssprache umschreiben: keine Fachbegriffe wie „ACWR", „HRV-Fingerabdruck", „chronobiologische Abweichung" auf Hauptansichten. Fachbegriffe nur noch in ausgeklappten Detail-Bereichen erlaubt. Die Änderungen betreffen ausschließlich String-Konstanten in `lib/dailyPlan.ts` und `lib/pillarEngines.ts`, nicht die Rechenlogik.

8. **Shared neue UI-Komponenten anlegen** — `components/ui/` um folgende einfache, wiederverwendbare Komponenten erweitern (nach den Mockup-Stilen): `ScoreHeroCard` (schwarzes Hero-Card mit Score + Badge + CTA), `PillarLoopCard` (Loop-Screen-Card mit Progress-Bar + Insight + Button), `ActionRow` (Next-Step-Zeile mit Kategorie-Badge + Text + Chevron), `CoachSuggestionCard` (kleine Coach-Karte), `BottomSheetMenu` (generisches Bottom-Sheet mit Icon-Aktionen-Liste). Alle Komponenten strictly monochrome (g1–g7 aus `constants/colors.ts`).

## Relevant files
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/app/(tabs)/pillars.tsx`
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/lib/dailyPlan.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/components/ui.tsx`
- `artifacts/health-coach/components/OperatingPlan.tsx`
- `artifacts/mockup-sandbox/src/previews/foodloop-redesign/HomeScreen.tsx`
- `artifacts/mockup-sandbox/src/previews/foodloop-redesign/LoopScreen.tsx`
- `artifacts/mockup-sandbox/src/previews/foodloop-redesign/CoachScreen.tsx`
