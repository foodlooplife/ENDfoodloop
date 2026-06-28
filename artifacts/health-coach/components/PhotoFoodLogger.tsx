// FoodLoop Photo-AI Logging.
//
// Full-screen camera overlay that captures a JPEG, sends it to the server's
// /nutrition/photo-analyze endpoint (GPT-4o vision), and presents the
// identified foods in a review sheet. Each item can be logged individually.
//
// Degrades cleanly:
//   - Web: image file-picker (no live viewfinder, camera APIs unavailable)
//   - Permission denied: request / settings flow
//   - No auth token: informational message (sign-in required)
//   - AI unavailable / network error: clear error state with retry

import { Feather } from "@expo/vector-icons";
import {
  CameraView,
  useCameraPermissions,
  type CameraView as CameraViewType,
} from "expo-camera";
import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { analyzePhoto, type PhotoFood } from "@/lib/nutrition";

// ─── Types ────────────────────────────────────────────────────────────────────

type Phase =
  | "viewfinder"   // camera live view, waiting for capture
  | "analyzing"    // image sent, waiting for AI response
  | "review"       // AI returned results, user can log individual items
  | "error"        // something went wrong
  | "unavailable"; // AI not configured or no auth

// ─── Component ────────────────────────────────────────────────────────────────

export function PhotoFoodLogger({
  onClose,
  onLog,
  authToken,
}: {
  onClose: () => void;
  /** Called for each food item the user confirms. */
  onLog: (food: PhotoFood) => void;
  /** Clerk session token. Required for the server endpoint. */
  authToken: string | null;
}) {
  const c = useColors();
  const [permission, requestPermission] = useCameraPermissions();
  const camRef = useRef<CameraViewType>(null);

  const [phase, setPhase] = useState<Phase>("viewfinder");
  const [foods, setFoods] = useState<PhotoFood[]>([]);
  const [logged, setLogged] = useState<Set<number>>(new Set());
  // Per-item portion multiplier (1 = AI estimate). Keyed by index.
  const [portions, setPortions] = useState<Record<number, number>>({});

  const portionOf = (i: number) => portions[i] ?? 1;

  const adjustPortion = (i: number, delta: number) => {
    tapFeedback();
    setPortions((prev) => {
      const next = Math.round(((prev[i] ?? 1) + delta) * 100) / 100;
      return { ...prev, [i]: Math.min(10, Math.max(0.25, next)) };
    });
  };

  // Scale an item's macros by its current multiplier (rounded to whole units).
  const scaledFood = (f: PhotoFood, mult: number): PhotoFood => ({
    ...f,
    calories: Math.round(f.calories * mult),
    protein: Math.round(f.protein * mult),
    carbs: Math.round(f.carbs * mult),
    fat: Math.round(f.fat * mult),
    fiber: Math.round(f.fiber * mult),
  });

  // ── Capture ────────────────────────────────────────────────────────────────

  const capture = async () => {
    if (!authToken) { setPhase("unavailable"); return; }
    tapFeedback();
    setPhase("analyzing");
    setLogged(new Set());

    let base64: string;
    try {
      const pic = await camRef.current!.takePictureAsync({
        base64: true,
        quality: 0.5,   // JPEG 50% — enough for GPT-4o "low" detail
        skipProcessing: true,
      });
      if (!pic?.base64) { setPhase("error"); return; }
      base64 = pic.base64;
    } catch {
      setPhase("error");
      return;
    }

    const result = await analyzePhoto(base64, authToken);
    if (result.status === "ok") {
      if (result.foods.length === 0) {
        setFoods([]);
        setPhase("review"); // shows empty state
      } else {
        setFoods(result.foods);
        setPhase("review");
      }
    } else if (result.status === "unavailable") {
      setPhase("unavailable");
    } else {
      setPhase("error");
    }
  };

  const logItem = (i: number) => {
    tapFeedback();
    onLog(scaledFood(foods[i], portionOf(i)));
    setLogged((prev) => new Set([...prev, i]));
  };

  const logAll = () => {
    foods.forEach((f, i) => {
      if (!logged.has(i)) onLog(scaledFood(f, portionOf(i)));
    });
    setLogged(new Set(foods.map((_, i) => i)));
  };

  const retry = () => {
    setPhase("viewfinder");
    setFoods([]);
    setLogged(new Set());
    setPortions({});
  };

  // ── Web fallback ──────────────────────────────────────────────────────────

  if (Platform.OS === "web") {
    return (
      <View style={[styles.fill, { backgroundColor: c.background }]}>
        <CloseBar onClose={onClose} title="Foto-Analyse" light={false} c={c} />
        <View style={styles.center}>
          <Feather name="camera-off" size={40} color={c.tertiary} />
          <Text style={[styles.msg, { color: c.ink }]}>
            Foto-Analyse ist nur in der nativen App verfügbar.
          </Text>
          <Text style={[styles.sub, { color: c.tertiary }]}>
            Nutze Suche oder Barcode-Scan im Web-Browser.
          </Text>
        </View>
      </View>
    );
  }

  // ── Permission handling ────────────────────────────────────────────────────

  if (!permission) {
    return <View style={[styles.fill, { backgroundColor: "#000" }]}><CloseBar onClose={onClose} title="Foto-Analyse" light c={c} /></View>;
  }

  if (!permission.granted) {
    const blocked = permission.status === "denied" && !permission.canAskAgain;
    return (
      <View style={[styles.fill, { backgroundColor: "#000", justifyContent: "center", padding: 32 }]}>
        <CloseBar onClose={onClose} title="Foto-Analyse" light c={c} />
        <Feather name="camera-off" size={40} color="#fff" style={{ alignSelf: "center", marginBottom: 16 }} />
        <Text style={[styles.permTitle]}>
          {blocked ? "Kamera-Zugriff gesperrt" : "Kamera-Zugriff benötigt"}
        </Text>
        <Text style={styles.permSub}>
          {blocked
            ? "Bitte Kamera-Zugriff in den Einstellungen erlauben."
            : "FoodLoop möchte dein Essen erkennen und automatisch loggen."}
        </Text>
        <Pressable
          onPress={blocked ? () => void Linking.openSettings() : () => void requestPermission()}
          style={[styles.primaryBtn, { backgroundColor: "#fff" }]}
        >
          <Text style={[styles.primaryBtnText, { color: "#000" }]}>
            {blocked ? "Einstellungen öffnen" : "Zugriff erlauben"}
          </Text>
        </Pressable>
      </View>
    );
  }

  // ── Review sheet ───────────────────────────────────────────────────────────

  if (phase === "review") {
    return (
      <View style={[styles.fill, { backgroundColor: c.background }]}>
        <CloseBar onClose={onClose} title="Erkannte Lebensmittel" light={false} c={c} />
        <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} showsVerticalScrollIndicator={false}>
          {foods.length === 0 ? (
            <View style={styles.center}>
              <Feather name="search" size={36} color={c.tertiary} style={{ marginBottom: 12 }} />
              <Text style={[styles.msg, { color: c.ink }]}>Kein Essen erkannt</Text>
              <Text style={[styles.sub, { color: c.tertiary }]}>
                Versuche ein klareres Bild — gutes Licht und Abstand helfen.
              </Text>
              <Pressable onPress={retry} style={[styles.primaryBtn, { backgroundColor: c.ink, marginTop: 20 }]}>
                <Text style={styles.primaryBtnText}>Nochmal versuchen</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Text style={[styles.hint, { color: c.tertiary }]}>
                KI-Schätzung für die sichtbare Portion — passe die Portion an und tippe auf „+" um es zu loggen.
              </Text>

              {foods.map((f, i) => {
                const mult = portionOf(i);
                const s = scaledFood(f, mult);
                const isLogged = logged.has(i);
                return (
                  <View
                    key={i}
                    style={[
                      styles.foodCard,
                      {
                        backgroundColor: isLogged ? c.surfaceSunken : c.surface,
                        borderColor: c.border,
                        opacity: isLogged ? 0.6 : 1,
                      },
                    ]}
                  >
                    <View style={styles.foodTopRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.foodName, { color: c.ink }]}>{f.name}</Text>
                        <Text style={[styles.foodPortion, { color: c.secondary }]}>{f.portion}</Text>
                        <Text style={[styles.foodMacros, { color: c.tertiary }]}>
                          {s.calories} kcal · {s.protein}g P · {s.carbs}g K · {s.fat}g F
                          {s.fiber > 0 ? ` · ${s.fiber}g Ballast.` : ""}
                        </Text>
                      </View>
                      {isLogged ? (
                        <View style={[styles.loggedBadge, { backgroundColor: c.ink }]}>
                          <Feather name="check" size={14} color="#fff" />
                        </View>
                      ) : (
                        <Pressable
                          onPress={() => logItem(i)}
                          hitSlop={8}
                          style={({ pressed }) => [
                            styles.addBtn,
                            { backgroundColor: c.ink, opacity: pressed ? 0.75 : 1 },
                          ]}
                        >
                          <Feather name="plus" size={16} color="#fff" />
                        </Pressable>
                      )}
                    </View>

                    {!isLogged && (
                      <View style={[styles.portionRow, { borderTopColor: c.border }]}>
                        <Text style={[styles.portionLabel, { color: c.tertiary }]}>Portion</Text>
                        <View style={styles.stepper}>
                          <Pressable
                            onPress={() => adjustPortion(i, -0.25)}
                            disabled={mult <= 0.25}
                            hitSlop={8}
                            style={({ pressed }) => [
                              styles.stepBtn,
                              {
                                borderColor: c.border,
                                opacity: mult <= 0.25 ? 0.35 : pressed ? 0.6 : 1,
                              },
                            ]}
                          >
                            <Feather name="minus" size={16} color={c.ink} />
                          </Pressable>
                          <Text style={[styles.stepValue, { color: c.ink }]}>
                            {mult.toFixed(2).replace(/\.?0+$/, "")}×
                          </Text>
                          <Pressable
                            onPress={() => adjustPortion(i, 0.25)}
                            disabled={mult >= 10}
                            hitSlop={8}
                            style={({ pressed }) => [
                              styles.stepBtn,
                              {
                                borderColor: c.border,
                                opacity: mult >= 10 ? 0.35 : pressed ? 0.6 : 1,
                              },
                            ]}
                          >
                            <Feather name="plus" size={16} color={c.ink} />
                          </Pressable>
                        </View>
                      </View>
                    )}
                  </View>
                );
              })}

              {foods.length > 1 && logged.size < foods.length && (
                <Pressable
                  onPress={logAll}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    { backgroundColor: c.ink, opacity: pressed ? 0.8 : 1 },
                  ]}
                >
                  <Feather name="plus-circle" size={16} color="#fff" />
                  <Text style={styles.primaryBtnText}>Alle loggen</Text>
                </Pressable>
              )}

              <Pressable
                onPress={retry}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  { borderColor: c.border, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Feather name="camera" size={14} color={c.ink} />
                <Text style={[styles.secondaryBtnText, { color: c.ink }]}>Neues Foto</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </View>
    );
  }

  // ── Error / Unavailable ────────────────────────────────────────────────────

  if (phase === "error" || phase === "unavailable") {
    const isUnav = phase === "unavailable";
    return (
      <View style={[styles.fill, { backgroundColor: c.background }]}>
        <CloseBar onClose={onClose} title="Foto-Analyse" light={false} c={c} />
        <View style={styles.center}>
          <Feather name={isUnav ? "lock" : "alert-triangle"} size={36} color={c.tertiary} style={{ marginBottom: 14 }} />
          <Text style={[styles.msg, { color: c.ink }]}>
            {isUnav ? "Anmeldung erforderlich" : "Analyse nicht möglich"}
          </Text>
          <Text style={[styles.sub, { color: c.tertiary }]}>
            {isUnav
              ? "Melde dich an, um die KI-Foto-Analyse zu nutzen."
              : "Die KI-Analyse ist derzeit nicht verfügbar. Bitte versuche es später erneut oder nutze die Suche."}
          </Text>
          {!isUnav && (
            <Pressable onPress={retry} style={[styles.primaryBtn, { backgroundColor: c.ink, marginTop: 20 }]}>
              <Text style={styles.primaryBtnText}>Nochmal versuchen</Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  // ── Camera viewfinder + analyzing ─────────────────────────────────────────

  return (
    <View style={[styles.fill, { backgroundColor: "#000" }]}>
      <CameraView
        ref={camRef}
        style={StyleSheet.absoluteFill}
        facing="back"
      />

      {/* Overlay grid / targeting frame */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={styles.frame}>
          <View style={[styles.corner, styles.cornerTL, { borderColor: "#fff" }]} />
          <View style={[styles.corner, styles.cornerTR, { borderColor: "#fff" }]} />
          <View style={[styles.corner, styles.cornerBL, { borderColor: "#fff" }]} />
          <View style={[styles.corner, styles.cornerBR, { borderColor: "#fff" }]} />
        </View>
      </View>

      <CloseBar onClose={onClose} title="Mahlzeit fotografieren" light c={c} />

      {/* Bottom controls */}
      <View style={styles.bottomBar} pointerEvents="box-none">
        <Text style={styles.captureHint}>
          {phase === "analyzing"
            ? "KI analysiert deine Mahlzeit…"
            : "Halte die Kamera über dein Essen"}
        </Text>

        {phase === "analyzing" ? (
          <View style={styles.captureRing}>
            <ActivityIndicator size="large" color="#000" />
          </View>
        ) : (
          <Pressable
            onPress={() => void capture()}
            style={({ pressed }) => [
              styles.captureRing,
              { opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <View style={styles.captureInner} />
          </Pressable>
        )}

        <Text style={styles.captureHint}>
          {phase === "analyzing" ? "" : "GPT-4o Vision · geschätzte Makros"}
        </Text>
      </View>
    </View>
  );
}

// ─── Shared header bar ────────────────────────────────────────────────────────

function CloseBar({
  onClose,
  title,
  light,
  c,
}: {
  onClose: () => void;
  title: string;
  light: boolean;
  c: ReturnType<typeof useColors>;
}) {
  const fg = light ? "#fff" : c.ink;
  const bg = light ? withAlpha("#000", 0.35) : "transparent";
  return (
    <View style={[styles.header, { backgroundColor: bg }]}>
      <Text style={[styles.headerTitle, { color: fg }]}>{title}</Text>
      <Pressable onPress={() => { tapFeedback(); onClose(); }} hitSlop={12} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Schließen">
        <Feather name="x" size={22} color={fg} />
      </Pressable>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 56,
    paddingBottom: 16,
  },
  headerTitle: { fontFamily: "Inter_600SemiBold", fontSize: 17 },
  closeBtn: { padding: 4 },

  msg: { fontFamily: "Inter_600SemiBold", fontSize: 17, textAlign: "center", marginBottom: 8 },
  sub: { fontFamily: "Inter_400Regular", fontSize: 14, textAlign: "center", lineHeight: 20 },
  hint: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 18, marginBottom: 4 },

  permTitle: { fontFamily: "Inter_700Bold", fontSize: 20, color: "#fff", textAlign: "center", marginBottom: 10 },
  permSub: { fontFamily: "Inter_400Regular", fontSize: 15, color: "rgba(255,255,255,0.7)", textAlign: "center", lineHeight: 22, marginBottom: 24 },

  foodCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  foodTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  portionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  portionLabel: { fontFamily: "Inter_500Medium", fontSize: 13 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 14 },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  stepValue: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    minWidth: 44,
    textAlign: "center",
  },
  foodName: { fontFamily: "Inter_600SemiBold", fontSize: 15, marginBottom: 2 },
  foodPortion: { fontFamily: "Inter_400Regular", fontSize: 12, marginBottom: 3 },
  foodMacros: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17 },

  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  loggedBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },

  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 99,
  },
  primaryBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" },

  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 99,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
  },
  secondaryBtnText: { fontFamily: "Inter_500Medium", fontSize: 14 },

  // Viewfinder
  frame: {
    flex: 1,
    margin: 48,
    position: "relative",
  },
  corner: {
    position: "absolute",
    width: 28,
    height: 28,
    borderWidth: 3,
  },
  cornerTL: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 4 },
  cornerTR: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 4 },
  cornerBL: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 4 },
  cornerBR: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 4 },

  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingBottom: 56,
    paddingTop: 20,
    alignItems: "center",
    gap: 16,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  captureHint: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "rgba(255,255,255,0.8)",
    textAlign: "center",
    paddingHorizontal: 20,
  },
  captureRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: "rgba(255,255,255,0.5)",
  },
  captureInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#fff",
    borderWidth: 2,
    borderColor: "#000",
  },
});
