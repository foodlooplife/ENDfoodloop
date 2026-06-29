import React from "react";
import { StyleSheet, View } from "react-native";
import MapView, { Polyline, PROVIDER_DEFAULT } from "react-native-maps";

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

export function RunMapView({ style, region, polylineCoords }: RunMapViewProps) {
  return (
    <MapView
      style={[StyleSheet.absoluteFillObject, style]}
      provider={PROVIDER_DEFAULT}
      region={region}
      scrollEnabled={false}
      zoomEnabled={false}
      pitchEnabled={false}
      rotateEnabled={false}
    >
      {polylineCoords.length > 1 && (
        <Polyline
          coordinates={polylineCoords}
          strokeColor="#FFFFFF"
          strokeWidth={3}
        />
      )}
    </MapView>
  );
}
