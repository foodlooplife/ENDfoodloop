# API-Server CI: Typecheck-Fixes & vollständige Test-Ausführung

## What & Why
`pnpm --filter @workspace/api-server run typecheck` ist dauerhaft rot durch veraltete Billing-Test-Fixtures und selbstreferenzierende Mock-Chains mit implizitem `any`. Gleichzeitig laufen die Vitest-Route-/Integration-Tests (`src/routes/__tests__/**`) nicht im normalen `pnpm test`-Script, sondern nur manuell. Beides zusammen macht den Typecheck-Gate wertlos und lässt echte Regressionen unbemerkt durchschlüpfen.

## Done looks like
- **Typecheck ist grün (#257/#264/#268/#285):** alle vier billing-Test-Dateien (`billing.test.ts`, `billing-webhook.test.ts`, `billing-expiry.test.ts`, `billing-sync.test.ts`) typisieren sauber — Mock-Chains haben explizite Typ-Annotationen, User-Fixtures enthalten alle aktuell benötigten Spalten (`dateOfBirth`, `gender`, `height`, `timezone`, `country`); `pnpm --filter @workspace/api-server run typecheck` ist vollständig grün.
- **Route-Tests laufen in CI (#284):** das `test`-Script in `@workspace/api-server/package.json` schließt sowohl die Node-test-runner-Tests (`src/lib/**`) als auch die Vitest-Route-Tests (`src/routes/__tests__/**`) ein; beide Suiten laufen mit einem einzigen `pnpm --filter @workspace/api-server run test` und produzieren zusammengefasste Ergebnisse.
- Kein Produktionscode wird geändert — ausschließlich Testinfrastruktur und Fixture-Typen.

## Out of scope
- Neue Tests schreiben (nur bestehende zum Laufen bringen).
- Änderungen an der Billing-Logik.

## Steps
1. **Billing-Fixture-Typen reparieren** — Fehlende Pflichtfelder (`dateOfBirth`, `gender`, `height`, `timezone`, `country`) in allen User-Fixture-Hilfsfunktionen der Billing-Test-Dateien ergänzen; explizite Typ-Annotationen für `db*Chain`-Mocks hinzufügen, um das implizite `any` zu eliminieren.
2. **Route-Test-Script vereinen (#284)** — `package.json` von `@workspace/api-server` so anpassen, dass `pnpm test` sowohl `node --test` (lib-Tests) als auch `vitest run` (route-Tests) ausführt; sicherstellen, dass beide Suiten bei CI-Ausführung exitcode 0 oder 1 zurückgeben.

## Relevant files
- `artifacts/api-server/src/lib/billing.test.ts`
- `artifacts/api-server/src/lib/__tests__/billing-webhook.test.ts`
- `artifacts/api-server/src/lib/__tests__/billing-expiry.test.ts`
- `artifacts/api-server/src/routes/__tests__/billing-sync.test.ts`
- `artifacts/api-server/package.json`
