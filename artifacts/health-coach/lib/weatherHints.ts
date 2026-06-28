// Deterministic weather-context hints for FoodLoop.
//
// Derives short German recommendation strings from current weather + time of
// day. These are pure context hints — they NEVER touch the Biological Score and
// have no effect on pillar computations. Downstream consumers (Today screen,
// daily operating plan) may optionally append these as contextual colour to
// existing deterministic recommendations.
//
// All logic is pure and has no side-effects, so it is safe to call from any
// rendering context.

import type { WeatherData } from "./weather";

export type HintCategory = "move" | "fuel" | "recover" | "general";

export interface WeatherHint {
  category: HintCategory;
  text: string;        // Short German sentence shown in UI
  icon: string;        // Feather icon name (monochrome, no hue)
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function hourNow(): number {
  return new Date().getHours();
}

/** True for WMO codes that indicate active precipitation. */
function isWet(code: number): boolean {
  return code >= 51; // drizzle, rain, snow, showers, thunderstorm
}

/** True for clear/partly-cloudy codes with meaningful UV. */
function isSunny(code: number): boolean {
  return code <= 3;
}

/** Temperature bucket for branching. */
type TempBand = "cold" | "cool" | "mild" | "warm" | "hot";

function tempBand(temp: number): TempBand {
  if (temp < 5) return "cold";
  if (temp < 14) return "cool";
  if (temp < 22) return "mild";
  if (temp < 29) return "warm";
  return "hot";
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Derive up to 3 contextual weather hints from the current weather snapshot
 * and the current local time. Returns an empty array when data is null so
 * callers need not guard.
 */
export function getWeatherHints(weather: WeatherData | null): WeatherHint[] {
  if (!weather) return [];

  const hints: WeatherHint[] = [];
  const hour = hourNow();
  const band = tempBand(weather.temperature);
  const wet = isWet(weather.weatherCode);
  const sunny = isSunny(weather.weatherCode);
  const temp = weather.temperature;
  const uv = weather.uvIndex;

  // ---- MOVE hint --------------------------------------------------------
  const isMorning = hour >= 6 && hour < 10;
  const isEvening = hour >= 17 && hour < 21;
  const isTrainingWindow = isMorning || isEvening;

  if (wet) {
    hints.push({
      category: "move",
      icon: "droplet",
      text: `${temp} °C, ${weather.condition} — heute lieber drinnen trainieren oder Intensität reduzieren.`,
    });
  } else if (band === "hot" && isTrainingWindow) {
    hints.push({
      category: "move",
      icon: "thermometer",
      text: `${temp} °C — Training frühmorgens oder nach 18 Uhr einplanen, um Hitzebelastung zu minimieren.`,
    });
  } else if ((band === "mild" || band === "cool") && isTrainingWindow) {
    hints.push({
      category: "move",
      icon: "wind",
      text: `${temp} °C, ${weather.condition} — gute Bedingungen für Zone-2-Outdoor-Training.`,
    });
  } else if (band === "cold") {
    hints.push({
      category: "move",
      icon: "thermometer",
      text: `${temp} °C — Aufwärmphase verlängern; Outdoor-Training in winddichter Kleidung.`,
    });
  }

  // ---- FUEL / Hydration hint -------------------------------------------
  if (band === "hot" || band === "warm") {
    hints.push({
      category: "fuel",
      icon: "droplet",
      text: `Bei ${temp} °C Flüssigkeitsbedarf um ~500 ml erhöhen — Elektrolyte nicht vergessen.`,
    });
  } else if (band === "cold") {
    hints.push({
      category: "fuel",
      icon: "coffee",
      text: `Kaltes Wetter erhöht den Energieverbrauch leicht — warme, nährstoffdichte Mahlzeiten bevorzugen.`,
    });
  }

  // ---- RECOVER / UV / Vitamin-D hint ----------------------------------
  if (sunny && uv >= 3 && hour >= 10 && hour <= 16) {
    const uvLabel = uv >= 8 ? "sehr hoch" : uv >= 6 ? "hoch" : "moderat";
    hints.push({
      category: "recover",
      icon: "sun",
      text: `UV ${uv} (${uvLabel}) — 15–20 Min Tageslicht fördert Vitamin-D und Schlafqualität; Sonnenschutz ab UV 6.`,
    });
  } else if (!sunny && hour >= 10 && hour <= 15) {
    hints.push({
      category: "recover",
      icon: "cloud",
      text: `Bewölkter Tag — gezielt Tageslicht suchen, um den Melatonin-Rhythmus zu stützen.`,
    });
  }

  // Trim to at most 3 hints (move > fuel > recover priority already natural)
  return hints.slice(0, 3);
}

/**
 * One-liner summary string for embedding in the Today header or daily plan.
 * Returns null when no weather data is available.
 *
 * Example: "18 °C · leicht bewölkt · UV 4"
 */
export function weatherSummary(weather: WeatherData | null): string | null {
  if (!weather) return null;
  const parts = [`${weather.temperature} °C`, weather.condition];
  if (weather.uvIndex >= 1) parts.push(`UV ${weather.uvIndex}`);
  return parts.join(" · ");
}

/** Feather icon name (monochrome) for a WMO weather code. */
export function weatherIcon(code: number): string {
  if (code === 0) return "sun";
  if (code <= 3) return "cloud";
  if (code >= 45 && code <= 48) return "align-justify"; // fog
  if (code >= 71 && code <= 77) return "cloud-snow";
  if (code >= 85 && code <= 86) return "cloud-snow";
  if (code >= 95) return "cloud-lightning";
  if (code >= 51) return "cloud-rain";
  return "cloud";
}
