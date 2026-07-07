# Nutrition-APIs: Open Food Facts + Lebensmitteldatenbank

## What & Why
Fuel (Ernährung) braucht echte Lebensmitteldaten statt einer kleinen lokalen Bibliothek. Diese Aufgabe bindet Open Food Facts (Barcode-Scan + Produktdaten) und eine Nährwert-Datenbank (USDA FoodData Central / EU-Datenbank) an, damit Nutzer reale Produkte/Lebensmittel finden, scannen und mit korrekten Makros/Mikros loggen — wodurch der Fuel-/Biological-Score live nachgeführt wird.

## Done looks like
- Nutzer können in der Fuel-Erfassung per Suche und per Barcode reale Produkte finden (Open Food Facts: Nährwerte, Zutaten, Allergene, Nutri-Score).
- Für generische Lebensmittel liefert eine Nährwertdatenbank (USDA/EU) Makros + Mikronährstoffe und Standardportionen.
- Gewählte Lebensmittel lassen sich als Mahlzeit loggen; die Werte fließen in `today` (Protein/Faser/Kalorien) und der Score recomputed live (bestehendes Foto-Logging-Verhalten bleibt erhalten).
- Externe Aufrufe laufen serverseitig (Proxy/Cache) mit Rate-Limit-/Error-Handling; keine Keys im Frontend.
- `pnpm run typecheck` ist grün.

## Out of scope
- CGM/Blutzucker-Integration (Phase 3).
- Voller Meal-Planner-Umbau (bereits in eigenen Fuel-Aufgaben abgedeckt).

## Steps
1. **Open Food Facts** — Serverseitigen Endpunkt für Produktsuche + Barcode-Lookup bauen; Felder auf das FoodLoop-Nährwertmodell mappen.
2. **Nährwertdatenbank** — USDA FoodData Central (bzw. EU-DB) für generische Lebensmittel anbinden (Key per Secret), Makros/Mikros + Portionen mappen.
3. **App-Erfassung** — In der Fuel-Logging-UI Such- und Barcode-Scan-Flow ergänzen; Treffer in eine loggbare Mahlzeit überführen.
4. **Score-Kopplung** — Geloggte Mahlzeiten in den bestehenden datum-gegateten Meal-Feed schreiben, sodass der Score live nachzieht.

## Architectural notes
- Barcode-Scan benötigt Kamera-Berechtigung (siehe `expo`-Skill); im Web/Preview sauber degradieren.
- API-Keys über den `environment-secrets`-Skill anfordern, niemals im Client.

## Relevant files
- `artifacts/health-coach/lib/mealPlanner.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/api-server/src/routes/index.ts`
- `lib/api-spec/openapi.yaml`
