---
title: Premium-Tier & natürlicher Upgrade-Pfad
---
# Premium-Tier & natürlicher Upgrade-Pfad

## What & Why
FoodLoop hat `tier_access`-Felder auf Produkten, aber keinen sichtbaren Unterschied zwischen Free und Premium für den User. Ein klarer, sich natürlich anfühlender Upgrade-Pfad ist der Kern eines Ökosystem-Geschäftsmodells. Premium schaltet mehr Coach-Kapazität, erweiterte Analytik und den vollen Shop-Zugang frei.

## Done looks like
- Profile-Tab zeigt klar den aktuellen Tier (Free / Premium) mit konkreten Unterschieden
- An natürlichen Stellen (z.B. 5. Coach-Nachricht, premium Produkt im Shop, 90-Tage-Verlauf) erscheint ein nicht-aufdringliches Upgrade-Prompt mit klarem Value-Prop
- Premium-Abo über RevenueCat (iOS In-App Purchase) und Stripe (Web/Android) buchbar
- Nach Upgrade: Coach-Limit aufgehoben, 90-Tage-Verlauf sichtbar, alle Shop-Produkte entsperrt
- Free-Tier: 3 Coach-Nachrichten/Tag, 30-Tage-Verlauf, „free"-Produkte

## Out of scope
- Team-/Familien-Abos
- Jährliche vs. monatliche Preisgestaltung (nur monatlich zunächst)
- Gutscheincodes (separates Feature)

## Steps
1. **Tier-Schema im Backend** — User-Tabelle bekommt `subscription_tier` (free/premium) und `subscription_expires_at`; Migrationsskript; API-Endpunkte zum Lesen und Aktualisieren des Tiers
2. **RevenueCat-Integration (iOS)** — RevenueCat SDK einbinden, Produkte konfigurieren, Purchase-Flow im App; `usePurchase`-Hook der den Tier nach Kauf auf dem Server setzt
3. **Tier-Gates im App** — `useTier()`-Hook der den aktuellen Tier aus dem Context liest; Coach-Message-Limiter, Verlaufs-Gate (30 vs. 90 Tage), Shop-Produkt-Lock-Overlay für premium-only Artikel
4. **Upgrade-Prompts an natürlichen Punkten** — Nicht-modales Sheet-Prompt erscheint beim 4. Coach-Tap/Tag, beim Tippen auf ein locked Produkt, und beim Versuch den 31+-Tage-Verlauf zu sehen
5. **Premium-Sektion im Profile-Tab** — Klare Tier-Anzeige mit Benefits-Liste; „Upgrade"-Button; für bestehende Premium-User: Abo-Verwaltung via `Linking.openURL` zu den iOS-Einstellungen

## Relevant files
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/api-server/src/routes/`
- `lib/db/src/schema/users.ts`