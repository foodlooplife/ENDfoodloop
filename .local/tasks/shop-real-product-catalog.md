# Shop: Echte Produktdatenbank & Order-Backend

## What & Why
Aktuell kommen alle Shop-Produkte aus `demoData.ts`. Die App braucht eine echte Produktdatenbank im Backend, damit Admin-Nutzer Produkte pflegen können, Orders serverseitig gespeichert werden und der `shopEngine` denselben Katalog wie das Backend nutzt — echter Commerce statt Simulation.

## Done looks like
- Admin kann Produkte im Admin-Dashboard anlegen, bearbeiten und deaktivieren
- App lädt Produkte vom API (`GET /api/shop/products`) statt aus `demoData.ts`; Demo-Daten bleiben Fallback bei Netzfehler
- Checkout-Abschluss schreibt eine echte Order in die DB (`POST /api/shop/orders`); die Confirmation-Screen zeigt die echte Order-ID
- Die ~60 Demo-SKUs aus `demoData.ts` sind als DB-Seed migriert und direkt beim ersten App-Start verfügbar
- `shopEngine.ts` bleibt deterministisch und score-getriggert — nur die Datenquelle wechselt

## Out of scope
- Echte Zahlungsabwicklung (Stripe-Checkout für Shop-Produkte, nicht Abos)
- Bestandsverwaltung / Lager
- Lieferstatus-Tracking
- Partnerabrechnung

## Steps
1. **DB-Schema: `products` und `orders`** — Neue Tabellen in `lib/db/src/schema/`: `products` (id, name, description, price, currency, category, triggerTags, pillarKeys, imageUrl, isService, active, partnerId optional) und `orders` mit `order_items`. Migration als inline-Migration anhängen.

2. **OpenAPI-Erweiterung** — In `lib/api-spec/openapi.yaml` die Endpunkte `/api/shop/products` (GET, mit optionalem Score-Context-Query für Pillar-Filterung) und `/api/shop/orders` (POST) definieren; Codegen ausführen.

3. **API-Routes füllen** — `artifacts/api-server/src/routes/shop.ts` implementieren: GET products (aktive Produkte, optional nach `pillar` gefiltert), POST orders (User-ID aus Auth, Items + Adresse + Zahlungsmethode, gibt Order-ID zurück).

4. **DB-Seed aus Demo-Daten** — Die ~60 Produkt-SKUs aus `lib/demoData.ts` als typsicheres Seed-Script in `scripts/` migrieren, das beim Post-Merge-Setup einmal läuft (idempotent per `ON CONFLICT DO NOTHING`).

5. **App: `shopServices.ts` auf API umstellen** — `localProductProvider` durch einen API-Provider ersetzen, der `GET /api/shop/products` aufruft. Demo-Daten bleiben statischer Fallback bei Netzfehler oder fehlendem Consent.

6. **App: Checkout postet echte Order** — `app/checkout/confirmation.tsx` ruft `POST /api/shop/orders` auf; echte Order-ID und Bestätigungscode werden angezeigt. Adressdaten werden nicht persistent gespeichert (bestehende Policy beibehalten).

7. **Admin: Produktverwaltung** — Im Admin-Dashboard (`artifacts/admin-dashboard`) eine neue Seite für Produkte: Liste mit Status, Formular zum Anlegen/Bearbeiten (Name, Preis, Kategorie, triggerTags, Pillar-Zuordnung, Bild-URL, aktiv/inaktiv).

8. **Tests** — Route-Test für `GET /api/shop/products` und `POST /api/shop/orders` (validiert Schema, Auth-Pflicht, Fehlerfall); sicherstellen, dass `shopEngine` identische Ergebnisse mit DB-Produkten liefert.

## Relevant files
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/lib/shopEngine.ts`
- `artifacts/health-coach/lib/shopServices.ts`
- `artifacts/health-coach/app/checkout/address.tsx`
- `artifacts/health-coach/app/checkout/payment.tsx`
- `artifacts/health-coach/app/checkout/confirmation.tsx`
- `artifacts/api-server/src/routes/shop.ts`
- `artifacts/api-server/src/routes/index.ts`
- `lib/db/src/schema/purchases.ts`
- `lib/db/src/schema/index.ts`
- `lib/db/src/runMigrations.ts`
- `lib/api-spec/openapi.yaml`
- `artifacts/admin-dashboard/src/`
