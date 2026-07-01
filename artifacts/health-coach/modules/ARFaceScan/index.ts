// ARFaceScan — JS API
// Wraps the native ARFaceScanModule (iOS only) for ARKit face mesh scanning.
//
// Availability:
//   - iOS + native EAS build only.
//   - Expo Go: module is absent → all functions are no-ops / return safe defaults.
//   - Android / Web: Platform.OS guard → all no-ops.
//
// Usage:
//   const supported = await checkFaceScanSupport();
//   if (supported) {
//     const unsub = subscribeFaceMesh((mesh) => setLive(mesh));
//     await startFaceScan();
//     // ... later ...
//     await stopFaceScan();
//     unsub();
//   }

import { NativeEventEmitter, NativeModules, Platform } from "react-native";

/** Serialised face mesh emitted by ARFaceScanModule on every ARFrame update. */
export interface FaceMeshData {
  /** Flat array of XYZ vertex positions (length = vertexCount × 3). */
  vertices: number[];
  /** Triangle index buffer (length = triangleCount × 3). */
  indices: number[];
  /** Flat UV array (length = vertexCount × 2). */
  uvs: number[];
}

function isAvailable(): boolean {
  return Platform.OS === "ios" && !!NativeModules.ARFaceScanModule;
}

/**
 * Returns true when the device has a TrueDepth front camera and the app is
 * running in a native build (not Expo Go).
 *
 * Always resolves — never throws.
 */
export async function checkFaceScanSupport(): Promise<boolean> {
  if (!isAvailable()) return false;
  try {
    return await (NativeModules.ARFaceScanModule.checkSupport() as Promise<boolean>);
  } catch {
    return false;
  }
}

/**
 * Opens an ARKit session with ARFaceTrackingConfiguration.
 * The module begins emitting `onFaceMesh` events once a face is detected.
 *
 * Rejects on session-configuration failure (e.g. camera permission denied).
 * No-op if running outside a native iOS build.
 */
export async function startFaceScan(): Promise<void> {
  if (!isAvailable()) return;
  await NativeModules.ARFaceScanModule.startScan();
}

/**
 * Pauses the ARKit session and stops `onFaceMesh` events.
 * Safe to call even if the session was never started.
 */
export async function stopFaceScan(): Promise<void> {
  if (!isAvailable()) return;
  try {
    await NativeModules.ARFaceScanModule.stopScan();
  } catch {
    // ignore
  }
}

/**
 * Subscribes to live face mesh updates.
 * Returns an unsubscribe function — call it when the component unmounts or
 * after capturing the mesh.
 *
 * The callback fires multiple times per second while the ARKit session is
 * running and a face is in view. `onFaceMesh` is NOT called if the session
 * is unavailable.
 */
export function subscribeFaceMesh(cb: (mesh: FaceMeshData) => void): () => void {
  if (!isAvailable()) return () => {};
  const emitter = new NativeEventEmitter(NativeModules.ARFaceScanModule);
  const sub = emitter.addListener("onFaceMesh", cb);
  return () => sub.remove();
}
