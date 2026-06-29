import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";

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

export function RunMapView({ style, polylineCoords }: RunMapViewProps) {
  const W = 320;
  const H = 200;

  const { points, start, current } = useMemo(() => {
    if (polylineCoords.length < 2) return { points: "", start: null, current: null };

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

    const toSvg = (c: Coord) => {
      const x = offsetX + (c.longitude - minLon) * scale;
      const y = offsetY + (maxLat - c.latitude) * scale;
      return { x, y };
    };

    const pts = polylineCoords.map(toSvg);
    const pointsStr = pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
    const s = pts[0];
    const cur = pts[pts.length - 1];

    return { points: pointsStr, start: s, current: cur };
  }, [polylineCoords]);

  return (
    <View style={[styles.container, style]}>
      {polylineCoords.length < 2 ? (
        <Text style={styles.waitText}>Warte auf GPS…</Text>
      ) : (
        <Svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="xMidYMid meet"
        >
          <Polyline
            points={points}
            fill="none"
            stroke="rgba(255,255,255,0.85)"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {start && (
            <Circle
              cx={start.x}
              cy={start.y}
              r={4}
              fill="rgba(255,255,255,0.5)"
            />
          )}
          {current && (
            <Circle
              cx={current.x}
              cy={current.y}
              r={5.5}
              fill="#FFFFFF"
            />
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
