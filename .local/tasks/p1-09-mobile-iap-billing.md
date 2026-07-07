# Apple In-App Purchase & Google Play Billing

## What & Why
Digitale Premium-Abos (Athlete, digitaler Longevity-Anteil) müssen auf iOS über Apple In-App Purchase und auf Android über Google Play Billing laufen (App-Store-Compliance). Diese Käufe spiegeln das in der Stripe-Aufgabe definierte Entitlement-Modell, damit der Premium-Status quellenübergreifend konsistent ist.

## Done looks like
- Nutzer können das passende Tier per Apple IAP (iOS) bzw. Google Play Billing (Android) kaufen und "Käufe wiederherstellen".
- Kaufbelege werden serverseitig validiert und auf denselben Entitlement-Status gemappt, den auch Stripe setzt (`purchases` + Entitlement).
- Billing-Events aktualisieren den Status zuverlässig; Premium-Gating funktioniert unabhängig von der Kaufquelle.
- `pnpm --filter @workspace/health-coach run typecheck` ist grün.

## Out of scope
- Stripe-Web-Checkout selbst (eigene Aufgabe) — hier wird dessen Entitlement-Modell wiederverwendet.
- Verkauf physischer Produkte.

## Steps
1. **IAP/Billing-Anbindung** — Die passende Expo-/RevenueCat-konforme Lösung über den `monetization`/`revenuecat`- bzw. Store-Skill einbinden; Produkte für die Tiers anlegen.
2. **Kauf- & Restore-Flow** — In-App-Kauf, Restore und Plananzeige umsetzen.
3. **Belegvalidierung** — Serverseitige Validierung der Apple/Google-Belege; Mapping auf den gemeinsamen Entitlement-Status.
4. **Konsistenz** — Sicherstellen, dass Stripe- und Store-Käufe denselben Premium-Status erzeugen; Gating prüft nur das Entitlement.

## Architectural notes
- **Realität:** IAP/Billing funktionieren nur in einem nativen Dev-/EAS-Build auf echten Geräten/Store-Konten, nicht in Expo Go/Replit-Preview. Store-Entwicklerkonten erforderlich.

## Relevant files
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/api-server/src/routes/index.ts`
- `lib/db/src/schema/index.ts`
- `lib/api-spec/openapi.yaml`
