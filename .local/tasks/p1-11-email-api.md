# E-Mail-API (transaktionale Mails)

## What & Why
FoodLoop braucht transaktionale E-Mails: Willkommensmail, Magic Links, Wochenrückblick, Reports und Rechnungsbenachrichtigungen. Diese Aufgabe bindet einen E-Mail-Anbieter an und stellt einen wiederverwendbaren Mail-Service bereit.

## Done looks like
- Ein serverseitiger Mail-Service versendet zuverlässig über einen echten Anbieter (z. B. Resend/SendGrid/Postmark).
- Mindestens Willkommensmail und Wochenrückblick sind angebunden; weitere Vorlagen (Magic Link, Report, Rechnung) sind als Templates vorbereitet.
- Versand ist fehlertolerant (Retry/Logging); keine sensiblen Gesundheitswerte in E-Mail-Inhalten ohne Consent.
- `pnpm run typecheck` ist grün.

## Out of scope
- Voll automatisierte Lifecycle-Kampagnen/Marketing-Automation.
- B2B-Partner-Kommunikationsflows über Basis-Templates hinaus.

## Steps
1. **Anbieter-Setup** — E-Mail-Anbieter wählen, Key per `environment-secrets` anfordern, Server-Client einrichten.
2. **Mail-Service** — Wiederverwendbaren Versanddienst mit Template-Funktion + Logging/Retry bauen.
3. **Kern-Mails** — Willkommensmail (nach Registrierung) und Wochenrückblick anbinden; weitere Templates anlegen.

## Architectural notes
- Keine Gesundheitsdaten unkontrolliert per Mail; Consent/Datenschutz beachten (Master-Prompt Abschnitt 9).

## Relevant files
- `artifacts/api-server/src/routes/index.ts`
- `artifacts/api-server/src/app.ts`
- `lib/api-spec/openapi.yaml`
