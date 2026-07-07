# Fuel Verlauf: vollständige & erklärende Chronik

## What & Why
Der Verlauf unter Fuel zeigt aktuell nur `foodLogs` als statische Zeilen ohne Uhrzeit und ohne erklärenden Kontext. Der User will eine vollständige, intelligente Chronik: jede Fuel-Aktion (Essen tracken, Plan-Mahlzeit übernehmen, Wasser, Koffein, Supplement, Fermentiertes, Präbiotikum) erscheint mit Zeitstempel und einem Chevron zum Aufklappen. Der aufgeklappte Bereich liefert eine kompetente, positive, deterministisch generierte Erklärung — was genau passiert ist, welche Nährstoffe/Mengen aufgenommen wurden und welche Auswirkung das auf Score/Energie/Gesundheit hat.

## Done looks like
- Alle Fuel-Aktionen erscheinen im Verlauf-Tab mit Uhrzeit (HH:mm) und Datum
- Jede Zeile hat einen Chevron rechts; Tippen klappt eine Detailsektion auf (animated)
- Aufgeklappter Bereich zeigt eine 2–4-Satz-Erklärung auf Deutsch: was wurde geloggt, welche Nährstoffe/Mengen sind drin, welchen konkreten Effekt hat das (z. B. hohes Protein → Muskelregeneration; viel Fett → anhaltende Energie; Wasser → Zellfunktion; Koffein → Fokus-Fenster)
- Foto-geloggte Mahlzeiten zeigen die aufgenommenen Fotos als Thumbnails im aufgeklappten Bereich (erfordert `photoUris?: string[]` in `FoodLog`)
- Plan-Mahlzeiten (Plan-Tab → „Übernehmen") schreiben einen neuen `MealPlanLog`-Eintrag (eigener Typ) in den Context und erscheinen im Verlauf mit der Erklärung: welche Mahlzeit, welche Nährstoffe, warum sie gut zum aktuellen Tagesplan passt
- `FuelIntake`-Einträge (Hydration, Koffein, Supplement, Fermentiert, Präbiotikum) erscheinen mit icon-gestütztem Badge und sinnvoller Erklärung (z. B. Koffein: Zeitfenster bis Abbau, Einschlaf-Hinweis; Wasser: täglicher Füllstand)
- Einträge sind nach Uhrzeit absteigend sortiert (neuester oben)
- Löschen-Button bleibt erhalten (per „x" am Rand des aufgeklappten Bereichs oder per langem Halten)

## Out of scope
- LLM-basierte Erklärungen (alles deterministisch aus den vorhandenen Makro-/Mengenwerten)
- Erklärungen für andere Pillars (Move, Recover, Mind bleiben unverändert)
- Score-Neuberechnung — der Verlauf erklärt nur, er rechnet nicht neu
- Push-Notifications oder Reminder aus dem Verlauf heraus

## Steps

1. **`FoodLog`-Typ um `photoUris?: string[]` erweitern** — `lib/types.ts` um das optionale Feld ergänzen; `addFoodLog` in `FoodLoopContext.tsx` so anpassen, dass der `PhotoFoodLogger` seine aufgenommenen Bild-URIs mitliefern kann.

2. **`MealPlanLog`-Typ anlegen** — In `lib/types.ts` ein neues Interface `MealPlanLog { id, date, at, mealType, name, protein, carbs, fat, fiber, calories, planSource: "weekly" | "daily" }` definieren. Im Context `mealPlanLogs: MealPlanLog[]`, `addMealPlanLog`, `removeMealPlanLog` ergänzen (AsyncStorage-Persistenz analog zu `foodLogs`).

3. **Plan-Tab: „Übernehmen"-Aktion loggt `MealPlanLog`** — Im Plan-Tab in `app/pillar/[key].tsx` jeden „Übernehmen"- oder „Als gegessen markieren"-Button mit einem `addMealPlanLog`-Aufruf versehen, sodass Plan-Aktionen im Verlauf erscheinen.

4. **Erklärungsgenerator `buildFuelExplanation`** — Eine rein deterministische Hilfsfunktion (in einer neuen Datei `lib/fuelExplanations.ts`) implementieren, die je nach Eintragstyp eine 2–4-Satz-Erklärung auf Deutsch generiert:
   - `FoodLog`: Nährstoffanalyse + kontextuelle Wirkung (z. B. hohes Protein → Muskelregeneration/Sättigung; viel Fett → anhaltende Energie; Ballaststoffe → Darmgesundheit; kalorienarme Mahlzeit → Kaloriendefizit-Beitrag). Tonalität: kompetent, anerkennend.
   - `MealPlanLog`: erklärt, dass die Mahlzeit aus dem Ernährungsplan übernommen wurde, und warum sie nutritiv sinnvoll ist.
   - `FuelIntake` Hydration: tagesakkumulierter Füllstand in Litern + konkreter Effekt (Konzentration, Zellfunktion, Thermogenese).
   - `FuelIntake` Koffein: mg aufgenommen + Halbwertszeit-basiertes Einschlafen-Fenster (grobe Schätzung).
   - `FuelIntake` Supplement/Fermentiert/Präbiotikum: produktspezifische Kurzwirkung.

5. **`HistoryTab` für Fuel: alle Eintragstypen einbinden** — `fuelIntakes` und `mealPlanLogs` aus dem Context lesen und zusammen mit `foodLogs` zu einer einzigen sortierten Entry-Liste zusammenführen. Uhrzeit (HH:mm aus `entry.at`) auf jeder Zeile anzeigen.

6. **Expandable Row-Komponente** — In `app/pillar/[key].tsx` eine neue `FuelHistoryRow`-Komponente schreiben, die:
   - Einen Chevron rechts zeigt (dreht sich beim Öffnen, Reanimated oder State-Toggle)
   - Per `useState` ein Detail-Panel toggelt
   - Im Detail-Panel: die generierte Erklärung aus `buildFuelExplanation` + optional Foto-Thumbnails (ScrollView horizontal, max 80 px Höhe) + den Löschen-Button
   - `useReducedMotion` respektiert (kein Chevron-Dreh bei reduzierter Motion, nur ein/ausblenden)

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx:4759-4903`
- `artifacts/health-coach/lib/types.ts:1191-1255`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/fuelPlanner.ts`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/hooks/useColors.ts`
