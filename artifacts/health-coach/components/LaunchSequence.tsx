import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { useColors } from "@/hooks/useColors";
import { withAlpha } from "@/components/ui";

/**
 * Cinematic cold-start sequence: the FoodLoop wordmark rises softly over a
 * slowly drifting light field, then the whole overlay fades into the app.
 * Adapted from the V2 "AppLaunchSequence" spec for native (Reanimated).
 */
export function LaunchSequence() {
  const c = useColors();
  const [gone, setGone] = useState(false);

  const overlay = useSharedValue(1);
  const content = useSharedValue(0);
  const logo = useSharedValue(0.82);
  const field = useSharedValue(0);

  useEffect(() => {
    field.value = withRepeat(
      withTiming(1, { duration: 5200, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    logo.value = withDelay(120, withTiming(1, { duration: 820, easing: Easing.out(Easing.cubic) }));
    content.value = withDelay(180, withTiming(1, { duration: 720, easing: Easing.out(Easing.cubic) }));
    overlay.value = withDelay(
      1750,
      withTiming(0, { duration: 560, easing: Easing.inOut(Easing.cubic) }, (finished) => {
        if (finished) runOnJS(setGone)(true);
      }),
    );
  }, [overlay, content, logo, field]);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlay.value }));
  const contentStyle = useAnimatedStyle(() => ({
    opacity: content.value,
    transform: [{ translateY: interpolate(content.value, [0, 1], [12, 0]) }],
  }));
  const logoStyle = useAnimatedStyle(() => ({ transform: [{ scale: logo.value }] }));
  const fieldStyle = useAnimatedStyle(() => ({
    opacity: interpolate(field.value, [0, 1], [0.5, 0.9]),
    transform: [
      { scale: interpolate(field.value, [0, 1], [1, 1.18]) },
      { rotate: `${interpolate(field.value, [0, 1], [0, 8])}deg` },
    ],
  }));

  if (gone) return null;

  return (
    <Animated.View
      pointerEvents={gone ? "none" : "auto"}
      style={[StyleSheet.absoluteFill, styles.root, { backgroundColor: c.background }, overlayStyle]}
    >
      {/* Drifting light field */}
      <Animated.View pointerEvents="none" style={[styles.field, fieldStyle]}>
        <LinearGradient
          colors={[withAlpha(c.indigo, 0.22), withAlpha(c.blue, 0.1), "transparent"]}
          start={{ x: 0.2, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      <Animated.View style={[styles.content, contentStyle]}>
        <Animated.View style={[styles.logoMark, { backgroundColor: c.ink }, logoStyle]}>
          <Feather name="hexagon" size={30} color="#fff" />
        </Animated.View>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 34, color: c.ink, letterSpacing: -0.6, marginTop: 20 }}>
          FoodLoop
        </Text>
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.secondary, marginTop: 6 }}>
          Dein tägliches Health Command Center
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: "center",
    justifyContent: "center",
    zIndex: 100,
  },
  field: {
    position: "absolute",
    width: 520,
    height: 520,
    borderRadius: 260,
    overflow: "hidden",
  },
  content: { alignItems: "center" },
  logoMark: {
    width: 72,
    height: 72,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 6,
  },
});
