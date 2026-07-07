# Consent-Management & Privacy-Center

## What & Why
Gesundheitsdaten dürfen nur mit Einwilligung verarbeitet werden. FoodLoop hat bereits einen Privacy-Center mit Consent-Blöcken A–G (lokal). Diese Aufgabe macht Consent serverseitig verbindlich: jede sensible Verarbeitung (Health-Import, KI, Partner, Shop-Empfehlungen) prüft echten Consent, und Nutzer können ihre Daten exportieren und ihr Konto löschen (DSGVO).

## Done looks like
- Consents werden serverseitig in der `consents`-Tabelle gespeichert (consent_type, status, scope, legal_text_version, granted_at/revoked_at) und versioniert.
- Der bestehende Privacy-Center (A–G) liest/schreibt echte Consents über die API statt nur lokalen State; Datenquellen-Liste spiegelt echten Verbindungsstatus.
- Endpunkte vorhanden: Consents lesen, gewähren, widerrufen; Datenexport; Konto-/Datenlöschung.
- Eine wiederverwendbare Consent-Prüfung im Server blockiert sensible Operationen ohne gültigen Consent (greift später in Health-Import, Coach, Shop).
- Audit-Einträge für Consent-Änderungen werden geschrieben.
- `pnpm run typecheck` ist grün.

## Out of scope
- Die konkrete Health-Import-/Coach-/Shop-Logik selbst (eigene Aufgaben) — hier nur die Consent-Gate-Funktion bereitstellen.
- Partner-/Versicherungs-/Corporate-Consent-Flows über das Basismodell hinaus.

## Steps
1. **Consent-Endpunkte** — In der OpenAPI-Spec definieren und im Server implementieren: Consents auflisten/gewähren/widerrufen; Zod-validiert.
2. **Privacy-Export & Löschung** — Endpunkte für Datenexport (strukturierter Export der Nutzerdaten) und Konto-/Datenlöschung implementieren; in der App über Profile → Privacy Center erreichbar machen.
3. **Consent-Gate** — Eine Server-Hilfsfunktion/Middleware, die vor sensiblen Operationen den passenden Consent-Typ prüft.
4. **App-Anbindung** — Privacy-Center (`profile.tsx`) und Datenquellen an die echten Consent-/Connection-Daten koppeln; bestehende A–G-Bedeutungen aus `demoData.ts` als Consent-Typen übernehmen.
5. **Audit** — Consent-Änderungen protokollieren.

## Architectural notes
- Health-Daten nicht ohne Consent an KI/Analytics/Partner geben (Master-Prompt Abschnitt 9). Getrennte Datenbereiche respektieren.

## Relevant files
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/api-server/src/routes/index.ts`
- `lib/api-spec/openapi.yaml`
- `lib/db/src/schema/index.ts`
