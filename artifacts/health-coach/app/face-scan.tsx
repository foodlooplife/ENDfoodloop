// FoodLoop — ARKit Face Scan Screen
//
// Modal screen that opens an ARKit face-tracking session and lets the user
// capture their face mesh to personalise the Digital Twin hologram.
//
// Camera preview architecture:
//   ARFaceScanNativeView (ARSCNView) fills the full screen when scanning.
//   It runs its own ARFaceTrackingConfiguration session, renders a white
//   translucent wireframe of the live face mesh, and emits onFaceMesh events.
//   Mounting the view starts the session; unmounting pauses it.
//
// Guard layers (in order):
//   1. Expo Go / web → informational sheet (module not available)
//   2. Non-iOS or no TrueDepth → informational sheet, graceful skip
//   3. ARSession runtime error → error state with retry
//
// After capture the serialised mesh is written to AsyncStorage under the key
// "fl_face_mesh_v1" and the screen navigates back. The Twin tab detects the
// change on next focus and rebuilds the 3D body context via faceMeshVersion.
//
// Strictly monochrome UI (g1–g7). The scoped hologram blue (#E9F6FF tint)
// inside the scan overlay is permitted as the twin-only exception.

import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { checkFaceScanSupport, type FaceMeshData } from "@/modules/ARFaceScan";
import {
  ARFaceScanNativeView,
  type ARFaceMeshEvent,
} from "@/modules/ARFaceScan/ARFaceScanNativeView";

export const FACE_MESH_STORAGE_KEY = "fl_face_mesh_v1";

// ──────────────────────────────────────────────────────────────────────────────
// Pulse ring — breathing animation shown while waiting for face detection.
// ──────────────────────────────────────────────────────────────────────────────
function ScanRing({ active }: { active: boolean }) {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(0.5);

  useEffect(() => {
    if (active) {
      scale.value = withRepeat(
        withSequence(withTiming(1.18, { duration: 900 }), withTiming(1, { duration: 900 })),
        -1,
        false,
      );
      opacity.value = withRepeat(
        withSequence(withTiming(1, { duration: 900 }), withTiming(0.35, { duration: 900 })),
        -1,
        false,
      );
    } else {
      scale.value = withTiming(1, { duration: 300 });
      opacity.value = withTiming(0.5, { duration: 300 });
    }
  }, [active]);

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        style,
        {
          position: "absolute",
          width: 220,
          height: 280,
          borderRadius: 110,
          borderWidth: 2,
          borderColor: "#E9F6FF",
        },
      ]}
    />
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// MeshDots — 2D projection of captured face vertices shown in the success card.
// (Only used in the "captured" phase — no live camera running at that point.)
// ──────────────────────────────────────────────────────────────────────────────
function MeshDots({ mesh }: { mesh: FaceMeshData }) {
  const verts = mesh.vertices;
  const count = verts.length / 3;
  if (count === 0) return null;

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < count; i++) {
    const x = verts[i * 3];
    const y = verts[i * 3 + 1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const rangeX = maxX - minX || 1;
  const rangeY = maxY - minY || 1;

  const dots: { left: number; top: number }[] = [];
  for (let i = 0; i < count; i += 8) {
    dots.push({
      left: ((verts[i * 3] - minX) / rangeX) * 200,
      top: (1 - (verts[i * 3 + 1] - minY) / rangeY) * 250,
    });
  }

  return (
    <View style={{ width: 200, height: 250, position: "absolute" }} pointerEvents="none">
      {dots.map((d, idx) => (
        <View
          key={idx}
          style={{
            position: "absolute",
            left: d.left - 1,
            top: d.top - 1,
            width: 2,
            height: 2,
            borderRadius: 1,
            backgroundColor: "rgba(233,246,255,0.85)",
          }}
        />
      ))}
    </View>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Header bar
// ──────────────────────────────────────────────────────────────────────────────
function Header({
  title,
  onClose,
  dark,
}: {
  title: string;
  onClose: () => void;
  dark?: boolean;
}) {
  const textColor = dark ? "#fff" : "#000";
  const iconColor = dark ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.5)";
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 20,
        paddingBottom: 12,
      }}
    >
      <Text
        style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: textColor, letterSpacing: -0.2 }}
      >
        {title}
      </Text>
      <Pressable onPress={onClose} hitSlop={12}>
        <Feather name="x" size={22} color={iconColor} />
      </Pressable>
    </View>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Info card — used for dev-mode, unsupported, and error states.
