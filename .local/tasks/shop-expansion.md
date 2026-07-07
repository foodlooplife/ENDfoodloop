# FoodLoop Shop — vollständiger Health Marketplace

## What & Why
Der bestehende Shop (`app/shop.tsx`) wird von einer einfachen Produktliste zu einem vollständigen, intelligenten Health-Marketplace ausgebaut. Er ist der wirtschaftliche Motor der App: personalisierte Empfehlungen, kuratierte Bundles, Tier-abhängiger Zugang, ein reibungsloser Warenkorb/Checkout, Refill-Erinnerungen, DSGVO-konformes Consent-Management und ein erweitertes Admin-Dashboard. Das System startet mit Mock-Daten und ist so aufgebaut, dass echte Partner-APIs später nahtlos angebunden werden können.

## Done looks like
- Shop ist als eigener Tab in der unteren Navigation direkt erreichbar (ersetzt den bisherigen Platz oder integriert sich in die bestehende 5-Tab-Struktur)
- Startseite des Shops zeigt: Hero-Card, personalisierte Empfehlungen, Bundles-Karussell, Pillar-Sections (Fuel / Move / Recover / Mind), Partner-Angebote
- Bundles: mindestens 5 kuratierte Demo-Bundles (Runner Recovery, Sleep Support, Longevity Starter, Gym Performance, Mind Reset) mit Preisvorteil-Anzeige
- Produktdetail-Seite: Bild-Placeholder, Name, Kategorie, Preis, "Why FoodLoop recommends this"-Erklärung (pillar-kontextuell), Inhaltsstoffe, Warnhinweis für Supplements, Bewertungs-Sterne, "Add to Cart" / "Merken"
- Warenkorb: Menge ändern, Produkt entfernen, Rabattcode-Feld (Demo-Code "LOOP10"), Bestellübersicht, "Zur Kasse"-Button
- Checkout-Flow (Screens): Adresse → Zahlungsmethode-Auswahl (Apple Pay / Kreditkarte / PayPal, alle Demo/Placeholder) → Bestellbestätigung-Screen mit Bestellnummer
- Refill-Erinnerungen: Nach Kauf/Demo-Kauf wird ein deterministischer Timer gesetzt (z. B. Protein nach 30 Tagen) und eine InApp-Benachrichtigungskarte auf dem Today-Screen oder im Shop eingeblendet
- DSGVO Consent: Neuer Consent-Block im Onboarding und Privacy Center "Darf FoodLoop deine Gesundheitsdaten für Shop-Empfehlungen nutzen?" (eigener Consent-Key `shop_personalization`). Ohne Consent nur generische Empfehlungen.
- Tier-Gating: Free = Basis-Empfehlungen; Athlete = Move/Fuel/Recover-basiert; Longevity = Biomarker-basiert + exklusive Produkte
- Supplement-Disclaimer-Banner auf jeder Supplement-Produktseite und im Checkout
- Legale Formulierungen: keine Heilversprechen, alle Empfehlungstexte im vorgegebenen sicheren Rahmen
- Admin-Dashboard (`/admin-dashboard`) erhält einen neuen "Shop"-Bereich: Produkt-Management (anlegen/bearbeiten/deaktivieren), Partner-Freigabe-Workflow (pending/approved/rejected), Bestellübersicht, Umsatz pro Kategorie (Mock-Daten), Konversionsrate-KPIs

## Out of scope
- Echter Zahlungsabschluss / Stripe-Webhook-Live-Integration (Checkout bleibt Demo-Flow; echte Stripe-Anbindung ist separater Task)
- Echte Bestell-E-Mails / Lieferverfolgung
- Lagerbestand-Sync über externe APIs
- DHL / Versand-API
- Abo-Commerce (Subscription-Erneuerung serverseitig — separater Task)
- Connect-Tab-Integration (Produkt-Sharing im Feed)

## Steps
1. **Datenmodell & Demo-Katalog erweitern** — Erweitere `lib/demoData.ts` um den `ShopBundle`-Typ (id, name, description, targetAudience, pillar[], productIds, originalPrice, bundlePrice). Füge 5 Demo-Bundles hinzu. Ergänze bestehende Produkte um fehlende Felder: `subscriptionAvailable`, `refillAfterDays`, `suitableFor[]`, `notSuitableFor[]`, `ingredients`, `usageInstructions`, `warningText`, `qualityScore`. Lass die bestehenden ~60 SKUs unberührt.

