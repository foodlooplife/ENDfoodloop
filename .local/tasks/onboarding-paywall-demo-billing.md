# Onboarding-Paywall, Demo-Modus & Zahlungseinstellungen

## What & Why
Das Onboarding zeigt zwar alle 3 Abo-Tiers (Free / Athlete / Longevity), setzt aber nach der Auswahl immer `setSelectedTier("free")` — Stripe-Checkout wird nie direkt ausgelöst. Dazu fehlen: ein Demo-Modus für Pre-Release-Tests, eine gespeicherte Zahlungsart für Shop/Connect-Käufe und eine Rechnungsadresse.

## Done looks like
- Onboarding Step 3: Alle 3 Tiers sind sichtbar. Wählt der Nutzer Athlete oder Longevity, öffnet sich direkt nach dem letzten Onboarding-Schritt der Stripe Checkout (kein stiller Fallback auf Free mehr).
- Wer Free wählt oder den Checkout abbricht, landet auf Free — mit einer klaren Upsell-Card im Membership-Screen.
- Es gibt einen **Demo-Modus** (aktivierbar über einen „Demo-Modus starten"-Button im Onboarding-Willkommensschritt oder über einen Promo-Code), der alle Features freischaltet (Entitlement-Source `demo`, 30-Tage-Ablauf serverseitig). Der Demo-Modus ist im Profil sichtbar und klar als „Vorschau" gekennzeichnet.
- Im Profil → Einstellungen gibt es einen Abschnitt **„Zahlungsart"**, wo der Nutzer eine Karte via Stripe SetupIntent hinterlegen kann. Diese wird für zukünftige Shop- und Connect-Käufe automatisch verwendet (kein erneutes Karteneingeben).
- Im gleichen Abschnitt kann eine **Rechnungsadresse** (Name, Straße, PLZ, Stadt, Land) eingegeben und gespeichert werden. Diese wird beim Stripe-Checkout vorausgefüllt und auf Rechnungen gedruckt.

## Out of scope
- Änderung der Score-Berechnung oder Pillar-Logik
- Apple IAP / Google Play Billing (eigener Flow, bereits vorhanden via Task #77)
- Gutscheincodes / Rabatte im Stripe Dashboard
- Automatische Abbuchungen im Shop/Connect selbst (nur Zahlungsart hinterlegen, kein One-Click-Checkout-UI in Shop/Connect in diesem Task)

## Steps

1. **Onboarding-Checkout-Bridge**: In `onboarding.tsx` die `finish`-Funktion so anpassen, dass bei `selectedPlan !== "free"` nach dem letzten Onboarding-Schritt direkt der Membership-Screen (oder der Stripe-Checkout-Flow) geöffnet wird, statt `setSelectedTier("free")` zu erzwingen. Der Nutzer kann den Checkout abbrechen — dann erhält er Free + Upsell-Hinweis.

2. **Demo-Modus — API**: Neuer API-Route `POST /api/billing/demo` (authentifiziert), die auf dem `users`-Eintrag ein `demo_expires_at`-Feld (30 Tage) setzt. `resolveEntitlement` priorisiert Demo-Source bereits — das Feld nur noch auslesen und als `demo`-Entitlement zurückgeben. Migration für das neue Feld.

3. **Demo-Modus — App-UI**: Im Onboarding-Willkommensschritt (Step 0) einen dezenten „Demo-Modus starten"-Link einfügen. Er ruft `POST /api/billing/demo` auf und schreibt das Entitlement in den lokalen State (Tier = `longevity`, Source = `demo`). Im Profil-Tab wird ein Badge „Demo" angezeigt, das Ablaufdatum nennt.

4. **Stripe SetupIntent — API**: Neuer Route `POST /api/billing/setup-intent` erstellt einen Stripe SetupIntent für den Stripe Customer des Nutzers und gibt `clientSecret` zurück. Neuer Route `POST /api/billing/payment-method` speichert die `paymentMethodId` am Stripe Customer (`invoice_settings.default_payment_method`) und spiegelt die letzten 4 Ziffern + Kartentyp in einem neuen `users`-Feld `saved_payment_method` (JSON) wider.

5. **Rechnungsadresse — API**: Neuer Route `PUT /api/billing/billing-address` aktualisiert `customer.address` und `customer.name` im Stripe Customer-Objekt und speichert die Adresse in einem neuen `users`-Feld `billing_address` (JSON). Stripe-Checkout-Sessions bekommen `billing_address_collection: "auto"` und `customer_update: { address: "auto" }`, damit vorausgefüllte Adressen übernommen werden.

6. **Einstellungen-UI — Zahlungsart & Adresse**: Im Profil-Screen (Einstellungen-Abschnitt) einen neuen Screen `app/settings/payment.tsx` hinzufügen mit zwei Sektionen:
   - „Zahlungsart": Zeigt aktuell gespeicherte Karte (Typ + •••• XXXX) oder „Keine hinterlegt". Button „Karte hinzufügen / ändern" öffnet den Stripe-SetupIntent-Flow via WebBrowser.
   - „Rechnungsadresse": Formularfelder (Name, Straße, PLZ, Stadt, Land) mit Save-Button. Beim Stripe-Checkout wird die Adresse vorausgefüllt.

7. **OpenAPI & Orval**: Die 4 neuen Endpunkte (`/billing/demo`, `/billing/setup-intent`, `/billing/payment-method`, `/billing/billing-address`) in `lib/api-spec` eintragen und Codegen ausführen, damit die React-Query-Hooks im App-Artifact verfügbar sind.

## Relevant files
- `artifacts/health-coach/app/onboarding.tsx`
- `artifacts/health-coach/app/membership.tsx`
- `artifacts/health-coach/components/onboarding/PlanCard.tsx`
- `artifacts/health-coach/lib/featureAccess.ts`
- `artifacts/health-coach/lib/billingSync.ts`
- `artifacts/health-coach/lib/entitlementUtils.ts`
- `artifacts/api-server/src/routes/billing.ts`
- `artifacts/api-server/src/lib/billing.ts`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
