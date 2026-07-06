import React, { useId, useMemo, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";

import { fitBounds, latLngToPixel, staticMapUrl, type LatLng } from "@/lib/geo";
import type { RunRoute } from "@/lib/data/runningRoutes";
import type { useColors } from "@/hooks/useColors";

interface RouteMapPreviewProps {
  route: RunRoute;
  width: number;
  height: number;
  c: ReturnType<typeof useColors>;
  /** Optional current-progress marker along the route (live tracking). */
  progressPoint?: LatLng | null;
  /** Dark background variant for the immersive live-tracking screen. */
  dark?: boolean;
}

/**
 * Strictly-monochrome static-map preview for a curated route: full loop
 * traced as an SVG polyline over the server-proxied Google static map, with
 * a start/finish marker and an optional live progress dot. Purely
 * illustrative geometry (lib/data/runningRoutes.ts) — no real turn-by-turn
 * routing service involved.
 */
export function RouteMapPreview({ route, width, height, c, progressPoint, dark }: RouteMapPreviewProps) {
  const uid = useId();
  const [failed, setFailed] = useState(false);

  const camera = useMemo(() => fitBounds(route.path, width, height, 20), [route.path, width, height]);
  const mapUri = useMemo(() => staticMapUrl(camera, width, height), [camera, width, height]);
  const showMap = !!mapUri && !failed;

  const pathPoints = useMemo(
    () => route.path.map((p) => latLngToPixel(p, camera, width, height)),
    [route.path, camera, width, height],
  );
  const pointsStr = pathPoints.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  const start = pathPoints[0];
  const progressPx = progressPoint ? latLngToPixel(progressPoint, camera, width, height) : null;

  const lineColor = dark ? "rgba(255,255,255,0.9)" : "rgba(0,0,0,0.75)";
  const markerFill = dark ? "#FFFFFF" : "#000000";
  const markerRing = dark ? "#000000" : "#FFFFFF";
  const fallbackBg = dark ? "rgba(255,255,255,0.06)" : c.surfaceSunken;

  return (
    <View
      style={[styles.container, { width, height, backgroundColor: fallbackBg }]}
      testID={`route-map-preview-${uid}`}
    >
      {showMap && mapUri ? (
        <Image
          source={{ uri: mapUri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      ) : null}
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <Polyline
          points={pointsStr}
          fill="none"
          stroke={lineColor}
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {start && (
          <>
            <Circle cx={start.x} cy={start.y} r={7} fill={markerRing} />
            <Circle cx={start.x} cy={start.y} r={4.5} fill={markerFill} />
          </>
        )}
        {progressPx && (
          <>
            <Circle cx={progressPx.x} cy={progressPx.y} r={9} fill={markerRing} />
            <Circle cx={progressPx.x} cy={progressPx.y} r={6} fill={markerFill} />
          </>
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
    borderRadius: 16,
  },
});
