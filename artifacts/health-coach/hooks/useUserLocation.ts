import { useCallback, useState } from "react";
import * as Location from "expo-location";

import { geocode, type LatLng } from "@/lib/geo";

export type LocationStatus =
  | "idle"
  | "loading"
  | "granted"
  | "denied"
  | "unavailable";

export interface UserLocationState {
  status: LocationStatus;
  coords: LatLng | null;
  label: string;
  /** True when the active location came from device GPS (vs. a searched place). */
  fromDevice: boolean;
}

const DEFAULT_LABEL = "München";

/**
 * Standort for Connect "Near You". Location is sensitive: we never auto-request
 * — the user explicitly taps to use their device location or searches a place.
 * Degrades gracefully (web/preview/denied) by keeping the München default.
 */
export function useUserLocation() {
  const [state, setState] = useState<UserLocationState>({
    status: "idle",
    coords: null,
    label: DEFAULT_LABEL,
    fromDevice: false,
  });

  const useDeviceLocation = useCallback(async () => {
    setState((s) => ({ ...s, status: "loading" }));
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setState((s) => ({ ...s, status: "denied" }));
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setState({
        status: "granted",
        coords: { lat: pos.coords.latitude, lng: pos.coords.longitude },
        label: "Mein Standort",
        fromDevice: true,
      });
    } catch {
      setState((s) => ({ ...s, status: "unavailable" }));
    }
  }, []);

  const searchPlace = useCallback(async (query: string): Promise<boolean> => {
    const q = query.trim();
    if (!q) return false;
    setState((s) => ({ ...s, status: "loading" }));
    const result = await geocode(q);
    if (!result) {
      setState((s) => ({ ...s, status: "unavailable" }));
      return false;
    }
    setState({
      status: "granted",
      coords: { lat: result.lat, lng: result.lng },
      label: result.label,
      fromDevice: false,
    });
    return true;
  }, []);

  const reset = useCallback(() => {
    setState({
      status: "idle",
      coords: null,
      label: DEFAULT_LABEL,
      fromDevice: false,
    });
  }, []);

  return { ...state, useDeviceLocation, searchPlace, reset };
}
