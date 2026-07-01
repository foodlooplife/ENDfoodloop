// ARFaceScanNativeView.tsx
// React Native wrapper for the native ARSCNView camera preview + face wireframe.
//
// Renders the live ARKit camera feed with a white translucent wireframe overlay
// of the detected face mesh. Only available on iOS native builds.
//
// Usage:
//   <ARFaceScanNativeView
//     style={StyleSheet.absoluteFill}
//     onFaceMesh={(e) => console.log(e.nativeEvent.vertices.length)}
//   />
//
// When the native view isn't available (Expo Go, web, Android), renders a plain
// dark View with no crash.

import { Platform, StyleProp, UIManager, View, ViewStyle, requireNativeComponent } from "react-native";

export interface ARFaceMeshEvent {
  /** Flat XYZ vertex positions (length = vertexCount × 3). */
  vertices: number[];
  /** Triangle index buffer (length = triangleCount × 3). */
  indices: number[];
  /** Flat UV array (length = vertexCount × 2). */
  uvs: number[];
}

export interface ARFaceScanNativeViewProps {
  style?: StyleProp<ViewStyle>;
  onFaceMesh?: (event: { nativeEvent: ARFaceMeshEvent }) => void;
  /** Called when the ARSession fails at runtime (camera permission denied, hardware error, etc.). */
  onError?: (event: { nativeEvent: { message: string } }) => void;
}

// Detect whether the native view manager is registered. In Expo Go or web,
// UIManager.hasViewManagerConfig returns false so we show a safe fallback.
const isNativeAvailable =
  Platform.OS === "ios" &&
  !!UIManager.hasViewManagerConfig?.("ARFaceScanNativeViewManager");

const NativeARFaceScanView = isNativeAvailable
  ? requireNativeComponent<ARFaceScanNativeViewProps>("ARFaceScanNativeViewManager")
  : null;

export function ARFaceScanNativeView({ style, onFaceMesh, onError }: ARFaceScanNativeViewProps) {
  if (!NativeARFaceScanView) {
    return <View style={[{ backgroundColor: "#000" }, style]} />;
  }
  return <NativeARFaceScanView style={style} onFaceMesh={onFaceMesh} onError={onError} />;
}
