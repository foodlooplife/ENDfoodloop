import React, { useMemo, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";

import {
  fitBounds,
  latLngToPixel,
  staticMapUrl,
  type LatLng,
  type MapView as MapCamera,
} from "@/lib/geo";

interface Coord {
  latitude: number;
  longitude: number;
}

interface Region {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

interface RunMapViewProps {
  style?: object;
  region?: Region | null;
  polylineCoords: Coord[];
}

const PAD = 12;

/**
 * Live-run map panel. Renders a strictly-monochrome static street map (served
 * via the server-side Google proxy) centered on the latest GPS point, and
 * overlays the SVG route trail + start/current markers on top, aligned to the
 * map via the shared Web-Mercator projection. Degrades gracefully to a
 * route-only trace (auto-framed) when the map proxy is unavailable or fails.
 */
export function RunMapView({ style, region, polylineCoords }: RunMapViewProps) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [failed, setFailed] = useState(false);

  // Camera centered on the latest GPS point, zoomed to fit the region the
  // caller asked for. Reusing fitBounds keeps the route aligned with streets.
  const camera = useMemo<MapCamera | null>(() => {
    if (!region || size.w === 0) return null;
    const corners: LatLng[] = [
      {
        lat: region.latitude - region.latitudeDelta / 2,
        lng: region.longitude - region.longitudeDelta / 2,
      },
      {
        lat: region.latitude + region.latitudeDelta / 2,
        lng: region.longitude + region.longitudeDelta / 2,
      },
    ];
    return fitBounds(corners, size.w, size.h, 0);
  }, [region, size.w, size.h]);

  const mapUri = useMemo(
    () => (camera && size.w > 0 ? staticMapUrl(camera, size.w, size.h) : null),
    [camera, size.w, size.h],
  );

  const showMap = !!mapUri && !failed && !!camera;

  // Route projected against the map camera (street-aligned) when the map is
  // shown, else auto-framed inside the panel so the trace still reads.
  const { points, start, current } = useMemo(() => {
    if (polylineCoords.length < 2) return { points: "", start: null, current: null };

    if (showMap && camera && size.w > 0) {
      const pts = polylineCoords.map((c) =>
        latLngToPixel({ lat: c.latitude, lng: c.longitude }, camera, size.w, size.h),
      );
      return {
        points: pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" "),
        start: pts[0],
        current: pts[pts.length - 1],
      };
    }

    // Fallback: bounds-fit framing inside a fixed 320×200 viewBox.
    const W = 320;
    const H = 200;
    const lats = polylineCoords.map((c) => c.latitude);
    const lons = polylineCoords.map((c) => c.longitude);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);

    const rangeX = maxLon - minLon || 0.0001;
    const rangeY = maxLat - minLat || 0.0001;

    const scaleX = (W - PAD * 2) / rangeX;
    const scaleY = (H - PAD * 2) / rangeY;
    const scale = Math.min(scaleX, scaleY);

    const offsetX = PAD + ((W - PAD * 2) - rangeX * scale) / 2;
    const offsetY = PAD + ((H - PAD * 2) - rangeY * scale) / 2;

    const toSvg = (c: Coord) => ({
      x: offsetX + (c.longitude - minLon) * scale,
      y: offsetY + (maxLat - c.latitude) * scale,
    });

    const pts = polylineCoords.map(toSvg);
    return {
      points: pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" "),
      start: pts[0],
      current: pts[pts.length - 1],
    };
  }, [polylineCoords, showMap, camera, size.w, size.h]);

  const viewBox = showMap ? `0 0 ${size.w} ${size.h}` : `0 0 320 200`;

  return (
    <View
      style={[styles.container, style]}
      onLayout={(e) =>
        setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })
      }
    >
      {showMap && mapUri ? (
        <Image
          source={{ uri: mapUri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      ) : null}

      {polylineCoords.length < 2 ? (
        <Text style={styles.waitText}>Warte auf GPS…</Text>
      ) : (
        <Svg
          width="100%"
          height="100%"
          viewBox={viewBox}
          preserveAspectRatio={showMap ? "none" : "xMidYMid meet"}
        >
          <Polyline
            points={points}
            fill="none"
            stroke="rgba(255,255,255,0.9)"
            strokeWidth={showMap ? 4 : 2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {start && (
            <Circle cx={start.x} cy={start.y} r={showMap ? 5 : 4} fill="rgba(255,255,255,0.6)" />
          )}
          {current && (
            <>
              <Circle cx={current.x} cy={current.y} r={showMap ? 8 : 5.5} fill="#000000" />
              <Circle cx={current.x} cy={current.y} r={showMap ? 5.5 : 4} fill="#FFFFFF" />
            </>
          )}
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
    overflow: "hidden",
  },
  waitText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: "rgba(255,255,255,0.4)",
  },
});
