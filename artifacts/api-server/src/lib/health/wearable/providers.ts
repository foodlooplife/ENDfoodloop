/**
 * Wearable provider registry — validation + display-name helpers shared
 * across the OAuth connect/callback/sync routes.
 */

export interface WearableProvider {
  id: string;
  displayName: string;
}

const WEARABLE_PROVIDERS: Record<string, WearableProvider> = {
  oura: { id: "oura", displayName: "Oura Ring" },
  whoop: { id: "whoop", displayName: "WHOOP" },
  garmin: { id: "garmin", displayName: "Garmin" },
  fitbit: { id: "fitbit", displayName: "Fitbit" },
  strava: { id: "strava", displayName: "Strava" },
  dexcom: { id: "dexcom", displayName: "Dexcom" },
  abbott: { id: "abbott", displayName: "Abbott LibreLink" },
};

export function isWearableProvider(provider: string): boolean {
  return provider in WEARABLE_PROVIDERS;
}

export function wearableDisplayName(provider: string): string {
  return WEARABLE_PROVIDERS[provider]?.displayName ?? provider;
}
