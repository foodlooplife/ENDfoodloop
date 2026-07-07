# Abo-Auswahl im Onboarding (Testphase)

## What & Why
Der Nutzer soll beim Onboarding einen Plan wählen (Free / Athlete / Longevity), bevor er die App zum ersten Mal sieht. Alle Pläne kosten während der Testphase €0 — kein echter Checkout, keine Stripe-Session. Der gewählte Plan setzt sofort die Feature-Gating-Logik, die über `canAccessFeature` bereits existiert. Das gibt FoodLoop echte Conversion- und Nutzungsdaten, ohne Geld zu verlangen.

## Done looks like
- Im Onboarding erscheint nach der Ziel-Auswahl ein „Wähle deinen Plan"-Schritt mit drei großen, Apple-style Karten (Free / Athlete / Longevity), alle mit €0 und einem Hinweis auf den späteren Preis.
- Die empfohlene Karte ist anhand des Onboarding-Ziels vorausgewählt (fat_loss/performance/muscle_gain → Athlete; longevity/metabolic_health/prevention → Longevity; just_starting → Free).
- Ein „Alle Features vergleichen"-Button öffnet ein Modal mit der vollständigen Feature-Matrix (Fuel / Move / Recover / Mind / AI Coach / Connect / Reports / Hardware).
- Die Auswahl speichert `tier` + `subscriptionStatus: "test_active"` + `isTestPlan: true` in `FoodLoopContext` und AsyncStorage; `useEntitlement` liest diesen Wert, wenn kein Server-Entitlement vorhanden ist.
- Wenn ein Free-Nutzer ein gesperrtes Feature antippt, erscheint ein Hinweis: „Das ist ein Athlete-Feature — während der Testphase kannst du kostenlos wechseln." mit einem CTA-Button (navigiert zu `/membership`). `UpgradeGate` und `LockedFeatureCard` nutzen den Test-Phase-Text.
- Im Profil-Tab (unter dem bestehenden „Membership"-Link) gibt es eine „Dein Plan"-Seite, auf der der Nutzer während der Testphase jederzeit kostenlos wechseln kann.
- Analytics-Events werden gefeuert: `onboarding_plan_screen_viewed`, `onboarding_plan_selected_<tier>`, `compare_features_opened`, `test_plan_activated`, `test_plan_switched`, `premium_feature_clicked`.
- `pnpm run typecheck` ist grün.

## Out of scope
- Echter Stripe-Checkout (bleibt in `membership.tsx` hinter `TEST_PHASE_FREE_PLANS = true` gesperrt).
- Apple IAP / Google Play Billing.
- Admin-Dashboard KPIs für Planverteilung (eigene Aufgabe).
- Neue Server-seitige Entitlement-Endpunkte — der Testplan wird rein client-seitig in AsyncStorage gehalten und dient als Fallback in `useEntitlement`.

## Steps

1. **`TEST_PHASE_FREE_PLANS` Flag + Typen** — In `lib/featureAccess.ts` (oder einer neuen `lib/testPhase.ts`) die Konstante `TEST_PHASE_FREE_PLANS = true` sowie die Typen `SubscriptionStatus` und eine erweiterte User-Tier-State-Struktur (`tier`, `subscriptionStatus`, `isTestPlan`, `selectedPlanAt`, `futurePriceCents`) anlegen.

2. **Context-Integration** — `FoodLoopContext` um `selectedTier: EntitlementTier`, `subscriptionStatus`, `isTestPlan` und `setSelectedTier(tier)` erweitern; in AsyncStorage persistieren; `useEntitlement` so anpassen, dass es den lokalen Testplan als Fallback liest wenn kein Server-Token vorhanden ist.

3. **Onboarding-Schritt „Wähle deinen Plan"** — Neuen Step (zwischen Ziel-Auswahl und Health-Data-Schritt) in `app/onboarding.tsx` einfügen: Headline, Subline (Testphase-Hinweis), drei `PlanCard`-Komponenten (Free / Athlete / Longevity) mit Included-Liste, Preisanzeige „€0 / Monat · Testphase – Später: €X", zielbasierter Vorauswahl via Badge „Empfohlen für dein Ziel", und einem „Alle Features vergleichen"-Button.

4. **`PlanCard`-Komponente** — Neue `components/onboarding/PlanCard.tsx`: große, abgerundete Karte, Apple-style, monochrom; Titel, Preis, Badge (Recommended / Most Advanced / Start simple), Beschreibung, Included-Checkmark-Liste, Upgrade-Preview-Liste (ausgegraut). Athlete-Karte standardmäßig hervorgehoben (leicht größerer Schatten, „Empfohlen"-Badge).

5. **Feature-Vergleichs-Modal** — `components/onboarding/FeatureCompareModal.tsx`: scrollbares Bottom-Sheet mit den 8 Kategorien (Fuel / Move / Recover / Mind / Biological Intelligence / AI Coach / Connect / Reports / Hardware & Diagnostics); pro Zeile Feature-Name + drei Checkmarks (Free / Athlete / Longevity) oder „Add-on"-Badge; streng monochrom.

6. **Upsell-Prompts anpassen** — `components/UpgradeGate.tsx` und `components/LockedFeatureCard.tsx` um Testphase-Variante ergänzen: wenn `isTestPlan`, Text „Dieses Feature ist im [Tier]-Abo — während der Testphase kostenlos wechseln" + CTA „[Tier] für €0 testen" → `/membership`.

7. **Plan-Wechsel in Profil** — In `app/membership.tsx` (bereits vorhanden) bei `TEST_PHASE_FREE_PLANS = true` den Stripe-Checkout überspringen: direktes `setSelectedTier(tier)` im Context, Erfolgs-Toast, `subscriptionStatus = "test_active"`. Sicherstellen, dass der aktive Plan hervorgehoben ist.

8. **Analytics-Events** — Die oben genannten Events in `lib/analytics.ts` und an den relevanten Stellen (Onboarding-Step, Modal-Open, Tier-Select, UpgradeGate-CTA) feuern; Events müssen den Health-Denylist-Scrub passieren (Tier-Name ist kein Health-Wert und daher sicher).

## Relevant files
- `artifacts/health-coach/app/onboarding.tsx`
- `artifacts/health-coach/app/membership.tsx`
- `artifacts/health-coach/lib/featureAccess.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/hooks/useEntitlement.ts`
- `artifacts/health-coach/components/UpgradeGate.tsx`
- `artifacts/health-coach/components/LockedFeatureCard.tsx`
- `artifacts/health-coach/components/onboarding/parts.tsx`
- `artifacts/health-coach/lib/analytics.ts`
