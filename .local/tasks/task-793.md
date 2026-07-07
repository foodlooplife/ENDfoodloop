---
title: Score-Feedback-Kreislauf: Shop & Bookings
---
# Score-Feedback-Kreislauf: Shop & Bookings

## What & Why
Käufe und gebuchte Sessions sollen nicht im Nichts verschwinden — sie müssen sichtbar in den Score-Kreislauf zurückfließen. Ein Supplement-Kauf erscheint als trackbares Ereignis im entsprechenden Pillar; eine gebuchte Yoga-Session taucht im Move/Recover-Tracking auf. So erlebt der User, dass jede Aktion eine messbare Wirkung hat.

## Done looks like
- Nach einem Shop-Kauf (oder im Bestellverlauf) gibt es einen „Im Pillar verfolgen"-Button, der einen neuen Tracking-Eintrag im passenden Pillar anlegt (z.B. Supplement → Fuel, Session → Recover)
- Nach einer Buchung erscheint die Session automatisch als Vorschlag im entsprechenden Pillar-Track-Screen
- Die Coach-Karte auf dem Home-Screen erwähnt aktive „Loops" (z.B. „Du nimmst seit 3 Tagen Magnesium — dein Fuel-Score hat reagiert")
- Kein neuer Score-Berechnungsweg — das `scoreEngine` bleibt unverändert; nur Tracking-Einträge werden vorausgefüllt

## Out of scope
- Automatisches Score-Boost durch Käufe (der Score bleibt deterministisch und beeinflusst sich nur durch echte Metriken)
- Push-Notifications für Tracking-Erinnerungen (separates Feature)

## Steps
1. **Produkt → Pillar-Mapping** — Jedes Produkt hat bereits `pillar`-Felder; definiere eine Mapping-Tabelle die `shop_products.pillar` auf den passenden Pillar-Tracking-Typ abbildet (z.B. `fuel` → Nahrungsergänzungsmittel-Eintrag)
2. **„Loop aktivieren"-CTA im Shop** — Nach erfolgreicher Bestellung zeigt die Bestätigungsseite je Artikel einen „Im Pillar verfolgen"-Button; Tap schreibt einen vorausgefüllten Tracking-Vorschlag in den FoodLoopContext
3. **Buchung → Pillar-Vorschlag** — Nach Buchungsbestätigung wird ein pending Tracking-Vorschlag für das Booking-Datum in den Context geschrieben; der Pillar-Track-Screen zeigt ihn als Karte oben an
4. **Coach-Loop-Karte** — Wenn der User einen aktiven Loop hat (≥2 Tage konsekutiv geloggt), ergänzt die deterministische Coach-Karte einen Loop-Hinweis (via `lib/coach.ts`, kein LLM-Aufruf)

## Relevant files
- `artifacts/health-coach/lib/scoreEngine.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/health-coach/app/pillar/[key].tsx`
- `lib/db/src/schema/shop.ts`
- `lib/db/src/schema/bookings.ts`