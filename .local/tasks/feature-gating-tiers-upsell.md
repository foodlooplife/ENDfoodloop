# Versionen, Feature-Gates, Demo-Tier & Upselling

## What & Why
FoodLoop braucht ein vollständiges Subscription-System mit vier Tiers (Free / Athlete / Longevity / Demo), einer zentralen Feature-Matrix mit 34 Feature-Keys, feature-spezifischen Upsell-Modals, einer Pricing-Page und einem Locked-State-System. Das bestehende System hat bereits `free | athlete | longevity` Tiers, `requireEntitlement`-Middleware, `UpgradeGate`-Komponente und Stripe+RevenueCat-Integration — diese werden erweitert, nicht ersetzt. Der Demo-Account schaltet alles frei, ohne echte Zahlungen auszulösen.

## Done looks like
- `demo` ist ein vollwertiger Tier in DB, Billing-Reconciliation und `TIER_RANK` (Rang 3, schlägt alles)
- Eine einzige Datei `featureAccess.ts` definiert alle 34 `FeatureKey`s und die Tier-Matrix; `canAccessFeature(tier, key)` gibt für `demo` immer `true` zurück
- `UpgradeGate` nimmt ein `featureKey`-Prop und zeigt ein feature-spezifisches Modal (Name, Beschreibung, benötigter Tier, Preis, CTA) statt einer generischen Karte
- Gesperrte Features sind sichtbar (Blur + Lock-Icon + Tap-to-Upsell), nicht versteckt
- Pricing-Screen (`/pricing`) im Apple-B&W-Design: drei Karten (Free / Athlete €11,99 / Longevity €99), Athlete als „Empfohlen" markiert, Longevity als „Most Advanced", Feature-Vergleich, Add-ons-Sektion
- Feature-Badges (`Included` / `Requires Athlete` / `Requires Longevity` / `Demo Enabled` / `Coming Soon`) erscheinen auf relevanten Feature-Cards und Pillar-Screens
- Trial-System: Server speichert `trialEndsAt`, App zeigt ein Banner „Dein Athlete-Trial endet in X Tagen" mit CTA
- Dev-only Admin-Endpunkt `POST /api/admin/set-tier` setzt einen User-Tier manuell
- Demo-Account (`demo@foodloop.life`) gibt in `canAccessFeature()` immer `true` zurück; Shop-Buttons zeigen „Demo Mode – keine echte Bestellung"

## Out of scope
- Echter Checkout-Flow (Stripe/RevenueCat werden nur architektonisch vorbereitet, kein neuer Live-Checkout)
- Neue Demo-Datensätze für Longevity-Features (Biological Age, CGM, EKG) — bestehende Demo-Daten werden genutzt
- Community-Tier-Gating (Connect/Community bleibt wie bisher)
- Neue Onboarding-Schritte für Tier-Auswahl

## Steps

1. **Demo-Tier im DB-Schema & Billing** — `demo` zu `ENTITLEMENT_TIERS` in `lib/db/src/schema/users.ts` hinzufügen, `TIER_RANK` in `billing.ts` auf `{ free:0, athlete:1, longevity:2, demo:3 }` erweitern; `reconcileEntitlement` gibt `demo` zurück wenn `user.isDemoAccount === true` (neues Boolean-Feld); Migration schreiben. `useEntitlement` im App-Client wird angepasst: wenn API-Response `tier: "demo"` liefert, wird das korrekt gemappt.

2. **Zentrale Feature-Matrix (`featureAccess.ts`)** — Neue Datei `artifacts/health-coach/lib/featureAccess.ts` mit dem vollständigen `FeatureKey`-Union-Type (alle 34 Keys aus dem Prompt), dem `FEATURE_MATRIX`-Objekt das pro Feature `tiers: EntitlementTier[]` + `label: string` + `requiredTier: "athlete" | "longevity" | null` definiert, und `canAccessFeature(tier, key)` (demo → immer true). Keine Feature-Checks dürfen direkt auf Tier-Strings vergleichen — alle müssen diese Funktion aufrufen.

3. **Feature-spezifische Upsell-Modals** — `UpgradeGate.tsx` wird umgeschrieben: akzeptiert `featureKey: FeatureKey` statt generischem `feature`-String; rendert ein Bottom-Sheet-Modal mit Feature-Name, Beschreibung aus `FEATURE_MATRIX`, dem benötigten Tier + Preis (`€11,99/Monat` oder `€99/Monat`), CTA „Upgrade zu Athlete/Longevity" → `/pricing`, und „Vielleicht später". Copywriting aus dem Prompt verwenden (hochwertig, kein Sales-Sprache). `loading`-State zeigt Skeleton.

4. **Locked-State-UI-Pattern** — Neue HOC/Wrapper-Komponente `LockedFeatureCard.tsx`: rendert den Feature-Inhalt mit 60% Opacity + Blur-Overlay + Schloss-Icon in der Mitte; Tap öffnet das Upsell-Modal. Bestehende `UpgradeGate`-Verwendungen in Pillar-Screens und Coach-Screen werden auf dieses Muster migriert (nicht versteckt, sondern sichtbar gesperrt).

5. **Feature-Badges** — Neue `FeatureBadge.tsx`-Komponente mit den Status-Labels aus dem Prompt (`Included` / `Requires Athlete` / `Requires Longevity` / `Demo Enabled` / `Coming Soon` / `Optional Add-on`); strikt monochrom. Bestehende `PillarCard`, `DriverCard` und relevante Feature-Sections in `app/pillar/[key].tsx` bekommen Badges wo passend.

6. **Pricing-Screen (`/pricing`)** — Neue Screen `artifacts/health-coach/app/pricing.tsx`: drei Tier-Karten (Free / Athlete / Longevity) im Apple-B&W-Glassmorphism-Design; Athlete-Karte als „Empfohlen" hervorgehoben (schwarzer Rahmen, Pill-Badge); Longevity als „Most Advanced"; Feature-Listen pro Tier aus `FEATURE_MATRIX` generiert; Add-ons-Sektion darunter (als abschnittweise Liste); CTAs rufen die bestehenden Checkout-Flows auf (`membership.tsx`-Logik). Von Membership-Screen, Upsell-Modals und Profil verlinkt.

7. **Trial-System** — Server: `trialEndsAt: timestamp` + `trialTier: EntitlementTier` Felder zu `usersTable` + Migration; `reconcileEntitlement` gibt Trial-Tier zurück wenn `trialEndsAt > now`; `POST /api/billing/start-trial` (Athlete, 7 Tage, einmalig). App: `TrialBanner.tsx`-Komponente zeigt Countdown + CTA wenn `daysLeft <= 5`; in `_layout.tsx` eingeblendet.

8. **Admin-Endpunkt** — `POST /api/admin/set-tier` (hinter `requireAdmin`-Middleware, dev-only oder per Feature-Flag) setzt `users.entitlement` + `isDemoAccount`; `GET /api/admin/users` listet Tiers. Kein Frontend dafür — nur für Dev/Testing per curl.

## Relevant files
- `lib/db/src/schema/users.ts`
- `lib/api-zod/src/generated/types/entitlementTier.ts`
- `artifacts/api-server/src/lib/billing.ts`
- `artifacts/api-server/src/routes/admin.ts`
- `artifacts/api-server/src/routes/coach.ts`
- `artifacts/api-server/src/routes/pillar.ts`
- `artifacts/health-coach/hooks/useEntitlement.ts`
- `artifacts/health-coach/components/UpgradeGate.tsx`
- `artifacts/health-coach/app/membership.tsx`
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/lib/types.ts`
