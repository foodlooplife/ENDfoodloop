import * as WebBrowser from "expo-web-browser";

/**
 * Central source of truth for FoodLoop's legal document URLs.
 *
 * Replace these placeholder URLs with the real Datenschutzerklärung and
 * Nutzungsbedingungen once they are available. Override at build time via the
 * EXPO_PUBLIC_PRIVACY_URL / EXPO_PUBLIC_TERMS_URL env vars without code changes.
 */
const PRIVACY_PLACEHOLDER = "https://foodloop.life/datenschutz";
const TERMS_PLACEHOLDER = "https://foodloop.life/agb";

export const LEGAL_URLS = {
  privacy: process.env.EXPO_PUBLIC_PRIVACY_URL ?? PRIVACY_PLACEHOLDER,
  terms: process.env.EXPO_PUBLIC_TERMS_URL ?? TERMS_PLACEHOLDER,
} as const;

export async function openLegalUrl(url: string): Promise<void> {
  try {
    await WebBrowser.openBrowserAsync(url);
  } catch {
    /* opening the browser must never crash the app */
  }
}
