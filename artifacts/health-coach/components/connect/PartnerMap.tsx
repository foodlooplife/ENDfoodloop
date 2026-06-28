import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import {
  fitBounds,
  projectToPixel,
  staticMapUrl,
  type LatLng,
} from "@/lib/geo";
import type { PartnerLocation } from "@/lib/types";

const MAP_HEIGHT = 240;

/**
 * Connect "Near You" map. Renders a strictly-monochrome static map (served via
 * the server-side Google proxy) and overlays our own grayscale, tappable pins
 * positioned by Web-Mercator projection → tap routes to the partner profile.
 * Degrades gracefully to a neutral panel when the proxy/key is unavailable.
 */
export function PartnerMap({
  partners,
  userLocation,
}: {
  partners: PartnerLocation[];
  userLocation: LatLng | null;
}) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState(false);

  const points: LatLng[] = useMemo(() => {
    const pts = partners.map((p) => ({ lat: p.lat, lng: p.lng }));
    if (userLocation) pts.push(userLocation);
    return pts;
  }, [partners, userLocation]);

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
        return px ? { partner: p, ...px } : null;
      })
      .filter((v): v is { partner: PartnerLocation; x: number; y: number } => v !== null);
  }, [partners, view, width]);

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

      {/* Partner pins */}
      {pins.map(({ partner, x, y }) => (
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
                backgroundColor: partner.matchToday ? c.ink : c.surface,
                borderColor: c.ink,
              },
            ]}
          >
            <Feather
              name={partner.icon as any}
              size={14}
              color={partner.matchToday ? "#fff" : c.ink}
            />
          </View>
          <View style={[styles.pinStem, { backgroundColor: c.ink }]} />
        </Pressable>
      ))}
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
});
