# DB-Migration, Shop-Route & echte Betriebskosten

## What & Why
Drei zusammenhängende Probleme blockieren App und Admin Dashboard:
1. Die Spalten `is_demo_account`, `trial_tier`, `trial_ends_at`, `store_entitlement`, `store_entitlement_expires_at` fehlen in der echten DB — `requireAuth` crasht dadurch bei jeder Anfrage (500-Fehler), die gesamte App ist damit offline.
2. Task #485 hat Shop in die Tab-Leiste verschoben, aber mehrere Stellen im App-Code referenzieren noch den alten Stack-Pfad `/shop` statt `/(tabs)/shop`.
3. Die Betriebskosten-Seite im Admin Dashboard zeigt ausschließlich generierte Demo-Daten — der User möchte echte Zahlen sehen.

## Done looks like
- Alle API-Calls (z.B. `/api/scores/history`, `/api/coach/message`) antworten mit 200 statt 500.
- Admin Dashboard lädt Daten für eingeloggte Admins.
- In der App gibt es keinen `No route named "shop"` Fehler mehr; Navigation zum Shop funktioniert von Checkout-Confirmation, Bundle-Detail und Pillar-Screen.
- Die Betriebskosten-Seite zeigt echte Wochendaten: tatsächliche LLM-Call-Counts (aus einer neuen `llm_usage_log`-Tabelle), echte E-Mail-Counts (aus Resend API) und berechnete Kosten basierend auf festen Preisen pro Call — keine Zufallszahlen mehr.

## Out of scope
- Neue Admin-Features.
- UI-Redesign der Betriebskosten-Seite (Layout bleibt identisch, nur die Datenquelle ändert sich).
- Tracking von externen Kosten außerhalb LLM + E-Mail (USDA/OFF sind kostenlos und bleiben es).

## Steps

### Teil 1 — DB-Migration (Sofort-Blocker)
1. **Schema-Diff & Push** — `pnpm --filter @workspace/db run push` gegen die Entwicklungs-DB ausführen. Alle fehlenden Spalten in `users` werden angelegt (`is_demo_account BOOLEAN NOT NULL DEFAULT false`, `trial_tier TEXT`, `trial_ends_at TIMESTAMPTZ`, `store_entitlement TEXT`, `store_entitlement_expires_at TIMESTAMPTZ`). Danach API-Server neu starten und `/api/scores/history` auf 200 prüfen.
2. **Produktions-DB** — Dieselbe Migration via `database` skill (`environment: "production"`) ausführen, damit auch das deployte System wieder funktioniert.

### Teil 2 — Shop-Route-Fix
3. **Referenzen aktualisieren** — In `artifacts/health-coach/app/checkout/confirmation.tsx`, `artifacts/health-coach/app/bundle/[id].tsx` und `artifacts/health-coach/app/pillar/[key].tsx` alle `router.push("/shop")` auf `router.push("/(tabs)/shop")` ändern. Den Coach-Chip-Value in `artifacts/health-coach/lib/coach.ts` ebenfalls anpassen.

### Teil 3 — Echte Betriebskosten
4. **LLM-Usage-Tabelle** — Neue Drizzle-Tabelle `llm_usage_log` anlegen: `id`, `user_id` (nullable, für anonyme Aufrufe), `call_type` (TEXT: `coach_message` | `daily_plan` | `photo_analyze` | `check_in` | `weekly_review`), `tokens_in` (INT), `tokens_out` (INT), `cost_eur` (REAL, berechnet aus festem Preismodell: coach=0.004, daily_plan=0.002, photo=0.020), `created_at`. Migration auf dev + production DB anwenden.
5. **LLM-Calls loggen** — In den bestehenden API-Server-Routen (`/api/coach/message`, `/api/coach/daily-plan`, `/api/coach/check-in`, `/api/coach/weekly-review`, `/api/nutrition/photo-analyze`) nach jedem erfolgreichen LLM-Call einen Eintrag in `llm_usage_log` schreiben (fire-and-forget, kein Fehler wenn es fehlschlägt). Tokens aus dem OpenAI-Response-Objekt (`usage.prompt_tokens`, `usage.completion_tokens`) auslesen.
6. **`/api/admin/costs`-Endpunkt** — Neuer GET-Endpunkt (admin-only) der zurückgibt: (a) LLM-Kosten aggregiert nach Kalenderwochen (letzte 12 Wochen) aus `llm_usage_log`, (b) E-Mail-Counts aus der Resend-API (`GET https://api.resend.com/emails` mit dem vorhandenen Resend-Key, aggregiert nach Sendedatum), (c) Computed KPIs (Gesamtkosten 30d, Kosten/MAU, Topkategorie, Monatsschätzung). OpenAPI-Spec + Zod-Schema hinzufügen und Codegen ausführen.
7. **Frontend verdrahten** — `artifacts/admin-dashboard/src/pages/costs.tsx` die statische Demo-Datengenerierung entfernen und stattdessen den neuen `/api/admin/costs`-Hook (via Orval) nutzen. Loading-/Error-State anzeigen. Solange noch keine LLM-Daten existieren (leere Tabelle) soll die Seite "Noch keine Daten" zeigen statt zu crashen.

## Relevant files
- `lib/db/src/schema/users.ts`
- `lib/db/src/schema/auditLog.ts`
- `artifacts/api-server/src/lib/auth.ts`
- `artifacts/api-server/src/routes/admin.ts`
- `artifacts/api-server/src/routes/coach.ts`
- `artifacts/api-server/src/routes/nutrition.ts`
- `artifacts/api-server/src/lib/coach/llm.ts`
- `artifacts/admin-dashboard/src/pages/costs.tsx`
- `artifacts/health-coach/app/checkout/confirmation.tsx`
- `artifacts/health-coach/app/bundle/[id].tsx`
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/lib/coach.ts`
