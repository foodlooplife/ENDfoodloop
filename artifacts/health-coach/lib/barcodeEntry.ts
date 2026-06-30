// FoodLoop manual barcode-entry state logic (pure, no React Native imports).
//
// The unified camera's barcode path lets the user type the digits printed under
// a barcode (web fallback + unreadable-code fallback) and look the product up
// through the SAME server proxy + score path a live scan uses. The tiny pieces
// of that flow that are easy to get subtly wrong — input validation, the
// lookup-result → screen-state mapping, and the user-facing German copy — live
// here, free of `react-native` / `expo-*` imports, so the regression tests can
// exercise the REAL production logic under `node --test` instead of
// re-implementing it.
//
// PhotoFoodLogger imports these for both the manual-entry form and the shared
// `doBarcodeLookup` (which the live scanner also uses), so a slow or failing
// lookup can never silently drop the product before it reaches the Fuel score.

import type { BarcodeLookup } from "./nutrition";

/** Sub-state of the barcode flow once the user has submitted a code. */
export type BarcodeStatus = "scanning" | "looking" | "review" | "notfound" | "error";

/**
 * Strip everything but digits from raw manual-entry keystrokes. EAN/UPC codes
 * are digits only; pasting "4 008400 404127" or "ean:4008400404127" must still
 * resolve to the bare number.
 */
export function sanitizeBarcodeInput(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

/**
 * A barcode is submittable only when it is 6–14 digits (EAN-8 through GTIN-14).
 * The submit button is disabled and `doBarcodeLookup` never fires otherwise, so
 * an empty / too-short / non-numeric entry can never reach the network.
 */
export function isValidBarcode(code: string): boolean {
  return /^\d{6,14}$/.test(code.trim());
}

/**
 * Map a finished `lookupBarcode` result onto the next screen state. Every
 * outcome lands on an explicit, non-silent state:
 *   found     → "review"   (product card, ready to log)
 *   not_found → "notfound" (unknown product copy + retry)
 *   error     → "error"    (network/server copy + retry)
 *
 * There is no fall-through: a slow lookup that eventually resolves still maps to
 * exactly one of these, so the product is never lost in the "looking" spinner.
 */
export function nextBarcodeStatus(
  res: BarcodeLookup,
): "review" | "notfound" | "error" {
  if (res.status === "found") return "review";
  return res.status === "not_found" ? "notfound" : "error";
}

/**
 * User-facing German copy for the manual barcode-entry form, keyed by state.
 * Kept here (not inline in JSX) so the copy is locked by tests — a not-found or
 * failed lookup must always explain itself and invite a retry, never go blank.
 */
export const BARCODE_ENTRY_COPY: Record<"looking" | "notfound" | "error", string> = {
  looking: "Produkt wird gesucht…",
  notfound:
    "Produkt nicht in der Datenbank gefunden. Prüfe die Ziffern oder versuche einen anderen Barcode.",
  error: "Suche fehlgeschlagen. Bitte Verbindung prüfen und nochmal versuchen.",
};
