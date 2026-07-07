# Unified Kamera: KI-Foto + Barcode in einem Flow

## What & Why
Der Nutzer will aus derselben Kameraansicht heraus entweder ein Foto für die KI-Mahlzeitanalyse aufnehmen **oder** direkt einen Barcode scannen – ohne zwischen zwei separaten Modals wechseln zu müssen. So ist akkurates Tracking (Open Food Facts-Daten via Barcode) und KI-Schätzung (Foto-Analyse) aus einem einzigen, nahtlosen Flow heraus möglich.

## Done looks like
- Der Button „Mahlzeit fotografieren" (Fuel → Track) öffnet wie bisher die Kamera.
- Im Viewfinder gibt es einen Toggle/Tab-Switch oben: **„KI-Analyse"** ↔ **„Barcode"**.
- **KI-Analyse-Modus** (Standard): unveränderter Multi-Shot-Flow, exakt wie heute.
- **Barcode-Modus**: dieselbe `CameraView` aktiviert Live-Barcode-Scanning (wie der bestehende `BarcodeScanner`). Bei erfolgreichem Scan → Haptik → sofortiger Lookup via `lookupBarcode` → Ergebnis wird als Review-Karte angezeigt (Produkt, Makros, Portion wählbar) → gleicher Log-Flow wie bei KI-Analyse.
- Schlägt der Barcode-Lookup fehl (Produkt unbekannt), wird eine klare Fehlermeldung in der Kamera angezeigt – kein stiller Fallback.
- Der separate „Barcode scannen"-Button in der Textsuche (FoodSearchAdd) bleibt als zweite Zugangsmöglichkeit erhalten.
- Monochrome Designsprache strikt eingehalten; Toggle rein in g1–g7.

## Out of scope
- Umbenennung der Tab-Labels oder Navigation.
- Änderungen am `BarcodeScanner`-Standalone-Component oder an `FoodSearchAdd`.
- Änderungen an der Score-Engine oder KI-Analyse-Logik.
- Neue API-Endpunkte (Barcode-Lookup läuft über die bestehende `lookupBarcode`-Funktion in `lib/nutrition.ts`).

## Steps
1. **Mode-Toggle in `PhotoFoodLogger` einfügen** — Über dem Viewfinder einen zweigliedrigen Toggle „KI-Analyse / Barcode" einbauen; State `mode: 'photo' | 'barcode'` hinzufügen. Im `photo`-Mode bleibt alles unverändert.

2. **Barcode-Scan-Mode in `PhotoFoodLogger`** — Im `barcode`-Mode die `CameraView` mit `onBarcodeScanned` konfigurieren (wie in `BarcodeScanner.tsx`) statt Shutter-Button; Haptik bei Treffer; State `scannedCode` setzen.

3. **Lookup & Review im Barcode-Mode** — Nach erfolgreichem Scan `lookupBarcode(code)` aufrufen (aus `lib/nutrition.ts`); bei Erfolg ein Review-Sheet mit Produktname, Makros und Portionsmultiplikator zeigen (identische UX wie die KI-Analyse-Karte, aber aus OFF-Daten); Fehlerfall sauber anzeigen.

4. **Log-Integration** — „Hinzufügen"-Action im Barcode-Review-Sheet schreibt denselben `FoodLog`-Eintrag wie die KI-Analyse (über den bestehenden Context-Logger), damit Score und Rewards identisch reagieren.

5. **Typecheck & visuelle Konsistenz prüfen** — `pnpm --filter @workspace/health-coach run typecheck` grün; Toggle und Review-Cards nur in g1–g7; `useReducedMotion` für etwaige Animationen.

## Relevant files
- `artifacts/health-coach/components/PhotoFoodLogger.tsx`
- `artifacts/health-coach/components/BarcodeScanner.tsx`
- `artifacts/health-coach/lib/nutrition.ts`
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
