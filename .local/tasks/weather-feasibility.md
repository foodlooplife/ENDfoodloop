# Wetter-Machbarkeit in Empfehlungen einbeziehen

## What & Why
Der Daily Operating Plan und die Move-Engines schlagen Trainingseinheiten vor, ohne die aktuellen Wetterbedingungen zu berücksichtigen. Bei 35 °C wird ein langer Lauf genauso empfohlen wie bei 15 °C — das ist nicht umsetzbar. Wetterdaten sind bereits über `/api/weather` + `useWeather` verfügbar; sie müssen nur in die Trainings- und Planlogik einfließen.

## Done looks like
- Bei Extremtemperaturen (Hitze ≥ 30 °C, Kälte ≤ −5 °C) oder starkem Regen/Sturm weist der Daily Operating Plan auf die Bedingungen hin und justiert den Move-Vorschlag (z. B. „35 °C draußen — Indoor-Einheit empfohlen" statt eines langen Laufs).
- Die Run-Engine (`adaptDailyWorkout`) reduziert Distanz und Intensität bei Hitzebedingungen (≥ 28 °C) und schlägt Alternativen vor (früh morgens oder drin).
- Das Trainings-Zeitfenster im Tagesablauf (Trainingsplanung im `scheduleRows`) verschiebt sich bei Hitze auf die Morgen- oder Abendstunden (Vermeidung von 11–17 Uhr).
- Die Wetter-Anpassung ist deterministisch und basiert auf denselben Wetterdaten, die `useWeather` bereits liefert — keine neue Datenquelle, keine neuen API-Keys.
- Wenn keine Wetterdaten verfügbar sind (Offline, kein Standort), verhält sich alles exakt wie bisher.

## Out of scope
- Indoor-/Outdoor-Umschalter als explizite UI-Einstellung
- Wettervorhersage für die nächsten Tage (nur aktuelles Wetter)
- Anpassung von Nicht-Move-Pillars (Fuel, Mind, Recover) nach Wetter
- Änderungen an der Wetterinfrastruktur selbst (API, Proxy, Hook)

## Steps
1. **Wetter-Kontext-Typ definieren** — Einen schlanken `WeatherContext`-Typ (Temperatur °C, Bedingung: `clear`/`rain`/`storm`/`snow`, Windstärke) in `lib/types.ts` ergänzen; diesen als optionalen Parameter in die Signaturen von `buildDailyOperatingPlan` (dailyPlan.ts) und `adaptDailyWorkout`/`buildWorkout` (moveEngine.ts, runningEngine.ts) einschleifen.

2. **Machbarkeitsregeln für Move-Engines implementieren** — In `runningEngine.ts` und `moveEngine.ts` Wetter-Degradationsregeln ergänzen: Hitze ≥ 28 °C → Distanz kappen, Intensität reduzieren; ≥ 33 °C → Outdoor-Lauf auf Alternativ-Session (Mobility, Indoor) umschalten; Sturm/Starkregen → ebenfalls Indoor-Fallback. Regeln kompositionell neben den bestehenden Recovery-Degradations-Checks halten.

3. **Tagesplan-Zeile und Zeitfenster anpassen** — In `dailyPlan.ts` bei der Move-Empfehlungszeile und beim `scheduleRows`-Trainingsfenster auf `WeatherContext` reagieren: Hitze → Zeitfenster auf früh (06:00–08:00) oder abends (19:00–20:30) verschieben + kurze Wetternotiz in das `reason`-Feld der Zeile einbauen; Normal → Verhalten wie bisher.

4. **Wetterdaten an der Aufrufstelle einschleifen** — In `app/(tabs)/index.tsx` (Today-Screen) die bereits vorhandenen `useWeather`-Daten in den `buildDailyOperatingPlan`-Aufruf übergeben, so dass der Plan beim nächsten Score-Recompute wetterbewusst ist. Kein neuer State, kein neues Fetching — nur Durchreichung des bestehenden Hook-Ergebnisses.

5. **Wetter-Badge im Operating Plan** — In `components/OperatingPlan.tsx` beim Move-Pillar-Row ein kleines Wetter-Chip/Badge einblenden (z. B. „🌡 35 °C · Indoor empfohlen"), wenn die Wetter-Anpassung aktiv ist. Streng monochrom, gleiche Typografie wie bestehende `reason`-Texte.

## Relevant files
- `artifacts/health-coach/lib/dailyPlan.ts`
- `artifacts/health-coach/lib/moveEngine.ts`
- `artifacts/health-coach/lib/runningEngine.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/components/OperatingPlan.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/hooks/useWeather.ts`
