import * as WebBrowser from "expo-web-browser";

/**
 * Central source of truth for FoodLoop's legal document URLs.
 *
 * The env vars EXPO_PUBLIC_PRIVACY_URL and EXPO_PUBLIC_TERMS_URL must be set
 * at build time (Replit env vars). They point to the real static pages served
 * by the api-server under /api/legal/privacy and /api/legal/terms.
 *
 * There is intentionally no fallback to an external placeholder domain so that
 * missing configuration surfaces as an obvious empty string rather than silently
 * opening an unrelated third-party site.
 */
export const LEGAL_URLS = {
  privacy: process.env.EXPO_PUBLIC_PRIVACY_URL ?? "",
  terms: process.env.EXPO_PUBLIC_TERMS_URL ?? "",
  support: process.env.EXPO_PUBLIC_SUPPORT_URL ?? "",
} as const;

export async function openLegalUrl(url: string): Promise<void> {
  try {
    await WebBrowser.openBrowserAsync(url);
  } catch {
    /* opening the browser must never crash the app */
  }
}
