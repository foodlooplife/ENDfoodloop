# Connect: Echtes Booking-Backend & Zeitfenster

## What & Why
Buchungen in Connect landen aktuell nur lokal im `ConnectStore` — kein Backend, keine Persistenz, keine Bestätigung. Partner haben zwar ein `profileAvailability`-JSON, aber es gibt keine Zeitfenster-API und keine Buchungsverwaltung. Dieser Task verdrahtet den kompletten Buchungskreislauf: Nutzer bucht → Server speichert → Partner sieht die Buchung im Dashboard.

## Done looks like
- `book.tsx` postet die Buchung an `POST /api/connect/bookings`; die Confirmation zeigt eine echte Buchungs-ID / Bestätigungscode
- Nutzer sieht alle eigenen Buchungen (vergangene + anstehende) in einem Buchungshistorie-Screen
- Partner sieht eingehende Buchungen im Partner-Dashboard und kann sie bestätigen oder ablehnen
- `GET /api/connect/partners/:id/slots` liefert buchbare Zeitfenster aus dem `profileAvailability`-JSON des Partners
- Connect-Partner-Listings kommen weiterhin aus der echten DB (`partner_applications` mit `status='approved'`); Demo-Fallback bleibt für Netzfehler
- Stornierung durch den Nutzer (`PATCH /api/connect/bookings/:id/cancel`) funktioniert und aktualisiert den Status im Dashboard

## Out of scope
- Echtzeit-Slot-Blockierung / Kapazitätsmanagement (kein Overbooking-Schutz in v1)
- Zahlungsabwicklung für Buchungen (Wallet-Integration kommt später)
- Automatische Erinnerungs-Push-Benachrichtigungen
- Videokonferenz-Links für Online-Sessions

## Steps
1. **DB-Schema: `bookings`** — Neue Tabelle in `lib/db/src/schema/bookings.ts`: id, userId, partnerId, sessionDate (date), sessionTime (text), sessionType (text), status (enum: pending/confirmed/cancelled/completed), notes, confirmationCode (generierter Short-Code), createdAt. Migration anhängen.

2. **OpenAPI-Erweiterung** — In `lib/api-spec/openapi.yaml` definieren: `GET /api/connect/partners/:id/slots` (gibt verfügbare Zeitfenster aus `profileAvailability` zurück), `GET /api/connect/bookings` (Nutzer-Buchungshistorie), `POST /api/connect/bookings`, `PATCH /api/connect/bookings/:id/cancel`. Codegen ausführen.

3. **API-Routes: `connect.ts` füllen** — Endpunkte implementieren: Slots-Berechnung aus `profileAvailability`-JSON (welche Wochentage/Zeiten sind buchbar), POST legt Buchung an und gibt Bestätigungscode zurück, GET gibt Nutzerbuchungen zurück, PATCH setzt Status auf `cancelled`.

4. **App: `book.tsx` auf API umstellen** — `confirm()` ruft `POST /api/connect/bookings` auf statt lokalem `addBooking`. Bei Erfolg: Bestätigungsscreen mit echter Buchungs-ID. Kalendereintrag bleibt wie bisher.

5. **App: Buchungshistorie-Screen** — Neuer Screen `app/bookings.tsx` (oder als Tab in Connect): listet eigene Buchungen (anstehend / vergangen), zeigt Status und ermöglicht Stornierung. Nutzt `GET /api/connect/bookings`.

6. **Partner-Dashboard: Buchungsverwaltung** — Neue Seite im Partner-Dashboard (`artifacts/partner-dashboards`): eingehende Buchungen mit Status, Bestätigungsaktion und Ablehnungsaktion. Status-Updates gehen an `PATCH /api/partner/bookings/:id/status` (partner-auth-geschützt).

7. **Tests** — Route-Tests für POST bookings (Auth-Pflicht, Schema-Validierung, Bestätigungscode-Format), GET slots (korrekte Zeitfenster-Berechnung aus `profileAvailability`-JSON), PATCH cancel (nur eigene Buchungen).

## Relevant files
- `artifacts/health-coach/app/book.tsx`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/components/connect/PartnerMap.tsx`
- `artifacts/health-coach/components/connect/ExploreGrid.tsx`
- `artifacts/api-server/src/routes/connect.ts`
- `artifacts/api-server/src/routes/connectPartners.ts`
- `artifacts/api-server/src/routes/partner.ts`
- `artifacts/api-server/src/routes/index.ts`
- `lib/db/src/schema/partnerApplications.ts`
- `lib/db/src/schema/partnerEvents.ts`
- `lib/db/src/schema/index.ts`
- `lib/db/src/runMigrations.ts`
- `lib/api-spec/openapi.yaml`
- `artifacts/partner-dashboards/src/`
