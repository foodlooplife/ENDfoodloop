/**
 * Shared helpers for converting raw WeatherData from the useWeather hook into
 * the slim WeatherContext understood by the planning and training engines.
 *
 * Kept in a separate module so multiple screens can import the same mapping
 * without duplicating logic.
 */

import type { WeatherData } from "@/lib/weather";
import type { WeatherContext, WeatherCondition } from "@/lib/types";

/**
 * Map a WMO weather-interpretation code to our 5-bucket condition.
 * Snow ranges (71–77, 85–86) are evaluated BEFORE the broader rain range
 * (51–82) to avoid misclassification (they overlap).
 */
export function wmoToCondition(code: number): WeatherCondition {
  if (code >= 95) return "storm";
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) return "snow";
  if (code >= 51 && code <= 82) return "rain";
  if (code <= 3) return "clear";
  return "cloudy";
}

/**
 * Convert a WeatherData payload (from the useWeather hook) to the engine's
 * WeatherContext.  Returns `undefined` when data is absent so callers can
 * spread or pass directly without an extra null-check.
 */
export function toWeatherContext(data: WeatherData | null | undefined): WeatherContext | undefined {
  if (!data) return undefined;
  return {
    temperatureCelsius: data.temperature,
    condition: wmoToCondition(data.weatherCode),
    windspeedKph: data.windspeed,
  };
}
