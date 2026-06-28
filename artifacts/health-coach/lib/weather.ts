// FoodLoop weather client.
//
// Thin client over the server-side weather proxy (/api/weather), which relays
// Open-Meteo (keyless, free) for a given coordinate. No API keys ever live in
// the app — same pattern as lib/geo.ts talking to /maps.
//
// The proxy is public and cached server-side (30 min). Never throws: the hook
// wraps every call in a try/catch so a weather failure never blocks the UI.

export interface WeatherForecastHour {
  hour: string;         // "HH:00" local time
  temperature: number;  // °C
  precipProb: number;   // 0–100 %
  weatherCode: number;
  condition: string;    // German label
}

export interface WeatherData {
  lat: number;
  lng: number;
  // Current conditions
  temperature: number;         // °C
  apparentTemperature: number; // °C
  precipitation: number;       // mm
  weatherCode: number;         // WMO code
  windspeed: number;           // km/h
  uvIndex: number;
  condition: string;           // German label ("klar", "regnerisch", …)
  // Short forecast: next 12 hours
  hourlyForecast: WeatherForecastHour[];
  fetchedAt: string;           // ISO timestamp
}

function apiBase(): string | null {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  return domain ? `https://${domain}/api/weather` : null;
}

/**
 * Fetch current weather for a coordinate pair via the FoodLoop server proxy.
 * Throws on network errors or non-OK responses so the caller can decide how to
 * handle the failure (the hook degrades gracefully).
 */
export async function fetchWeather(lat: number, lng: number): Promise<WeatherData> {
  const base = apiBase();
  if (!base) throw new Error("weather_unavailable: no EXPO_PUBLIC_DOMAIN");

  const res = await fetch(`${base}?lat=${lat}&lng=${lng}`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`weather_error:${res.status}`);
  return res.json() as Promise<WeatherData>;
}
