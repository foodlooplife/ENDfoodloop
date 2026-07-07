# Product-Analytics & Error-Monitoring

## What & Why
Für Produktverständnis und Stabilität braucht FoodLoop datenschutzkonforme Produkt-Analytics (z. B. PostHog) und Fehler-/Crash-Monitoring (z. B. Sentry) — über App und API-Server. Gesundheitswerte dürfen dabei niemals unkontrolliert getrackt werden.

## Done looks like
- Produkt-Events werden erfasst (z. B. Onboarding gestartet, Health verbunden, Tagesplan/Score angesehen, Workout/Mahlzeit erfasst, Recovery-Mode aktiviert, Challenge beigetreten, Kauf, Abo gestartet, Connect-Buchung).
- Analytics ist consent-gated; keine sensiblen Gesundheitswerte in Event-Namen/Properties.
- Crashes/Fehler aus App und API-Server landen im Error-Monitoring (mit Filterung sensibler Daten).
- Keys liegen in Secrets, nicht im Client-Code.
- `pnpm run typecheck` ist grün.

## Out of scope
- A/B-Testing/Remote-Config (Phase 2).
- Aufgebaute Analytics-Dashboards/Reports im Produkt.

## Steps
1. **Analytics-Setup** — Anbieter wählen (z. B. PostHog), Keys per `environment-secrets`; Client in App + Server initialisieren, consent-gated.
2. **Event-Schema** — Definierte Kern-Events sauber benennen (keine Gesundheitswerte) und an den relevanten Stellen auslösen.
3. **Error-Monitoring** — Sentry (bzw. Crashlytics) in App + API-Server einbinden; sensible Daten scrubben.
4. **Consent-Kopplung** — Tracking nur bei erteiltem Consent aktiv; bei Widerruf deaktivieren.

## Architectural notes
- Strikte Datentrennung: Health-Daten nicht an Analytics/Monitoring (Master-Prompt Abschnitt 9).

## Relevant files
- `artifacts/health-coach/app/_layout.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/api-server/src/app.ts`
- `artifacts/api-server/src/lib/logger.ts`
