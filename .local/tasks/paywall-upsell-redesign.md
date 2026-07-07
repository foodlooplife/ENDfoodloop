# UpsellModal Premium-Redesign

## What & Why
Das aktuelle UpsellModal wirkt wie eine Blocker-Wand. Es soll sich wie eine Einladung anfühlen — passend zur ruhigen, monochromen FoodLoop-Ästhetik — und den 7-Tage-Trial prominent in den Vordergrund stellen, statt den Preis zu betonen.

## Done looks like
- Das Modal hat eine klare Premium-Hierarchie: Grosser Feature-Titel oben, darunter 3-4 spezifische Vorteile mit Icons, dann der Trial-CTA als primärer Button
- Primärer CTA lautet: **"7 Tage kostenlos testen"** (ruft `/api/billing/start-trial` auf und navigiert zur Hauptfunktion)
- Sekundärer Link: "Alle Pläne vergleichen" → öffnet `FeatureCompareModal`
- Kein harter "Gesperrt"-Stil (kein Schloss-Icon, keine rote Farbe); stattdessen Blur/Fade-Teaser des Inhalts dahinter als Hintergrund des Modals
- Preis erscheint klein unter dem CTA: "Danach €9,99/Monat · Jederzeit kündbar"
- Streng monochrom (schwarz/weiß/grau) — keine Farbtöne, kein Gradient außer dem FoodLoop-eigenen Blur-Hintergrund
- `UpgradeGate` nutzt das neue Modal; alle bestehenden Gate-Aufrufe werden automatisch aktualisiert
- `pnpm --filter @workspace/health-coach run typecheck` bleibt grün

## Out of scope
- Änderungen am Stripe- oder RevenueCat-Checkout-Flow selbst
- Feature-Matrix-Änderungen (eigener Task)
- Trigger-Logik (eigener Task)
- Separate Membership-Seite (`/membership`) — nur das Modal

## Steps
1. **UpsellModal-Struktur überarbeiten** — Bottom-Sheet-Layout: Hintergrund zeigt Blur-Teaser des gesperrten Inhalts; Vordergrund weißes Sheet mit Feature-Titel, Vorteils-Liste (3-4 Bullets mit Feather-Icons), Trial-CTA, Preis-Subtext, sekundärem Vergleichslink.

2. **Trial-CTA verkabeln** — Primärer Button löst `/api/billing/start-trial` aus; bei Erfolg schließt das Modal und gibt Zugang zur Feature; bei Fehler zeigt eine Inline-Fehlermeldung (kein Toast, kein Crash).

3. **Blur-Teaser-Hintergrund** — `UpgradeGate` übergibt einen optionalen `teaser`-Snapshot (Screenshot oder vereinfachte Vorschau des gesperrten Inhalts) ans Modal; dieser wird mit `expo-blur` geblurrt als Backdrop gerendert — analog zur bestehenden Glass-Blur-Ästhetik der App.

4. **FeatureCompareModal verlinken** — Sekundärer Link öffnet das bestehende `FeatureCompareModal` als weiteres Modal (Stack); kein Navigation-Push.

5. **Tier-spezifische Inhalte** — Modal empfängt `featureKey`; zieht Label, Description und Vorteils-Liste dynamisch aus `FEATURE_MATRIX`. Longevity-Features zeigen angepassten Preis-Subtext (€79,99/Mo).

6. **Typecheck** — `pnpm --filter @workspace/health-coach run typecheck` muss grün bleiben.

## Relevant files
- `artifacts/health-coach/components/UpgradeGate.tsx`
- `artifacts/health-coach/components/onboarding/FeatureCompareModal.tsx`
- `artifacts/health-coach/lib/featureAccess.ts`
- `artifacts/health-coach/hooks/useEntitlement.ts`
- `artifacts/api-server/src/routes/billing.ts`
- `artifacts/health-coach/app/membership.tsx`
