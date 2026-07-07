# Auth & Rollenmodell

## What & Why
FoodLoop braucht echte Benutzerkonten statt des einzelnen Demo-Nutzers "Anna". Diese Aufgabe führt Authentifizierung mit Rollen ein, damit Daten pro Nutzer gespeichert und geschützt werden können — die Basis für Consent, Health-Daten, Payments und Partner-Bereiche.

## Done looks like
- Nutzer können sich in der App registrieren/anmelden (E-Mail/Magic-Link + Apple Sign-In, Google Sign-In).
- Eine echte Session/Identität ersetzt den hartkodierten Demo-Nutzer; der angemeldete Nutzer wird mit einem `users`-Datensatz verknüpft.
- API-Server-Endpunkte sind durch Auth-Middleware geschützt; nur der jeweils eigene Datensatz ist zugreifbar.
- Ein Rollenmodell existiert (User, Coach, Partner, Admin, Corporate Admin, Insurance Admin, Physio, Lab Partner) und ist serverseitig durchsetzbar.
- Das bestehende Onboarding-Gating bleibt erhalten, ist aber an den echten Auth-Status gekoppelt; Demo-Reset funktioniert weiter.
- `pnpm run typecheck` ist grün.

## Out of scope
- Consent-Verwaltung und Privacy-Export/Löschung (eigene Aufgabe).
- 2FA/Passkeys (spätere Phase).
- Partner-/Admin-Dashboards (spätere Phase).

## Steps
1. **Auth-Anbieter wählen & einrichten** — Den passenden Auth-Skill befolgen (Replit-managed Clerk bzw. Replit Auth) und serverseitig + in der Expo-App integrieren; Apple/Google Sign-In aktivieren.
2. **User-Verknüpfung** — Beim ersten Login einen `users`-Datensatz anlegen/verknüpfen (Profilbasics: E-Mail, Name, Geburtsdatum optional, Größe, Zeitzone, Land).
3. **Server-Middleware** — Auth-Middleware im API-Server ergänzen, die Identität auflöst und in `req` bereitstellt; alle nicht-öffentlichen Routen schützen.
4. **Rollen** — Rollenfeld + Durchsetzung (Guard pro Route/Rollengruppe) implementieren.
5. **App-Integration** — Login-/Logout-Flow, Session-Persistenz, und Onboarding-Gating an Auth-Status koppeln (siehe `app/(tabs)/_layout.tsx`, `app/onboarding.tsx`).

## Architectural notes
- Keine Secrets im Frontend; Tokens sicher behandeln (Master-Prompt Abschnitt 42).
- Erst den passenden Auth-Skill lesen, bevor implementiert wird — Replit-managed Clerk ist anders konfiguriert als externes Clerk.

## Relevant files
- `artifacts/api-server/src/app.ts`
- `artifacts/api-server/src/routes/index.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/app/onboarding.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `lib/db/src/schema/index.ts`
