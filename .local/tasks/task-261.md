---
title: Wetter-Kontext-Layer
---
# Wetter-Kontext-Layer

## What & Why
Die neue Startseite soll Wetter intelligent in Empfehlungen einfließen lassen (Outdoor-/Zone-2-Training, Hydration, Vitamin-D, Hitze-/Kältebelastung, Schlaf). Dafür braucht es eine echte Wetter-Datenquelle. Open-Meteo ist kostenlos und ohne API-Key nutzbar; der Standort kommt aus der bereits vorhandenen Standort-Logik der App. Das Wetter wird als eigener Kontext-Layer bereitgestellt, den die Startseite (separate, abhängige Aufgabe) konsumiert.

## Done looks like
- Ein server-seitiger, öffentlicher Proxy liefert aktuelles Wetter + Kurzvorhersage für gegebene Koordinaten (Temperatur, Zustand, gefühlte Temperatur, Niederschlag/UV soweit verfügbar) — ohne API-Key, robust mit Fehlerbehandlung.
- Ein App-Client holt das Wetter über den Proxy auf Basis des Nutzerstandorts (mit klarer, nicht-blockierender Fallback-Behandlung, wenn kein Standort/keine Erlaubnis vorliegt).
- Ein deterministischer Helfer leitet aus Wetter + Tageszeit kurze, monochrome Empfehlungshinweise ab (z. B. „18 °C, bewölkt — gute Bedingungen für Zone-2-Outdoor-Training"), die später in Startseite/Empfehlungen einfließen.
- Wetter ist dezent und beeinflusst den deterministischen Biological Score NICHT; es ist reiner Kontext.
- Typecheck (App + api-server) grün; Bundle/Server starten sauber.

## Out of scope
- Die Anzeige/Integration auf der Startseite selbst (passiert in der Home-Aufgabe).
- Historische Wetterdaten, Push-Wetterwarnungen.
- Kostenpflichtige Wetteranbieter / API-Keys.

## Steps
1. **Server-Wetter-Proxy** — Füge dem api-server eine öffentliche Route hinzu (analog zum bestehenden Maps-/Nutrition-Proxy), die Open-Meteo für übergebene Koordinaten abfragt und ein schlankes, validiertes Wetter-DTO zurückgibt; Fehler sauber behandeln (nie 500 ohne Diagnose).
2. **App-Wetter-Client** — Baue einen App-Client + Hook, der den Nutzerstandort nutzt und das Wetter über den Proxy lädt, mit Lade-/Fehler-/Kein-Standort-Zuständen, die nie crashen.
3. **Empfehlungs-Helfer** — Deterministischer Helfer, der aus Wetter + Tageszeit kurze deutsche Hinweis-Strings für Training/Hydration/Schlaf erzeugt (monochrom, kein Score-Einfluss).
4. **Verifikation** — Typecheck App + api-server; Proxy per Anfrage über den geteilten Proxy (localhost:80) prüfen; Hook lädt im Bundle sauber.

## Architektur-Hinweise
- Öffentlicher Proxy ohne Secrets (Open-Meteo keyless); Muster wie der bestehende Maps-Proxy.
- Strikt monochrom; deutsche Texte; Wetter ist Kontext, kein Score-Input.

## Relevant files
- `artifacts/api-server/src/routes/nutrition.ts`
- `artifacts/api-server/src/index.ts`
- `artifacts/health-coach/lib/nutrition.ts`
- `artifacts/health-coach/hooks/useUserLocation.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`