import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import {
  fitBounds,
  projectToPixel,
  staticMapUrl,
  type LatLng,
} from "@/lib/geo";
import type { PartnerLocation, PartnerOpenHours } from "@/lib/types";

const MAP_HEIGHT = 240;

/** Known city fallback coordinates. Used to center the map when device location
 *  is denied so the viewport isn't driven solely by partner pin distribution. */
const CITY_COORDS: Record<string, LatLng> = {
  München:   { lat: 48.1351, lng: 11.5820 },
  Berlin:    { lat: 52.5200, lng: 13.4050 },
  Hamburg:   { lat: 53.5753, lng: 10.0153 },
  Frankfurt: { lat: 50.1109, lng:  8.6821 },
  Köln:      { lat: 50.9333, lng:  6.9500 },
  Stuttgart: { lat: 48.7758, lng:  9.1829 },
  Düsseldorf:{ lat: 51.2217, lng:  6.7762 },
  Leipzig:   { lat: 51.3397, lng: 12.3731 },
  Nürnberg:  { lat: 49.4521, lng: 11.0767 },
  Wien:      { lat: 48.2082, lng: 16.3738 },
  Zürich:    { lat: 47.3769, lng:  8.5417 },
};

/**
 * Returns true when the partner is currently open, based on its openHours array
 * and the current local time. If openHours is absent the partner is always available.
 */
function isPartnerAvailable(openHours: PartnerOpenHours[] | undefined, nowMs: number): boolean {
  if (!openHours || openHours.length === 0) return true;
  const now = new Date(nowMs);
  // JS getDay(): 0=Sun,1=Mon…6=Sat → convert to 0=Mon…6=Sun
  const jsDay = now.getDay();
  const dayOfWeek = jsDay === 0 ? 6 : jsDay - 1;
  const window = openHours.find((h) => h.dayOfWeek === dayOfWeek);
  if (!window) return false;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const [oh, om] = window.open.split(":").map(Number);
  const [ch, cm] = window.close.split(":").map(Number);
  const openMin = oh * 60 + om;
  const closeMin = ch * 60 + cm;
  return nowMin >= openMin && nowMin < closeMin;
}

/**
 * Connect "Near You" map. Renders a strictly-monochrome static map (served via
 * the server-side Google proxy) and overlays our own grayscale, tappable pins
 * positioned by Web-Mercator projection → tap routes to the partner profile.
 *
 * Availability: partners with openHours outside the current window get a muted
 * pin so users can see at a glance who is open right now.
 *
 * Location denied: pass `locationDenied=true` + `fallbackCity` to show a soft
 * prompt instead of a blank map. The center defaults to Munich when no city is
 * available.
 *
 * Degrades gracefully to a neutral panel when the proxy/key is unavailable.
 */
