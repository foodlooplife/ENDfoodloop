# Vorausschauende Mahlzeitenplanung

## What & Why
Unter **Fuel → Plan** existiert die Sektion „Vorausschauende Mahlzeitenplanung" bereits, ist aber nur eine **statische Info-Card** (fester Text + Callout) ohne Logik dahinter. Die Card verspricht, dass HRV, Erholungsstatus und geplantes Training den Tagesplan neu berechnen — tatsächlich passiert das nicht. `buildDayMealPlan()` kennt heute nur Diätstil, schwächste Säule und Goal-String.

Dieser Task macht aus dem Versprechen ein echtes, deterministisches Feature: Der Tages-/Wochen-Mahlzeitenplan reagiert nachvollziehbar auf alle relevanten, in der App vorhandenen Gesundheitsdaten (HRV, Schlaf, Erholung, geplante Trainingsintensität/-last, Soreness, Stoffwechsel-Fingerprint, Hydration, Protein-Status). Gleichzeitig wird die Sektion optisch und strukturell an die anderen Fuel-Feature-Sektionen (z. B. Supplement Intelligence, Stoffwechsel-Fingerprint) angeglichen, damit sie einheitlich und hochwertig wirkt.

## Done looks like
- Die „Vorausschauende Mahlzeitenplanung"-Sektion zeigt **echte, aus den Tagesdaten abgeleitete Werte** statt nur Fließtext: einen angepassten Kalorien-/Makro-Tagesrahmen (Soll), eine erkennbare Begründung und konkrete Anpassungen.
- Die Anpassung ist **nachvollziehbar transparent** (ein „Warum"-Faktoren-Block, analog zur Supplement-Intelligence-/Stoffwechsel-Sektion): jede Stellschraube nennt das auslösende Signal (z. B. „HRV unter Baseline → +Protein, früheres Abendessen", „harter Tempolauf geplant → +Kohlenhydrate, Peri-Workout-Timing", „Rest-Tag → −Kalorien, mehr Eiweißanteil").
- Konkret reagieren mindestens: **Kalorienrahmen** (Trainingstag vs. Rest-Tag / Last), **Makroverteilung** (mehr KH an harten Trainingstagen, mehr Protein bei hoher Last/Soreness/niedriger HRV), **Mahlzeiten-Timing** (frühere letzte Mahlzeit bei schlechtem Recovery; Peri-Workout-Carb-Fenster bei intensivem Training) und die **Mahlzeitenauswahl** des Tages-/Wochenplans (die gewählten Templates spiegeln die Anpassung wider).
- Die Eingangssignale umfassen alle relevanten, vorhandenen Daten: HRV, Schlafdauer/-effizienz/-konsistenz, subjektive Erholung, Resting HR, geplante/heutige Trainingslast und -intensität, Soreness, Stoffwechsel-Fingerprint (TDEE/Energiebilanz), Hydration und Protein-Status.
- Das Verhalten ist **deterministisch** (stabil pro Tag, variiert über Tage) — keine Zufallssprünge, kein Neuberechnen des Biological Score. Die Mahlzeitenplanung *liest* Score-Inputs, sie verändert den Score nicht.
- Design: Die Sektion nutzt dieselben Bausteine wie die übrigen Fuel-Sektionen (`FeatureSection`, `StatGrid`/`TargetBand`/`Callout`/`StatusPill`), strikt monochrom, gleiche Abstände/Typografie — sie fügt sich nahtlos zwischen die anderen Plan-Sektionen ein und wirkt nicht mehr wie ein loser Textblock.
- Workspace-Typecheck (`pnpm --filter @workspace/health-coach run typecheck`) ist grün; bestehende Fuel-/Pillar-Tests bleiben grün.

## Out of scope
- Kein neuer Biological-Score-Beitrag und keine Änderung an `lib/scoreEngine.ts` / `@workspace/score-engine`. Score-Determinismus bleibt unangetastet (siehe Architektur-Entscheidungen in `replit.md`).
- Keine neuen erfundenen Metriken oder externe Food-API — Mahlzeiten weiterhin aus `MEAL_TEMPLATES` / `FOOD_LIBRARY`.
- Keine Farbtöne (außer der bestehenden, bereits erlaubten Zwilling-Ausnahme — hier nicht relevant). Strikt schwarz-weiß.
- Keine Server-/api-server-Änderungen; das Feature lebt rein in der App.

## Steps
1. **Vorausschau-Engine in `fuelPlanner.ts`** — Eine deterministische Funktion ergänzen, die aus den Tages-/History-Daten einen „adaptiven Tagesrahmen" berechnet: angepasstes Kalorienziel und Makroverteilung (P/KH/F) als Funktion von HRV vs. Baseline, Schlaf/Erholung, geplanter Trainingslast & -intensität, Soreness und Stoffwechsel-Fingerprint. Ausgabe enthält den angepassten Rahmen **plus eine Liste transparenter Faktoren** (Signal → Wirkung → Begründung), analog zur bestehenden Faktor-Struktur anderer Engines. Die History-Vertrags-Regel beachten (`hist` endet mit `today`; Baselines schließen `today` aus).
2. **Meal-Selection an den adaptiven Rahmen koppeln** — `buildDayMealPlan` / `buildWeekMealPlan` so erweitern, dass die Template-Auswahl den adaptiven Makro-/Kalorienrahmen und das Timing berücksichtigt (z. B. KH-reichere Slots an harten Trainingstagen, proteinbetonte Auswahl bei niedriger HRV/hoher Last), weiterhin seeded/deterministisch. Bestehende Aufrufer dürfen nicht brechen (Optionen rückwärtskompatibel halten).
3. **Geplante Trainingsintensität als Eingang verfügbar machen** — Die für heute geplante Trainingsintensität/-art aus den vorhandenen Move-Daten ableiten (heutige/erwartete `trainingLoad` und, falls über den Context erreichbar, die Trainingsart aus dem Running-/periodisierten Plan; sonst sauberer Fallback auf `trainingLoad`). Kein neues Datenmodell erfinden.
4. **Sektion neu aufbauen (Design-Parität)** — Die statische „Vorausschauende Mahlzeitenplanung"-Card in `app/pillar/[key].tsx` durch eine echte, datengetriebene `FeatureSection` ersetzen, die den adaptiven Rahmen (Kalorien/Makros Soll), den Trainings-/Recovery-Kontext (z. B. via `StatGrid`/`StatusPill`) und den „Warum"-Faktoren-Block zeigt — exakt im Stil von Supplement Intelligence / Stoffwechsel-Fingerprint (gleiche Bausteine, Abstände, monochrom). Der `MealPlanner` darunter spiegelt dieselbe Anpassung wider.
5. **Verifizieren** — Typecheck grün; bestehende Fuel-/Pillar-Engine-Tests grün; deterministische Stabilität (gleicher Tag → gleicher Plan) prüfen. Wenn sinnvoll, einen schlanken Regressionstest für die neue Engine ergänzen (Node-Test-Runner-Konvention der Pillar-Engines beachten, RN-Imports in Testpfaden vermeiden).

## Relevant files
- `artifacts/health-coach/lib/fuelPlanner.ts`
- `artifacts/health-coach/app/pillar/[key].tsx:2398-2413`
- `artifacts/health-coach/app/pillar/[key].tsx:3416-3552`
- `artifacts/health-coach/lib/pillarEngines.ts:1159-1248`
- `artifacts/health-coach/lib/data/meals.ts`
- `artifacts/health-coach/lib/data/foods.ts`
- `lib/score-engine/src/types.ts:12-43`
