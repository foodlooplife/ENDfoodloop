# Privacy & Security Hardening: Logs, Telemetry, Nutrition-Ratelimit & Analytics-Guard

## What & Why
Vier Sicherheits-/Datenschutz-Lücken auf dem Server: Crash-Reports auf dem unauthentifizierten `/api/telemetry`-Endpoint sind nicht durch einen Test abgesichert (ein manipulierter Payload könnte Health-Daten einschleusen), die öffentlichen Nutrition-Endpunkte haben kein Rate-Limit und können USDA-Quotas verbrennen, Pino-Structured-Logs haben keinen Guard gegen versehentliches Health-Daten-Logging, und die Server-Analytics-Definitionen haben kein Compile-Time-Guard gegen Health-Key-Leaks.

## Done looks like
- **Telemetry-Scrub-Test (#271):** ein Integrationstest sendet einen absichtlich manipulierten `POST /api/telemetry`-Payload mit Health-Feldern (`hrv`, `recoveryScore`) und behauptet, dass der gespeicherte/weitergeleitete Event diese Keys nicht enthält; bestehender `scrub.ts`-Mechanismus wird bestätigt.
- **Nutrition-Rate-Limit (#272):** `GET /nutrition/search` und `GET /nutrition/barcode` sind durch ein In-Memory-Rate-Limit (z.B. 60 Req/Min pro IP) geschützt; Überschreitung gibt `429` mit `Retry-After`-Header zurück; kein API-Key für Clients notwendig.
- **Server-Analytics Compile-Time-Guard (#282):** die Server-seitigen Analytics-Event-Typ-Definitionen (`src/lib/analytics.ts` oder äquivalent) haben ein TypeScript-Template-Literal-Guard analog zum App-Guard, der Health-klingende Property-Namen zur Compile-Zeit ablehnt; bestehende Runtime-Scrubber bleiben zusätzlich aktiv.
- **Pino-Log-Leak-Test (#283):** ein Unit-Test simuliert ein Route-Handler, das versehentlich ein Objekt mit Health-Keys (`score`, `hrv`, `sleepDuration`) loggt, und behauptet, dass der strukturierte Log-Output diese Keys nicht enthält oder als `[REDACTED]` erscheint; ein `pino`-Serializer-Hook oder Middleware implementiert die Redaktion.
- `pnpm --filter @workspace/api-server run typecheck` und Tests bestehen.

## Out of scope
- Externe WAF oder Cloud-Rate-Limiting.
- Änderungen an der Sentry-Integration (bereits geprüft).
- Client-seitige Analytics (bereits durch App-Guard abgesichert).

## Steps
1. **Telemetry-Scrub-Integrationstest (#271)** — Vitest-Route-Test mit manipuliertem Payload; bestehender `scrub.ts`-Pfad wird end-to-end verifiziert; kein neuer Code notwendig, nur der Test.
2. **Nutrition-Rate-Limit (#272)** — leichtgewichtiges In-Memory-Rate-Limit (sliding window, per-IP) als Express-Middleware auf `GET /nutrition/search` und `GET /nutrition/barcode`; `429`-Response mit `Retry-After`.
3. **Server-Analytics-Compile-Guard (#282)** — Template-Literal-Typ-Guard in den Server-Analytics-Event-Definitionen, der Health-Substring-Matches ablehnt; bestehende Tests erweitern.
4. **Pino-Log-Redaktion + Test (#283)** — Pino-Serializer oder Middleware, die Health-Keys in `req.log`-Output redaktiert; Unit-Test bestätigt Redaktion für einen vollständigen `ScoreResult`-Dump.

## Relevant files
- `artifacts/api-server/src/lib/scrub.ts`
- `artifacts/api-server/src/lib/scrub.test.ts`
- `artifacts/api-server/src/routes/telemetry.ts`
- `artifacts/api-server/src/routes/nutrition.ts`
- `artifacts/api-server/src/lib/analytics.deletion.test.ts`
