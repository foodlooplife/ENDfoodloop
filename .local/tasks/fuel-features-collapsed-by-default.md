# Fuel: Alle Features standardmäßig eingeklappt

## What & Why
Unter Fuel sind derzeit mehrere FeatureSection-Komponenten standardmäßig aufgeklappt (`defaultOpen`), während andere eingeklappt sind. Das wirkt inkonsistent. Alle Sektionen sollen standardmäßig eingeklappt sein.

## Done looks like
- Beim Öffnen der Fuel-Tabs (Plan, Einblicke, Messen) sind alle FeatureSection-Akkordeons eingeklappt
- Kein `defaultOpen` verbleibt in FuelFeatures.tsx oder FuelDetailScreen.tsx auf einer FeatureSection (Ausnahme: Standardmahlzeiten darf dynamisch auf `mealFavorites.length > 0` bleiben, falls das gewünscht ist — ansonsten auch auf `false` setzen)

## Out of scope
- Verhalten der FeatureSection in anderen Pillar-Screens (Move, Recover, Mind)
- Änderungen an der FeatureSection-Komponente selbst

## Steps
1. **FuelFeatures.tsx bereinigen** — Alle `defaultOpen`-Props von FeatureSection-Instanzen entfernen (Zeilen ~273, ~301, ~369, ~1272, ~1505, ~1670, ~1776, ~1948, ~2016). Bei `defaultOpen={mealFavorites.length > 0}` ebenfalls auf `false` (oder einfach weglassen) setzen, damit auch Favoriten eingeklappt starten.
2. **FuelDetailScreen.tsx bereinigen** — Alle `defaultOpen`-Props von FeatureSection-Instanzen entfernen (Zeilen ~1627, ~1860, ~2025, ~2131, ~2303, ~2371). Das dynamische `defaultOpen={mealFavorites.length > 0}` ebenfalls entfernen.
3. **Typecheck** — `pnpm --filter @workspace/health-coach run typecheck` ausführen und sicherstellen, dass keine Fehler entstehen.

## Relevant files
- `artifacts/health-coach/components/pillar/FuelFeatures.tsx`
- `artifacts/health-coach/components/pillar/FuelDetailScreen.tsx`
