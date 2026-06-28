// useWeather — non-blocking weather hook.
//
// Loads current weather for a given coordinate via the server proxy. Never
// crashes: network failures, permission denials, and missing coords all
// gracefully result in status="unavailable" with null data. The hook does NOT
// auto-request location permission — it only fetches once a coord is supplied.

import { useEffect, useRef, useState } from "react";
import { fetchWeather, type WeatherData } from "@/lib/weather";
import type { LatLng } from "@/lib/geo";

export type WeatherStatus = "idle" | "loading" | "ready" | "unavailable";

export interface WeatherState {
  status: WeatherStatus;
  data: WeatherData | null;
  error: string | null;
}

/**
 * Pass a `LatLng` coordinate to trigger a weather fetch. Passing `null` keeps
 * the hook idle. Refetches automatically when the coord changes.
 */
export function useWeather(coords: LatLng | null): WeatherState {
  const [state, setState] = useState<WeatherState>({
    status: "idle",
    data: null,
    error: null,
  });

  // Track the last fetched coord to avoid redundant re-fetches on re-renders.
  const lastKey = useRef<string | null>(null);

  useEffect(() => {
    if (!coords) {
      setState({ status: "idle", data: null, error: null });
      lastKey.current = null;
      return;
    }

    const key = `${coords.lat.toFixed(3)},${coords.lng.toFixed(3)}`;
    if (key === lastKey.current) return; // already loaded for this coord
    lastKey.current = key;

    let cancelled = false;
    setState((s) => ({ ...s, status: "loading", error: null }));

    fetchWeather(coords.lat, coords.lng)
      .then((data) => {
        if (!cancelled) setState({ status: "ready", data, error: null });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setState({
            status: "unavailable",
            data: null,
            error: err instanceof Error ? err.message : "unknown",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [coords?.lat, coords?.lng]);

  return state;
}