export function PartnerMap({
  partners,
  userLocation,
  locationDenied,
  fallbackCity,
  onRequestLocation,
}: {
  partners: PartnerLocation[];
  userLocation: LatLng | null;
  locationDenied?: boolean;
  fallbackCity?: string;
  onRequestLocation?: () => void;
}) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState(false);
  // Live clock — re-evaluates partner availability each minute so pins toggle
  // from open→closed (or vice versa) as time passes without a manual refresh.
  const [now, setNow] = useState(() => Date.now());
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    tickRef.current = setInterval(() => setNow(Date.now()), 60_000);
    return () => { if (tickRef.current) clearInterval(tickRef.current); };
  }, []);

  // When location is denied, center on the fallback city so the viewport is
  // meaningful rather than being driven purely by partner pin distribution.
  const fallbackCoords: LatLng | null = useMemo(() => {
    if (!locationDenied || userLocation) return null;
    if (!fallbackCity) return CITY_COORDS["München"];
    // Try exact key first, then case-insensitive prefix match
    const exact = CITY_COORDS[fallbackCity];
    if (exact) return exact;
    const lower = fallbackCity.toLowerCase();
    const match = Object.entries(CITY_COORDS).find(([k]) =>
      k.toLowerCase().startsWith(lower),
    );
    return match ? match[1] : CITY_COORDS["München"];
  }, [locationDenied, userLocation, fallbackCity]);

  const points: LatLng[] = useMemo(() => {
    const pts = partners.map((p) => ({ lat: p.lat, lng: p.lng }));
    if (userLocation) pts.push(userLocation);
    else if (fallbackCoords) pts.push(fallbackCoords);
    return pts;
  }, [partners, userLocation, fallbackCoords]);

  const view = useMemo(
    () => fitBounds(points, width || 600, MAP_HEIGHT),
    [points, width],
  );

  const mapUri = useMemo(
    () => (width > 0 ? staticMapUrl(view, width, MAP_HEIGHT) : null),
    [view, width],
  );

  const pins = useMemo(() => {
    if (width === 0) return [];
    return partners
      .map((p) => {
        const px = projectToPixel(
          { lat: p.lat, lng: p.lng },
          view,
          width,
          MAP_HEIGHT,
        );
        const available = isPartnerAvailable(p.openHours, now);
        return px ? { partner: p, ...px, available } : null;
      })
      .filter(
        (v): v is { partner: PartnerLocation; x: number; y: number; available: boolean } =>
          v !== null,
      );
    // `now` is intentionally in deps: the 60s tick re-evaluates open/closed status.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partners, view, width, now]);

  const userPx = useMemo(() => {
    if (width === 0 || !userLocation) return null;
    return projectToPixel(userLocation, view, width, MAP_HEIGHT);
  }, [userLocation, view, width]);

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[
        styles.wrap,
        { backgroundColor: c.surfaceSunken, borderColor: c.border },
      ]}
    >
      {mapUri && !failed ? (
        <Image
          source={{ uri: mapUri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.fallback]}>
          <Feather name="map" size={22} color={c.tertiary} />
          <Text style={[styles.fallbackTxt, { color: c.tertiary }]}>
            Kartenvorschau nicht verfügbar
          </Text>
        </View>
      )}

      {/* User location dot */}
      {userPx ? (
        <View
          pointerEvents="none"
          style={[
            styles.userDot,
            { left: userPx.x - 9, top: userPx.y - 9, borderColor: c.background },
          ]}
        >
          <View style={[styles.userDotCore, { backgroundColor: c.ink }]} />
        </View>
      ) : null}

      {/* Partner pins — muted when currently closed */}
      {pins.map(({ partner, x, y, available }) => (
        <Pressable
          key={partner.id}
          onPress={() => {
            tapFeedback();
            router.push(`/partner/${partner.id}` as never);
          }}
          hitSlop={6}
          style={[styles.pin, { left: x - 16, top: y - 36 }]}
        >
          <View
            style={[
              styles.pinBubble,
              {
                backgroundColor:
                  !available
                    ? withAlpha(c.ink, 0.12)
                    : partner.matchToday
                      ? c.ink
                      : c.surface,
                borderColor: available ? c.ink : withAlpha(c.ink, 0.25),
                opacity: available ? 1 : 0.55,
              },
            ]}
          >
            <Feather
              name={partner.icon as React.ComponentProps<typeof Feather>["name"]}
              size={14}
              color={
                !available
                  ? c.tertiary
                  : partner.matchToday
                    ? "#fff"
                    : c.ink
              }
            />
          </View>
          <View
            style={[
              styles.pinStem,
              { backgroundColor: available ? c.ink : withAlpha(c.ink, 0.25) },
            ]}
          />
        </Pressable>
      ))}

      {/* Location-denied soft prompt */}
      {locationDenied && !userLocation ? (
        <Pressable
          onPress={onRequestLocation}
          style={[styles.locationBanner, { backgroundColor: withAlpha(c.ink, 0.88) }]}
        >
          <Feather name="map-pin" size={14} color="#fff" />
          <Text style={styles.locationBannerTxt}>
            {fallbackCity ? `Karte zeigt ${fallbackCity}` : "Standort unbekannt"}
            {" · "}Tippe zum Aktivieren
          </Text>
        </Pressable>
      ) : null}

      {/* Availability legend */}
      <View style={[styles.legend, { backgroundColor: withAlpha(c.background, 0.88) }]}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: c.ink }]} />
          <Text style={[styles.legendTxt, { color: c.secondary }]}>Geöffnet</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: withAlpha(c.ink, 0.25) }]} />
          <Text style={[styles.legendTxt, { color: c.tertiary }]}>Geschlossen</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: MAP_HEIGHT,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    position: "relative",
  },
  fallback: { alignItems: "center", justifyContent: "center", gap: 8 },
  fallbackTxt: { fontFamily: "Inter_500Medium", fontSize: 12.5 },
  pin: { position: "absolute", alignItems: "center", width: 32 },
  pinBubble: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  pinStem: {
    width: 2,
    height: 6,
    marginTop: -1,
    borderBottomLeftRadius: 1,
    borderBottomRightRadius: 1,
  },
  userDot: {
    position: "absolute",
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  userDotCore: { width: 10, height: 10, borderRadius: 5 },
  locationBanner: {
    position: "absolute",
    bottom: 10,
    left: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  locationBannerTxt: {
    fontFamily: "Inter_500Medium",
    fontSize: 12.5,
    color: "#fff",
    flex: 1,
  },
  legend: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendTxt: { fontFamily: "Inter_400Regular", fontSize: 10 },
});
