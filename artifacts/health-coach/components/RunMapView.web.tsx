import React from "react";
import { StyleSheet, Text, View } from "react-native";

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
  region: Region;
  polylineCoords: Coord[];
}

export function RunMapView({ style, polylineCoords }: RunMapViewProps) {
  return (
    <View style={[styles.container, style]}>
      <Text style={styles.label}>
        {polylineCoords.length > 1
          ? `${polylineCoords.length} GPS-Punkte`
          : "Warte auf GPS…"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  label: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: "rgba(255,255,255,0.4)",
  },
});
