# Barcode-Produkt-Modal: Portionsmodi & Bild

## What & Why
Das „Gescanntes Produkt"-Modal nach einem Barcode-Scan erhält drei wählbare Portionsmodi, eine permanente „Werte pro 100g"-Referenzangabe und ein optionales Produktbild. Das löst das Kernproblem: Nutzer wissen derzeit nicht, auf welcher Basis die Nährwerte stehen, und können keine präzisen Gramm-Mengen eingeben.

## Done looks like
- Über dem Nährwert-Block ist immer ein kleines Badge „Werte pro 100g" sichtbar — unabhängig vom aktiven Modus.
- Ein Segmented Control (3 Tabs) lässt den Nutzer zwischen drei Modi wechseln:
  - **Multiplier** (bestehend, unverändert in Funktion): `−` / `+`-Stepper, zeigt `0.25×` etc.
  - **Gramm**: numerisches TextInput + `−`/`+`-Stepper für exakte Gramm-Eingabe (z. B. „30 g"). Werte berechnen sich live als `(grams / 100) × per_100g`.
  - **Stück** (bedingt): tappable Chips „1 Stück (30g)", „2 Stück (60g)" etc. — nur sichtbar, wenn das OFF-Produkt parsbare Einheitsdaten liefert.
- Default: Stück-Modus falls verfügbar, sonst Multiplier.
- Moduswechsel behält den aktuellen Gramm-Betrag — kein Reset.
- Falls `image_front_url` / `image_url` aus OFF vorhanden: kleines Thumbnail (~80×80 dp, abgerundete Ecken) neben Produktname. Fehlt das Bild: kein Placeholder.
- Der finale Log-Eintrag speichert stets absolute Gramm + berechnete Makros — nie den rohen Multiplikator.
- Der „Nächsten Barcode scannen"-Button und das Nutri-Score-Badge bleiben unverändert.
- Kein Absturz bei fehlenden/malformierten OFF-Daten (Bild fehlt, Einheiten nicht parsbar).

## Out of scope
- Änderungen am Kamera-/Foto-KI-Flow oder anderen Modals.
- Neue OFF-Endpunkte oder Änderungen an der Barcode-Suche selbst.
- Dark Mode oder Farbänderungen.

## Steps

1. **Server: OFF-Felder für Barcode-Route erweitern** — `OffProduct`-Interface um `serving_size`, `serving_quantity`, `quantity`, `product_quantity`, `image_front_url`, `image_url` ergänzen. `OFF_PRODUCT_FIELDS` (nur Barcode, nicht Search) um diese Felder erweitern. `NutritionItem`-Interface um `imageUrl?: string` und `servingUnits?: { label: string; grams: number }[]` ergänzen. In `mapOffProduct` die Serving/Quantity-Felder parsen: Muster wie `"5 x 30g"` oder `serving_quantity` in Gramm umrechnen und als Array von Chips zurückgeben. `image_front_url` / `image_url` direkt durchreichen.

2. **App: ExternalFood-Typ erweitern** — `ExternalFood` in `lib/nutrition.ts` um `imageUrl?: string` und `servingUnits?: { label: string; grams: number }[]` ergänzen, damit TypeScript end-to-end durchhält.

3. **App: Barcode-State auf gram-basiert umstellen** — In `PhotoFoodLogger.tsx` `barcodePortion` (Multiplikator) durch `barcodeGrams` (absolute Gramm, Standardwert 100) ersetzen. `portionMode: "quickselect" | "gram" | "multiplier"` als neuen State einführen; Default: `"quickselect"` wenn `barcodeFood.servingUnits` vorhanden, sonst `"multiplier"`. `adjustBarcodePortion` und `logBarcodeItem` auf Gramm-Basis umschreiben: `scaleExternalFood(barcodeFood, barcodeGrams / 100)`.

4. **App: Barcode-Review-Card — native & web** — Die Review-Card (Mode=barcode, native: Zeilen ~948–1070; web: Zeilen ~417–487) um folgende UI-Elemente ergänzen:
   - Produktbild-Thumbnail oben links neben Produktname (nur wenn `imageUrl` vorhanden, via `<Image>` mit `onError`-Guard).
   - „Werte pro 100g"-Badge permanent sichtbar unter den Makros.
   - Segmented Control für die drei Modi (nur Stück-Tab wenn `servingUnits` vorhanden).
   - Je nach `portionMode`: Multiplier-Stepper, Gramm-TextInput + Stepper, oder Stück-Chips.
   - Alle drei Modi schreiben nur `barcodeGrams`; Makrowerte werden live neu berechnet und angezeigt.

## Relevant files
- `artifacts/health-coach/components/PhotoFoodLogger.tsx`
- `artifacts/health-coach/lib/nutrition.ts`
- `artifacts/health-coach/lib/barcodeLog.ts`
- `artifacts/api-server/src/routes/nutrition.ts`
