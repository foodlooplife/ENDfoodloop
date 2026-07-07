# Wearable-Sync: Dedup, Integritätstest & Score-Ladezustände

## What & Why
Nach einem Delete→Reconnect-Zyklus häufen sich doppelte Rohpayloads in `raw_health_data` an, und es gibt keinen Integrationstest, der beweist, dass Tages-Totale nach Reimport identisch bleiben. Gleichzeitig zeigt die Today-Seite den Score ohne Feedback, während er sich nach einem Sync neu berechnet — ein angemeldeter User sieht den Demo-Score und weiß nicht, ob die Live-Verbindung funktioniert oder gebrochen ist.

## Done looks like
- **Raw-Payload-Dedup (#258):** beim Reimport wird ein vorhandener `raw_health_data`-Eintrag per Upsert (eindeutiger Constraint auf `userId + date + source`) aktualisiert statt ein Duplikat anzuhängen; nach 3 Delete→Reconnect-Zyklen enthält die Tabelle exakt einen Eintrag pro Tag.
- **Delete→Reconnect-Integrationstest (#259):** ein Routentest fährt den vollständigen Zyklus (Import → Verify → Delete → Reimport → Verify) und behauptet, dass alle `daily_health_summary`-Totale und der Score-Output nach dem Reimport bit-identisch sind.
- **"Wird berechnet"-Indikator (#263):** während `serverScore.loading` true ist und der User angemeldet ist, zeigt der Score-Ring auf Today einen subtilen Lade-Shimmer; kein Layout-Shift; respektiert `reduceMotion`.
- **Demo-vs-Live-Kennzeichnung (#278/#279):** wenn der Server-Score noch lädt, erscheint ein ruhiges "wird geladen"-Eyebrow am Orb; nach erfolgreicher Antwort zeigt ein "ECHTE DATEN"-Badge; bei Fehler erscheint eine stille Inline-Notiz mit Retry-Button (#280).
- **Server-Score-Adapter ehrlich (#281):** ein Smoke-Test stellt sicher, dass `serverScoreToScoreResult` für alle Pillars mit leeren `metrics: []` kein Downstream-Crash auslöst; `driver.impact` bleibt als Stub-Wert klar dokumentiert.
- `pnpm --filter @workspace/health-coach run typecheck` und api-server typecheck bestehen.

## Out of scope
- Neue Wearable-Provider-Integrationen.
- Änderungen an der Score-Formel.

## Steps
1. **Raw-Payload-Upsert + Unique-Constraint (#258)** — Migration hinzufügen, die einen Unique-Constraint auf `(user_id, date, source)` in `raw_health_data` setzt; Import-Handler auf Upsert umstellen.
2. **Delete→Reconnect-Integrationstest (#259)** — Vitest-Route-Test, der den vollen Zyklus durchfährt und Tages-Totale vor/nach Reimport vergleicht.
3. **Score-Lade-Shimmer (#263)** — in `app/(tabs)/index.tsx` den Score-Orb während `serverScore.loading` mit einer Reanimated-Shimmer-Opacity animieren.
4. **Demo/Live/Fehler-Badge (#278/#279/#280)** — Zustandsmaschine im Today-Header: `loading` → "wird geladen", `success` → "ECHTE DATEN", `error` → stille Notiz + Retry; streng monochrom.
5. **Adapter-Smoke-Test (#281)** — Test mit leerem Pillar-Payload und stub-Impact gegen `serverScoreToScoreResult`; kein Crash, alle Felder definiert.

## Relevant files
- `artifacts/health-coach/lib/serverScoreAdapter.ts`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/api-server/src/routes/`
- `artifacts/api-server/src/lib/health/`
