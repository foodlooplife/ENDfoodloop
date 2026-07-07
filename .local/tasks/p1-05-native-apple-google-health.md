# Apple HealthKit & Google Health Connect (nativ) + "Connected Apps"-Screen

## What & Why
Apple HealthKit (iOS) und Google Health Connect (Android) liefern die echten Health-Rohdaten (Schritte, Workouts, HRV, Schlaf, Ruhepuls, SpO2, VO2max u. a.). Diese müssen nativ auf dem Gerät gelesen und an `/api/health/import` gesendet werden. Dazu kommt ein "Connected Apps & Devices"-Screen, über den Nutzer Quellen verbinden, Berechtigungen verwalten, synchronisieren und Daten löschen.

## Done looks like
- Die App liest mit Nutzer-Einwilligung HealthKit- bzw. Health-Connect-Daten (mindestens: Schritte, aktive Energie, Workouts/Trainingsminuten, Herzfrequenz, Ruhepuls, HRV, Schlaf/Schlafphasen, SpO2, Atemfrequenz, VO2max, Gewicht) und sendet sie an den Import-Endpunkt.
- Nach dem Verbinden erscheint eine Baseline-Bestätigung; fehlende Datentypen werden als Hinweis angezeigt (Master-Prompt Abschnitt 10).
- Ein "Connected Apps & Devices"-Screen zeigt pro Quelle: Status (verbunden/nicht verbunden), letzter Sync, Datentypen, Berechtigungsstatus, "Jetzt synchronisieren", Berechtigungen verwalten, Trennen, importierte Daten löschen.
- Verbindungen/Token-Status werden in `health_connections` geführt; Import ist consent-gated.
- `pnpm --filter @workspace/health-coach run typecheck` ist grün.

## Out of scope
- Wearable-OAuth (Garmin/Fitbit/Oura/Whoop/Strava) — das ist Phase 2.
- Score-Berechnung/Normalisierung selbst (kommt aus der Health-Import-Aufgabe).

## Steps
1. **Native Health-Module** — Eine HealthKit-Lese-Lösung (iOS) und Health-Connect-Lösung (Android) über die passende Expo-Bibliothek + Config-Plugin einbinden; Berechtigungs-Flows umsetzen.
2. **Lesen & Senden** — Relevante Metriken lesen, in das Import-Format mappen und an `/api/health/import` senden (inkl. inkrementellem Sync + letztem Sync-Zeitpunkt).
3. **Connected-Apps-Screen** — Neuen Screen mit Kategorien (Apple Health, Google Health Connect, Wearables-Platzhalter, Nutrition, Labs, Shop, Calendar, Screen Time, Partners) und Pro-Verbindung-Aktionen bauen; die heutige simulierte Datenquellen-Liste ablösen.
4. **Verbindungs-State** — Verbinden/Trennen/Löschen gegen `health_connections` + Import-Endpunkte verdrahten.

## Architectural notes
- **Wichtig (Realität):** HealthKit/Health Connect funktionieren NICHT in Expo Go oder im Replit-Web-Preview — sie brauchen einen nativen Dev-/EAS-Build auf einem echten Gerät. Den `expo`-Skill befolgen; in der App sauber degradieren, wenn nativ nicht verfügbar.
- Strikt monochrome Apple-Designsprache beibehalten (replit.md).

## Relevant files
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/app/_layout.tsx`
- `lib/db/src/schema/index.ts`
