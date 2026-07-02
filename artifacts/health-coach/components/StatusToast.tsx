// FoodLoop status toast — a dezent, native-feeling system-feedback pill.
//
// A single host (mounted once in app/_layout.tsx) listens to a module-level
// emitter, so any code — even non-React modules like FoodLoopContext — can fire
// a toast via showToast(). Strictly monochrome: a dark inky pill that slides in
// softly from the top, holds briefly, and fades out. Reduced-motion aware
// (fades only, no travel) and never blocks input (pointerEvents="none").

import { Feather } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { shadow, tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";

type ToastIcon = React.ComponentProps<typeof Feather>["name"];

export type ToastOptions = {
  message: string;
  detail?: string;
  icon?: ToastIcon;
  /**
   * Optional tap action (e.g. "Rückgängig"). When present the pill becomes
   * interactive (wrapper switches to box-none so the rest of the screen keeps
   * receiving touches) and holds a little longer so the user can react.
   */
  action?: { label: string; onPress: () => void };
};

type ToastPayload = ToastOptions & { id: number };
type Listener = (t: ToastPayload) => void;

let listeners: Listener[] = [];
let counter = 0;

/** Fire a dezent system-feedback toast from anywhere (React or plain modules). */
export function showToast(opts: ToastOptions) {
  counter += 1;
  const payload: ToastPayload = { icon: "check", ...opts, id: counter };
  listeners.forEach((l) => l(payload));
}

const SHOW_MS = 2600;
const SHOW_MS_WITH_ACTION = 4200;

export function ToastHost() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [toast, setToast] = useState<ToastPayload | null>(null);

  const opacity = useSharedValue(0);
  const ty = useSharedValue(-16);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const listener: Listener = (t) => setToast(t);
    listeners.push(listener);
    return () => {
      listeners = listeners.filter((l) => l !== listener);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    tapFeedback();
    if (hideTimer.current) clearTimeout(hideTimer.current);

    if (reduce) {
      ty.value = 0;
      opacity.value = withTiming(1, { duration: 160 });
    } else {
      opacity.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) });
      ty.value = withTiming(0, { duration: 340, easing: Easing.out(Easing.cubic) });
    }

    hideTimer.current = setTimeout(() => {
      opacity.value = withTiming(
        0,
        { duration: reduce ? 160 : 240, easing: Easing.in(Easing.cubic) },
        (finished) => {
          if (finished) runOnJS(setToast)(null);
        },
      );
      if (!reduce) ty.value = withTiming(-12, { duration: 240, easing: Easing.in(Easing.cubic) });
    }, toast.action ? SHOW_MS_WITH_ACTION : SHOW_MS);

    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [toast, reduce, opacity, ty]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: ty.value }],
  }));

  if (!toast) return null;

  const dismissNow = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    opacity.value = withTiming(
      0,
      { duration: reduce ? 120 : 200, easing: Easing.in(Easing.cubic) },
      (finished) => {
        if (finished) runOnJS(setToast)(null);
      },
    );
    if (!reduce) ty.value = withTiming(-12, { duration: 200, easing: Easing.in(Easing.cubic) });
  };

  return (
    <Animated.View
      pointerEvents={toast.action ? "box-none" : "none"}
      style={[styles.wrap, { top: insets.top + 8 }, animStyle]}
    >
      <View style={[styles.pill, { backgroundColor: c.ink }, shadow.lg]}>
        <Feather name={toast.icon ?? "check"} size={15} color="#fff" />
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.msg} numberOfLines={1}>
            {toast.message}
          </Text>
          {toast.detail ? (
            <Text style={styles.detail} numberOfLines={1}>
              {toast.detail}
            </Text>
          ) : null}
        </View>
        {toast.action ? (
          <Pressable
            onPress={() => {
              tapFeedback();
              toast.action?.onPress();
              dismissNow();
            }}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={toast.action.label}
            style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.actionLabel}>{toast.action.label}</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 200,
    paddingHorizontal: 16,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    maxWidth: "100%",
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 999,
  },
  msg: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13.5,
    color: "#fff",
    letterSpacing: -0.1,
  },
  detail: {
    fontFamily: "Inter_500Medium",
    fontSize: 11.5,
    color: "rgba(255,255,255,0.7)",
    marginTop: 1,
  },
  actionBtn: {
    marginLeft: 4,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  actionLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 12.5,
    color: "#fff",
    letterSpacing: -0.1,
  },
});