2. **Shop-Startseite umbauen** — Baue `app/shop.tsx` zu einer vollständigen Startseite um: Hero-Card (monochrom, großflächig), horizontales Bundles-Karussell, personalisierte Empfehlungs-Section (consent-gated via `shop_personalization`), vier Pillar-Sections als horizontale Karten-Karussells, Partner-Offers-Section (Demo). Bestehende Filterleiste und Produktliste bleiben als "Alle Produkte"-Abschnitt darunter erhalten.

3. **Bundle-Detailseite** — Neue Stack-Screen `app/bundle/[id].tsx`: Bundle-Name, Zielgruppe-Tag, enthaltene Produkte als Listenkarten, Original- vs. Bundlepreis, "Bundle in Warenkorb"-CTA, Pillar-Badges.

4. **Produktdetail erweitern** — Bestehende `app/product/[id].tsx` ergänzen: Supplement-Disclaimer-Banner (erscheint wenn `category === 'supplements'`), Bewertungs-Sterne (Demo-Rating aus demoData), Inhaltsstoffe/Anwendungsabschnitt, "Nicht geeignet für"-Warnung, Refill-Prognose ("Reicht ca. 30 Tage"), "Merken"-Button (AsyncStorage-Favoriten).

5. **Warenkorb & Checkout-Flow** — Erweitere den bestehenden Cart-Kontext um Bundle-Support (Bundle als CartItem mit expandierten Produkten). Baue Checkout als zwei separate Screens: `app/checkout/address.tsx` (Adresse + Demo-Felder), `app/checkout/payment.tsx` (Zahlungsmethode-Picker: Apple Pay / Kreditkarte / PayPal, alle als Demo-Buttons mit erklärender Kopfzeile) → `app/checkout/confirmation.tsx` (Bestellnummer, Summary, "Zurück zum Shop"). Rabattcode "LOOP10" gewährt -10 % im Warenkorb.

6. **DSGVO Consent `shop_personalization`** — Neuen Consent-Block G+1 (id `shop_personalization`, default OFF) in `lib/demoData.ts` Consent-Liste ergänzen. Merge-Guard in Onboarding und Privacy Center sicherstellen. `shopEngine.ts` / Empfehlungslogik prüft diesen Consent: ohne Consent → generische Produkte nach Popularität statt nach Gesundheitsdaten. Entsprechenden Consent-Block auch im Privacy Center sichtbar machen.

7. **Refill-Erinnerungs-System** — `lib/refillEngine.ts`: Nach einer Demo-"Bestellung" (Confirmation-Screen) wird ein `RefillReminder`-Eintrag in AsyncStorage gesetzt (productId, purchasedAt, refillAfterDays). `getActiveRefillReminders(purchases)` gibt fällige Reminders zurück. Shop-Startseite zeigt fällige Reminders als Banner-Card ("Dein Protein-Vorrat könnte bald leer sein. Nachbestellen?").

8. **Tier-Gating in Empfehlungen** — `shopEngine.ts` erhält Tier-Kontext. Free: nur Produkte mit `tierAccess: 'free'`. Athlete: inkl. `tierAccess: 'athlete'`. Longevity: alle inkl. Biomarker-Produkte. Gesperrte Produkte zeigen ein Tier-Badge ("Longevity") und einen Unlock-Hinweis statt des Preises.

9. **Admin-Dashboard Shop-Bereich** — Im Admin-Dashboard (`artifacts/admin-dashboard`) neuen Tab/Route `/admin-dashboard/shop` hinzufügen. Drei Unter-Bereiche: (a) Produkte-Tabelle mit Status-Toggle und Edit-Button (Mock-CRUD auf Demo-Daten), (b) Partner-Freigabe-Queue (pending/approved/rejected mit Aktions-Buttons), (c) KPI-Übersicht (Bestellungen, Umsatz, Top-Produkte, Konversionsrate — alles Mock).

10. **Legal Safety Layer** — `lib/shopSafety.ts`: Exportiert eine `sanitizeRecommendationText(text)`-Funktion, die verbotene Formulierungen (Heilversprechen-Blacklist analog Coach-Safety) erkennt und durch sichere Alternativen ersetzt. Wird in `shopEngine.ts` beim Aufbauen der "Why FoodLoop recommends this"-Texte aufgerufen.

## Relevant files
- `artifacts/health-coach/app/shop.tsx`
- `artifacts/health-coach/app/product/[id].tsx`
- `artifacts/health-coach/lib/shopEngine.ts`
- `artifacts/health-coach/lib/shopServices.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/admin-dashboard/src/`
- `lib/api-zod/`