// ──────────────────────────────────────────────────────────────────────────────
function InfoCard({
  icon,
  title,
  body,
  primaryLabel,
  onPrimary,
}: {
  icon: string;
  title: string;
  body: string;
  primaryLabel: string;
  onPrimary: () => void;
}) {
  const c = useColors();
  return (
    <View style={styles.infoCard}>
      <View style={[styles.iconBox, { backgroundColor: c.surfaceSunken }]}>
        <Feather name={icon as any} size={28} color={c.ink} />
      </View>
      <Text style={[styles.infoTitle, { color: c.ink }]}>{title}</Text>
      <Text style={[styles.infoBody, { color: c.secondary }]}>{body}</Text>
      <Pressable
        onPress={onPrimary}
        style={({ pressed }) => [styles.btn, { backgroundColor: c.ink, opacity: pressed ? 0.8 : 1 }]}
      >
        <Text style={[styles.btnText, { color: "#fff" }]}>{primaryLabel}</Text>
      </Pressable>
    </View>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Main screen
// ──────────────────────────────────────────────────────────────────────────────
export default function FaceScanScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();

  const [phase, setPhase] = useState<
    "checking" | "dev-mode" | "unsupported" | "ready" | "scanning" | "captured" | "error"
  >("checking");
  const [liveMesh, setLiveMesh] = useState<ARFaceMeshEvent | null>(null);
  const [capturedMesh, setCapturedMesh] = useState<FaceMeshData | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  // ── Initialise on mount ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Guard 1: Expo Go / web — native view module not bundled.
      const ownership = Constants.appOwnership;
      if (ownership === "expo" || Platform.OS !== "ios") {
        if (!cancelled) setPhase("dev-mode");
        return;
      }
      // Guard 2: TrueDepth / ARKit hardware.
      const supported = await checkFaceScanSupport().catch(() => false);
      if (!cancelled) setPhase(supported ? "ready" : "unsupported");
    })();
    return () => { cancelled = true; };
  }, []);

  // ── Start scan — mounts ARFaceScanNativeView which begins the ARSession ──
  function handleStart() {
    setLiveMesh(null);
    setPhase("scanning");
  }

  // ── Capture current frame ──
  async function handleCapture() {
    if (!liveMesh) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    // Transition to captured phase — this unmounts the native view, pausing ARKit.
    const mesh: FaceMeshData = {
      vertices: liveMesh.vertices,
      indices: liveMesh.indices,
      uvs: liveMesh.uvs,
    };
    setCapturedMesh(mesh);
    setPhase("captured");

    try {
      await AsyncStorage.setItem(FACE_MESH_STORAGE_KEY, JSON.stringify(mesh));
    } catch {
      // Non-fatal — mesh persists only for this session if storage fails.
    }
  }

  // ── Close ──
  function handleClose() {
    router.back();
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Render: loading
  // ──────────────────────────────────────────────────────────────────────────
  if (phase === "checking") {
    return (
      <View style={[styles.full, { backgroundColor: c.background }]}>
        <Feather name="loader" size={24} color={c.tertiary} />
      </View>
    );
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Render: info states (dev-mode / unsupported / error)
  // ──────────────────────────────────────────────────────────────────────────
  if (phase === "dev-mode" || phase === "unsupported" || phase === "error") {
    const map = {
      "dev-mode": {
        icon: "smartphone",
        title: "Nur im nativen Build",
        body: "ARKit Face Scan funktioniert ausschließlich in einem nativen EAS-Build — nicht in Expo Go oder der Web-Vorschau.\n\nErstelle einen Build mit pnpm run build:dev und installiere ihn auf deinem iPhone.",
        primaryLabel: "Verstanden",
        onPrimary: handleClose,
      },
      unsupported: {
        icon: "camera-off",
        title: "TrueDepth nicht verfügbar",
        body: "Der ARKit-Gesichtsscan benötigt eine TrueDepth-Frontkamera (Face ID-fähige iPhones: iPhone X und neuer).\n\nDein Gerät unterstützt dieses Feature leider nicht.",
        primaryLabel: "Zurück",
        onPrimary: handleClose,
      },
      error: {
        icon: "alert-circle",
        title: "Scan fehlgeschlagen",
        body: errorMsg ||
          "Die ARKit-Session konnte nicht gestartet werden. Bitte überprüfe die Kameraberechtigungen in den Einstellungen und versuche es erneut.",
        primaryLabel: "Erneut versuchen",
        onPrimary: () => setPhase("ready"),
      },
    } as const;
    const info = map[phase];
    return (
      <View style={[styles.full, { backgroundColor: c.background, paddingTop: insets.top + 16 }]}>
        <Header title="Gesicht scannen" onClose={handleClose} />
        <InfoCard {...info} />
      </View>
    );
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Render: captured — static mesh preview, no camera running
  // ──────────────────────────────────────────────────────────────────────────
  if (phase === "captured" && capturedMesh) {
    return (
      <Animated.View
        entering={FadeIn.duration(300)}
        style={[styles.full, { backgroundColor: "#000", paddingTop: insets.top + 16 }]}
      >
        <Header title="Gesicht scannen" onClose={handleClose} dark />
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 24 }}>
          {/* Wireframe preview card */}
          <View
            style={{
              width: 240,
              height: 300,
              borderRadius: 24,
              backgroundColor: "rgba(30,30,40,0.9)",
              borderWidth: 1,
              borderColor: "rgba(233,246,255,0.2)",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
            }}
          >
            <MeshDots mesh={capturedMesh} />
            <Text
              style={{
                position: "absolute",
                bottom: 12,
                fontFamily: "Inter_500Medium",
                fontSize: 11,
                color: "rgba(233,246,255,0.6)",
              }}
            >
              {Math.round(capturedMesh.vertices.length / 3)} Vertices erfasst
            </Text>
          </View>

          <Text
            style={{
              fontFamily: "Inter_700Bold",
              fontSize: 20,
              color: "#fff",
              textAlign: "center",
              letterSpacing: -0.3,
            }}
          >
            Gesicht erfasst
          </Text>
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 14,
              color: "rgba(255,255,255,0.6)",
              textAlign: "center",
              lineHeight: 20,
              paddingHorizontal: 32,
            }}
          >
            Dein Zwilling erhält jetzt dein persönliches Gesichtsnetz — transluzent blau im
            Hologramm-Stil.
          </Text>

          <View
            style={{ flexDirection: "row", gap: 12, paddingHorizontal: 24, width: "100%" }}
          >
            <Pressable
              onPress={() => setPhase("ready")}
              style={({ pressed }) => ({
                flex: 1,
                paddingVertical: 14,
                borderRadius: 16,
                backgroundColor: "rgba(255,255,255,0.12)",
                alignItems: "center",
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 15, color: "#fff" }}>
                Neu scannen
              </Text>
            </Pressable>
            <Pressable
              onPress={handleClose}
              style={({ pressed }) => ({
                flex: 2,
                paddingVertical: 14,
                borderRadius: 16,
                backgroundColor: "#fff",
                alignItems: "center",
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: "#000" }}>
                Zwilling aktualisieren
              </Text>
            </Pressable>
          </View>
        </View>
      </Animated.View>
    );
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Render: ready / scanning
  //
  // When scanning=true the ARFaceScanNativeView fills the full screen, showing:
  //   • The live ARKit camera feed (front camera, TrueDepth)
  //   • A white translucent SCNFaceGeometry wireframe drawn natively in SceneKit
  //
  // The JS overlay (guide oval, status pill, buttons) sits on top via absolute
  // positioning. The native view drives mesh events via onFaceMesh.
  // ──────────────────────────────────────────────────────────────────────────
  const isScanning = phase === "scanning";
  const hasMesh = liveMesh !== null;

  return (
    <View style={[styles.full, { backgroundColor: "#000" }]}>
      {/* ── Native ARKit camera surface (only mounted when scanning) ── */}
      {isScanning && (
        <Animated.View
          entering={FadeIn.duration(200)}
          exiting={FadeOut.duration(200)}
          style={StyleSheet.absoluteFill}
        >
          <ARFaceScanNativeView
            style={StyleSheet.absoluteFill}
            onFaceMesh={(e) => setLiveMesh(e.nativeEvent)}
            onError={(e) => {
              const msg = e.nativeEvent.message;
              // Surface a user-friendly message based on the error type.
              // Camera permission denial comes through as NSError domain
              // AVFoundationErrorDomain or a permission string.
              const isPerm =
                msg.toLowerCase().includes("permission") ||
                msg.toLowerCase().includes("access") ||
                msg.toLowerCase().includes("denied");
              setErrorMsg(
                isPerm
                  ? "Kamera-Zugriff verweigert. Bitte aktiviere den Kamerazugriff für FoodLoop in den iOS-Einstellungen und versuche es erneut."
                  : "ARKit konnte nicht gestartet werden. Bitte überprüfe deine Einstellungen und versuche es erneut.",
              );
              setPhase("error");
            }}
          />
        </Animated.View>
      )}

      {/* ── Darkening vignette overlay (less dark while camera is live) ── */}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: isScanning
              ? "rgba(0,0,0,0.25)"  // subtle vignette; camera shines through
              : "rgba(0,0,0,0.85)", // dark placeholder when not scanning
          },
        ]}
      />

      {/* ── Header ── */}
      <View style={{ paddingTop: insets.top + 16, zIndex: 10 }}>
        <Header title="Gesicht scannen" onClose={handleClose} dark />
      </View>

      {/* ── Scan UI overlay ── */}
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 20 }}>

        {/* Guide oval + pulse ring */}
        <View style={{ alignItems: "center", justifyContent: "center" }}>
          <ScanRing active={isScanning && !hasMesh} />
          <View
            style={{
              width: 160,
              height: 200,
              borderRadius: 80,
              borderWidth: 2,
              borderColor: isScanning && hasMesh
                ? "rgba(233,246,255,0.9)"
                : "rgba(255,255,255,0.35)",
              borderStyle: isScanning ? "solid" : "dashed",
            }}
          />
        </View>

        {/* Status pill */}
        <Animated.View
          entering={FadeIn.duration(200)}
          style={{
            paddingHorizontal: 14,
            paddingVertical: 6,
            borderRadius: 20,
            backgroundColor: "rgba(255,255,255,0.1)",
            borderWidth: 1,
            borderColor: "rgba(255,255,255,0.15)",
          }}
        >
          <Text
            style={{
              fontFamily: "Inter_500Medium",
              fontSize: 12,
              color: isScanning && hasMesh ? "rgba(233,246,255,0.9)" : "rgba(255,255,255,0.55)",
            }}
          >
            {!isScanning
              ? "TrueDepth bereit"
              : hasMesh
              ? "Gesicht erkannt — bereit zum Aufnehmen"
              : "Gesicht suchen …"}
          </Text>
        </Animated.View>

        {/* Instructions */}
        <View style={{ alignItems: "center", gap: 6, paddingHorizontal: 32 }}>
          <Text
            style={{
              fontFamily: "Inter_700Bold",
              fontSize: 20,
              color: "#fff",
              textAlign: "center",
              letterSpacing: -0.3,
            }}
          >
            {isScanning ? "Halte still" : "Gesicht scannen"}
          </Text>
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 14,
              color: "rgba(255,255,255,0.55)",
              textAlign: "center",
              lineHeight: 20,
            }}
          >
            {isScanning
              ? hasMesh
                ? "Dein Gesicht wurde erkannt. Tippe auf Aufnehmen."
                : "Richte dein Gesicht auf die Kamera. ARKit verarbeitet das 3D-Netz …"
              : "Die TrueDepth-Kamera erstellt ein präzises 3D-Gesichtsnetz für deinen Digitalen Zwilling."}
          </Text>
        </View>

        {/* Privacy note (only when not scanning) */}
        {!isScanning && (
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 11,
              color: "rgba(255,255,255,0.3)",
              textAlign: "center",
              paddingHorizontal: 32,
            }}
          >
            Nur im nativen EAS-Build. Daten bleiben ausschließlich auf deinem Gerät.
          </Text>
        )}

        {/* Action buttons */}
        <View style={{ width: "100%", paddingHorizontal: 24, gap: 10 }}>
          {!isScanning ? (
            <Pressable
              onPress={handleStart}
              style={({ pressed }) => ({
                backgroundColor: "#fff",
                borderRadius: 16,
                paddingVertical: 16,
                alignItems: "center",
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: "#000" }}>
                Scannen starten
              </Text>
            </Pressable>
          ) : (
            <>
              <Pressable
                onPress={handleCapture}
                disabled={!hasMesh}
                style={({ pressed }) => ({
                  backgroundColor: hasMesh ? "#fff" : "rgba(255,255,255,0.25)",
                  borderRadius: 16,
                  paddingVertical: 16,
                  alignItems: "center",
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <Text
                  style={{
                    fontFamily: "Inter_700Bold",
                    fontSize: 16,
                    color: hasMesh ? "#000" : "rgba(255,255,255,0.5)",
                  }}
                >
                  {hasMesh ? "Aufnehmen" : "Warte auf Gesicht …"}
                </Text>
              </Pressable>
              <Pressable
                onPress={handleClose}
                style={({ pressed }) => ({
                  paddingVertical: 12,
                  alignItems: "center",
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text
                  style={{
                    fontFamily: "Inter_400Regular",
                    fontSize: 14,
                    color: "rgba(255,255,255,0.5)",
                  }}
                >
                  Abbrechen
                </Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </View>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Styles
// ──────────────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  full: {
    flex: 1,
  },
  infoCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 16,
  },
  iconBox: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  infoTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    textAlign: "center",
    letterSpacing: -0.3,
  },
  infoBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
  },
  btn: {
    marginTop: 8,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  btnText: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
  },
});
