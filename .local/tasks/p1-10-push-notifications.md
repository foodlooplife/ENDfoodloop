# Push-Benachrichtigungen

## What & Why
Push ist der tägliche Wieder-Einstiegs-Hook: Tagesplan, Schlafroutine, Trainings-Reminder, Check-in-Erinnerung, Challenge-Updates, Coach-Nachrichten. Diese Aufgabe richtet Geräte-Token-Registrierung und einen serverseitigen Versanddienst ein.

## Done looks like
- Die App fragt (mit Einwilligung) die Push-Berechtigung an, registriert ihr Gerätetoken und speichert es pro Nutzer.
- Ein serverseitiger Notification-Service kann gezielte Pushes an einen Nutzer senden (Expo Push als Versandweg).
- Mindestens die Kern-Use-Cases sind verdrahtet: tägliche Check-in-/Tagesplan-Erinnerung; ein Test-/Trigger-Pfad ist nachweisbar.
- Token-Lifecycle wird gepflegt (ungültige Tokens entfernt).
- `pnpm run typecheck` ist grün.

## Out of scope
- SMS/WhatsApp (spätere Phase).
- Vollständige Notification-Center-UI/Verlauf.

## Steps
1. **Token-Registrierung** — Push-Permission + Token-Erfassung in der App (siehe `expo`-Skill); Token serverseitig speichern.
2. **Versanddienst** — Serverseitigen Notification-Service + Endpunkt/Trigger zum Senden bauen.
3. **Use-Cases** — Mindestens Check-in-/Tagesplan-Reminder anbinden; weitere Auslöser vorbereiten.
4. **Lifecycle** — Ungültige/abgemeldete Tokens behandeln.

## Architectural notes
- **Realität:** Echte Pushes brauchen einen nativen Dev-/EAS-Build; im Expo-Web-Preview nicht testbar.
- Consent für Reminder respektieren.

## Relevant files
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/_layout.tsx`
- `artifacts/api-server/src/routes/index.ts`
- `lib/db/src/schema/index.ts`
- `lib/api-spec/openapi.yaml`
