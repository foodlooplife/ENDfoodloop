---
title: Partner-Kontext im App sichtbar machen
---
# Partner-Kontext im App sichtbar machen

## What & Why
Partner sind aktuell nur im Partner-Dashboard sichtbar — der User sieht sie nie im Zusammenhang mit seinem Score oder seinen Zielen. Partner sollen als Teil des FoodLoop-Ökosystems wahrnehmbar sein: Wer bucht, sieht welchen Pillar-Einfluss ein Studio oder Coach hat. Wer ein Partnerprodukt kauft, sieht den Partner dahinter. Der Connect-Tab wird zum echten Partner-Verzeichnis mit Pillar-Relevanz.

## Done looks like
- Booking-Bestätigung und Buchungsverlauf zeigen: Partnername, Pillar-Tag (z.B. „Recover"), kurze Beschreibung
- Shop-Produkte mit `partner_id` zeigen eine kleine Partner-Badge mit Logo/Name
- Connect-Tab (Discover) enthält eine scrollbare „Partner"-Sektion: Karten mit Partnernamen, Pillar-Farbtag (monochrom: Icon), Kurzbeschreibung, „Buchen"-Button
- Tippen auf einen Partner öffnet ein Partner-Profil-Sheet mit allen verfügbaren Produkten und Sessions

## Out of scope
- Partner-eigene Landing Pages oder Microsites
- Öffentliches Partner-Verzeichnis außerhalb der App
- Bewertungen / Reviews

## Steps
1. **Partner-Profil-Endpunkt** — Neuer API-Endpunkt `GET /api/partners` der aktive Partner mit name, pillar, description, logo_url zurückgibt; Daten kommen aus einem neuen `partners`-Eintrag (oder aus bestehenden `shop_products.partner_id`-Referenzen im ersten Schritt)
2. **Partner-Badge in Produktkarten** — Shop-Produktkarten im App zeigen bei `partner_id ≠ null` eine kleine Badge mit Partnernamen; Tap öffnet das Partner-Sheet
3. **Partner-Profil-Sheet** — Wiederverwendbares Bottom-Sheet das alle Produkte und Buchungsoptionen des Partners listed
4. **Booking-Karte mit Partner-Kontext** — Buchungsbestätigung und History-Einträge zeigen Pillar-Icon + Partnerinfo
5. **Connect-Tab Partner-Sektion** — Neue Sektion in `app/(tabs)/discover.tsx` unter der bestehenden Studio-Map; rendert Partner-Karten aus dem neuen Endpunkt

## Relevant files
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/api-server/src/routes/`
- `lib/db/src/schema/shop.ts`
- `lib/db/src/schema/bookings.ts`
- `artifacts/partner-dashboards/`