# Stripe-Abos (Free / Athlete / Longevity)

## What & Why
FoodLoop braucht ein Monetarisierungs-Fundament mit den geplanten Tiers Free, Athlete und Longevity. Stripe liefert Checkout, Abos, Rechnungen, Coupons und Webhooks und ist die "source of truth" für Berechtigungen (Entitlements), die später auch von Apple IAP / Google Play Billing gespiegelt werden.

## Done looks like
- Drei Tiers (Free, Athlete, Longevity) sind als Stripe-Produkte/Preise modelliert; Nutzer können ein kostenpflichtiges Tier abonnieren (Checkout) und ihren Plan sehen.
- Stripe-Webhooks aktualisieren serverseitig den Abo-/Entitlement-Status pro Nutzer (`purchases` + ein Entitlement-Status).
- Premium-Funktionen sind serverseitig anhand des Entitlements gate-bar; die App zeigt den aktuellen Plan + Upgrade-Pfad.
- Refunds/Coupons/Rechnungen über Stripe abgebildet; Fehler sauber behandelt.
- `pnpm run typecheck` ist grün.

## Out of scope
- Mobile In-App-Käufe (Apple IAP / Google Play) — eigene Aufgabe, spiegelt das hier definierte Entitlement-Modell.
- Shop für physische Produkte (Shopify) — spätere Phase.

## Steps
1. **Provider-Setup** — Den `stripe`-Skill (über `monetization`) befolgen; Produkte/Preise für die drei Tiers anlegen.
2. **Checkout** — Serverseitige Checkout-/Billing-Endpunkte bauen; App-Flow zum Abonnieren + Plananzeige.
3. **Webhooks & Entitlements** — Webhook-Verarbeitung für Abo-Lebenszyklus; Entitlement-Status pro Nutzer persistieren.
4. **Gating** — Wiederverwendbares serverseitiges Entitlement-Gate für Premium-Funktionen + App-seitige Anzeige/Upgrade-CTA.

## Architectural notes
- Live-Stripe braucht Konto + Keys (per `environment-secrets`/Integration). Webhook-Secret sicher ablegen.
- Klar trennen, was über Apple/Google laufen MUSS (digitale Abos) vs. Stripe (Web/B2B) — siehe nachgelagerte IAP-Aufgabe.

## Relevant files
- `artifacts/api-server/src/routes/index.ts`
- `artifacts/api-server/src/app.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `lib/api-spec/openapi.yaml`
- `lib/db/src/schema/index.ts`
