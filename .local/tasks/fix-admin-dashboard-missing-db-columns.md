# Fix Admin Dashboard: fehlende DB-Spalten migrieren

## What & Why
Das Admin Dashboard liefert durchgehend 401/500-Fehler, weil `requireAuth` im API-Server auf die Spalte `is_demo_account` in der `users`-Tabelle zugreift — diese existiert aber nicht in der echten Datenbank. Mehrere Spalten wurden zum Drizzle-Schema hinzugefügt, aber nie via `drizzle-kit push` in die DB übertragen. Solange die Migration fehlt, schlägt jede authentifizierte Anfrage fehl und das Admin Dashboard ist vollständig unbenutzbar.

## Done looks like
- `GET /api/admin/overview` antwortet mit 200 (nicht 401/500) für eingeloggte Admin-Nutzer.
- `GET /api/admin/partner-applications` und `/api/admin/content-reports` ebenfalls erreichbar.
- `requireAuth` crasht nicht mehr mit `column "is_demo_account" does not exist`.
- Die Produktionsdatenbank hat alle im Drizzle-Schema definierten `users`-Spalten: `is_demo_account`, `trial_tier`, `trial_ends_at`, `store_entitlement`, `store_entitlement_expires_at`.
- Das Admin Dashboard zeigt Daten an (kein leerer Fehler-Screen mehr).

## Out of scope
- Neue Admin-Features oder UI-Änderungen.
- Role-Management für bestehende Nutzer (Rollen sind schon korrekt im Schema).
- Änderungen an anderen Tabellen als `users`.

## Steps
1. **Schema-Diff prüfen** — `drizzle-kit` gegen die Entwicklungs-DB laufen lassen (`pnpm --filter @workspace/db run push --dry-run` o.ä.) um alle fehlenden Spalten zu identifizieren und sicherzustellen dass nur `users` betroffen ist.
2. **Migration ausführen** — `drizzle-kit push` (oder das im Projekt verwendete Äquivalent) gegen die Entwicklungs-DB anwenden, alle fehlenden Spalten in `users` anlegen (`is_demo_account BOOLEAN NOT NULL DEFAULT false`, `trial_tier TEXT`, `trial_ends_at TIMESTAMPTZ`, `store_entitlement TEXT`, `store_entitlement_expires_at TIMESTAMPTZ`).
3. **Verifikation** — API-Server neu starten, `GET /api/admin/overview` mit einem Admin-Token testen und 200 bestätigen. `requireAuth`-Fehler in den Logs müssen verschwunden sein.
4. **Produktionsdatenbank** — Dieselbe Migration gegen die Production-DB anwenden (via `database` skill mit `environment: "production"`), damit das deployte Admin Dashboard ebenfalls funktioniert.

## Relevant files
- `lib/db/src/schema/users.ts`
- `artifacts/api-server/src/lib/auth.ts`
- `artifacts/admin-dashboard/src/pages/admin.tsx`
