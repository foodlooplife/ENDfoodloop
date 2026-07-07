# Fuel als vollwertige Nutrition-Plattform

## What & Why
Fuel soll nicht nur Makros tracken, sondern Nutrition-App, Meal Planner, Macro-Tracker, Supplement-Tracker und Food-Datenbank funktional ersetzen — vergleichbar mit MyFitnessPal/Yazio/Lifesum — aber intelligenter, weil alles mit Biological Score, Recover und Move verbunden ist. Aufbauend auf dem Pillar-Fundament und dem bestehenden Foto-Logging wird Fuel zum ausführbaren Subsystem mit Plan, Track, Library und History.

## Done looks like
- **Makro-Tracker:** vollständiges Tagesprotokoll mit Kalorienziel und zielabhängigen Makros (Protein/Carbs/Fat), Proteinplanung, sichtbarem Soll/Ist; logged Items rechnen weiterhin live in den Biological Score (bestehendes `loggedMeals`-Muster erweitert).
- **Food-Suche & Library:** durchsuchbare Food-Datenbank über den Provider aus dem Fundament (≥80 Demo-Foods), Hinzufügen per Suche; Barcode-Scan und Foto-KI als klar gekennzeichnete Placeholder.
- **Mahlzeitenplanung:** Tages-/Wochen-Mealplan-Generator (deterministisch, score-/zielabhängig), Rezepte/Meal-Templates, automatisch abgeleitete Einkaufsliste, Meal-Prep-Hinweise.
- **Supplemente & Tracker:** Supplement-Protokoll, Hydration-Tracker und Koffein-Tracker; Allergien/Präferenzen und Ernährungsstil werden berücksichtigt.
- **Verknüpfung:** „Score-to-Cart" (Empfehlung → passendes Produkt im Shop) und „Food-to-Recovery"-Feedback (Ernährung wirkt nachvollziehbar auf Recover/Folgetag) sind sichtbar.
- Fuel füllt die Fundament-Struktur Übersicht/Plan/Track/Library/History; Today zeigt nur die wichtigste nächste Aktion. Streng monochrom, Apple-ruhig.

## Out of scope
- Echte externe Food-APIs (Open Food Facts, USDA), echter Barcode-Scan, echte Foto-KI (alles Abstraktion + Demo + Placeholder).
- Move/Recover/Mind-eigene Features (nur Lesen ihrer Scores).
- Der separate Task „eigene Mahlzeiten als Favoriten" — nicht duplizieren; falls bereits vorhanden, kompatibel bleiben.

## Steps
1. **Fuel-Datenfluss** — Verbinde Fuel mit dem Food-Provider und den Entities (`FoodItem`, `FoodLog`) aus dem Fundament; erweitere das bestehende `loggedMeals`/`logMeal`-Muster, sodass Score weiter live recomputed.

2. **Makro-Tracker & Ziele** — Tagesansicht mit Kalorien-/Makro-Zielen (zielabhängig), Soll/Ist-Visualisierung mit den monochromen Bausteinen, Proteinfokus.

3. **Food-Suche & Library** — Such-/Browse-Screen über die Food-Library; Barcode- und Foto-Placeholder mit ehrlicher Kennzeichnung.

4. **Meal Planner** — Deterministischer Tages-/Wochenplan-Generator (score-/ziel-/präferenzabhängig), Rezepte/Templates, abgeleitete Einkaufsliste, Meal-Prep.

5. **Supplemente & Hydration/Koffein** — Protokoll + Tracker, in Übersicht/History eingebunden.

6. **Verknüpfungen & Feedback** — Score-to-Cart-Routing zum Shop und Food-to-Recovery-Feedback gemäß Fundament-Helfern; History zeigt Verlauf/Fortschritt.

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx:90`
- `artifacts/health-coach/lib/pillarEngines.ts:845,893`
- `artifacts/health-coach/context/FoodLoopContext.tsx:119-144,254-280`
- `artifacts/health-coach/lib/types.ts:312-321`
- `artifacts/health-coach/app/shop.tsx`
- `artifacts/health-coach/components/pillars/parts.tsx`
