# API-Fundament & Datenmodell

## What & Why
FoodLoop ist heute eine rein lokale Demo (AsyncStorage, deterministische Demo-Daten, kein Backend-Zugriff). Phase 1 macht daraus eine echte backend-getriebene Health-App. Diese Aufgabe legt das gemeinsame Fundament: das zentrale Health-Datenmodell in der Datenbank, die OpenAPI-Vertragsstruktur für alle Phase-1-Endpunkte und die modulare Ordnerstruktur im API-Server. **Alle anderen Phase-1-Aufgaben bauen darauf auf.**

## Done looks like
- Eine echte PostgreSQL-Datenbank ist eingerichtet und über das `@workspace/db`-Lib erreichbar.
- Das Health-Datenmodell existiert als Drizzle-Schema mit Tabellen: `users`, `health_connections`, `raw_health_data`, `health_metrics`, `daily_health_summary`, `scores`, `recommendations`, `consents`, `partner_events`, `purchases` (Felder gemäß Master-Prompt Abschnitt 6).
- Migrationen sind angewendet; `pnpm --filter @workspace/db run push` läuft fehlerfrei gegen die DB.
- Die OpenAPI-Spec (`lib/api-spec/openapi.yaml`) ist um die Tag-/Schema-Gerüste für die Phase-1-Bereiche erweitert (health, scores, coach, recommendations, consent, connect, shop, community, partner) und `pnpm --filter @workspace/api-spec run codegen` generiert Zod-Schemas + React-Query-Hooks fehlerfrei.
- Der API-Server hat eine modulare Router-Struktur (eigene Route-Module pro Bereich), eingehängt in den Haupt-Router; `/api/healthz` funktioniert weiter.
- `pnpm run typecheck` ist grün.

## Out of scope
- Konkrete Geschäftslogik der Endpunkte (kommt in den jeweiligen Folge-Aufgaben).
- Auth, Consent-Logik, Health-Import-Logik, Score-Berechnung im Backend (eigene Aufgaben).
- Native HealthKit/Health-Connect-Anbindung.

## Steps
1. **Datenbank bereitstellen** — Replit-PostgreSQL gemäß `database`-Skill einrichten und `DATABASE_URL` verfügbar machen.
2. **Drizzle-Schema** — Alle Kern-Tabellen aus Abschnitt 6 des Master-Prompts als getrennte Schema-Dateien anlegen (eine Tabelle pro Datei), inkl. Insert-Schemas/Typen, und über `lib/db/src/schema/index.ts` exportieren. Verschlüsselungs-relevante Token-Felder als `*_encrypted` vorsehen.
3. **Migration anwenden** — Schema via drizzle-kit pushen und Erreichbarkeit prüfen.
4. **OpenAPI-Gerüst** — Tags + Komponenten-Schemas für die Phase-1-Bereiche in `openapi.yaml` ergänzen (zunächst Datentypen/Schemas, Endpunkt-Details folgen in den Folge-Aufgaben), Codegen ausführen.
5. **Server-Modulstruktur** — Pro Bereich ein Router-Modul in `artifacts/api-server/src/routes/` anlegen und im Haupt-Router registrieren; Pino-Logging (`req.log`) beibehalten, kein `console.log`.

## Architectural notes
- Contract-first beibehalten: niemals generierte Dateien von Hand editieren; immer `openapi.yaml` ändern und Codegen laufen lassen.
- Health-, Shop-, Partner- und Analytics-Daten logisch getrennt halten (DSGVO, Master-Prompt Abschnitt 9).

## Relevant files
- `lib/db/src/schema/index.ts`
- `lib/db/src/index.ts`
- `lib/db/drizzle.config.ts`
- `lib/db/package.json`
- `lib/api-spec/openapi.yaml`
- `lib/api-spec/orval.config.ts`
- `artifacts/api-server/src/app.ts`
- `artifacts/api-server/src/routes/index.ts`
- `artifacts/api-server/src/routes/health.ts`
- `artifacts/api-server/src/lib/logger.ts`
