import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect } from "react";
import {
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { useColors } from "@/hooks/useColors";

/** Light tactile feedback on press; no-op on web. */
export function tapFeedback() {
  if (Platform.OS === "web") return;
  Haptics.selectionAsync().catch(() => {});
}

export const WEB_TOP_INSET = Platform.OS === "web" ? 67 : 0;
export const WEB_BOTTOM_INSET = Platform.OS === "web" ? 34 : 0;

/**
 * Reusable monochrome elevation tiers. Depth is carried purely by soft black
 * shadows (never hue) so the strictly black & white identity is preserved while
 * cards feel layered and spatial. Use via `shadow.sm | .md | .lg | .xl`.
 */
export const shadow: Record<"sm" | "md" | "lg" | "xl", ViewStyle> = {
  sm: {
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  md: {
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 14 },
    elevation: 4,
  },
  lg: {
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 36,
    shadowOffset: { width: 0, height: 22 },
    elevation: 8,
  },
  xl: {
    shadowColor: "#000",
    shadowOpacity: 0.13,
    shadowRadius: 48,
    shadowOffset: { width: 0, height: 30 },
    elevation: 14,
  },
};

export function Card({
  children,
  style,
  onPress,
  testID,
  elevation = "md",
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  testID?: string;
  /** Monochrome depth tier — defaults to a soft floating card. */
  elevation?: "sm" | "md" | "lg" | "xl";
}) {
  const c = useColors();
  const base: ViewStyle = {
    backgroundColor: c.surface,
    borderRadius: c.radiusLg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    padding: 18,
    ...shadow[elevation],
  };
  if (onPress) {
    return (
      <Pressable
        testID={testID}
        onPress={onPress}
        onPressIn={tapFeedback}
        style={({ pressed }) => [
          base,
          style,
          pressed && { opacity: 0.97, transform: [{ scale: 0.985 }] },
        ]}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View testID={testID} style={[base, style]}>
      {children}
    </View>
  );
}

export function Title({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
}) {
  const c = useColors();
  return (
    <Text
      style={[
        { fontFamily: "Inter_700Bold", fontSize: 34, color: c.ink, letterSpacing: -0.5 },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  const c = useColors();
  return (
    <View style={styles.sectionHeader}>
      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink, letterSpacing: -0.3 }}>
        {title}
      </Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8} style={({ pressed }) => [pressed && { opacity: 0.6 }]}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.indigo }}>
            {action}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Badge({
  label,
  color,
  tone = "soft",
}: {
  label: string;
  color: string;
  tone?: "soft" | "solid";
}) {
  const solid = tone === "solid";
  return (
    <View
      style={{
        backgroundColor: solid ? color : withAlpha(color, 0.12),
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        alignSelf: "flex-start",
      }}
    >
      <Text
        style={{
          fontFamily: "Inter_600SemiBold",
          fontSize: 12,
          color: solid ? "#fff" : color,
          letterSpacing: 0.2,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

export function StatRow({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  value: string;
  color: string;
}) {
  const c = useColors();
  return (
    <View style={styles.statRow}>
      <View style={[styles.statIcon, { backgroundColor: withAlpha(color, 0.12) }]}>
        <Feather name={icon} size={16} color={color} />
      </View>
      <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 15, color: c.secondary }}>
        {label}
      </Text>
      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink }}>{value}</Text>
    </View>
  );
}

export function ProgressBar({
  value,
  color,
  track,
  height = 8,
}: {
  value: number; // 0-100
  color: string;
  track?: string;
  height?: number;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const target = Math.max(2, Math.min(100, value));
  const p = useSharedValue(reduce ? target : 2);

  useEffect(() => {
    p.value = reduce
      ? target
      : withTiming(target, { duration: 850, easing: Easing.out(Easing.cubic) });
  }, [target, reduce, p]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${p.value}%` }));

  return (
    <View
      style={{
        height,
        borderRadius: 999,
        backgroundColor: track ?? c.surfaceSunken,
        overflow: "hidden",
      }}
    >
      <Animated.View
        style={[
          {
            height: "100%",
            borderRadius: 999,
            backgroundColor: color,
          },
          fillStyle,
        ]}
      />
    </View>
  );
}

/**
 * Softly pulsing status dot — a calm "live" heartbeat in pure grayscale.
 * Reduced-motion aware (renders a static dot when motion is reduced).
 */
export function PulseDot({ color, size = 8 }: { color: string; size?: number }) {
  const reduce = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    v.value = withRepeat(
      withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
  }, [reduce, v]);
  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.45 - v.value * 0.45,
    transform: [{ scale: 1 + v.value * 1.8 }],
  }));
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: color,
          },
          ringStyle,
        ]}
      />
      <View
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }}
      />
    </View>
  );
}

/**
 * Premium grayscale shimmer skeleton — a soft light band sweeps across a sunken
 * surface so content loads in elegantly instead of popping in.
 */
export function Skeleton({
  width,
  height = 16,
  radius = 8,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const x = useSharedValue(-1);
  useEffect(() => {
    if (reduce) return;
    x.value = withRepeat(
      withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.ease) }),
      -1,
      false,
    );
  }, [reduce, x]);
  const sweep = useAnimatedStyle(() => ({
    transform: [{ translateX: `${x.value * 100}%` }],
  }));
  return (
    <View
      style={[
        {
          width: width ?? "100%",
          height,
          borderRadius: radius,
          backgroundColor: c.surfaceSunken,
          overflow: "hidden",
        },
        style,
      ]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, sweep]}>
        <View
          style={{
            width: "60%",
            height: "100%",
            backgroundColor: withAlpha("#FFFFFF", 0.55),
          }}
        />
      </Animated.View>
    </View>
  );
}

/**
 * Monochrome AI-accuracy indicator — a futuristic segmented signal meter that
 * conveys an estimate's reliability WITHOUT any number. Four ascending bars fill
 * from the left; more lit bars = more confident. Differentiation is carried by
 * shade + count + height only (strictly grayscale, no hue). A short German word
 * label sits beside it. Honors reduced-motion (lit bars snap in statically).
 *
 * Renders nothing when `level` is undefined so the card degrades cleanly.
 */
export function ConfidenceMeter({
  level,
  style,
}: {
  level?: "high" | "medium" | "low";
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  // useSharedValue must be called unconditionally (hook rules), so derive the
  // target before any early return below.
  const litCount = level === "high" ? 4 : level === "medium" ? 2 : level === "low" ? 1 : 0;
  const progress = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    progress.value = reduce
      ? 1
      : withTiming(1, { duration: 620, easing: Easing.out(Easing.cubic) });
  }, [reduce, level, progress]);

  if (!level) return null;

  const label =
    level === "high" ? "Sehr genau" : level === "medium" ? "Genau" : "Unsicher";
  // Four ascending bar heights for a signal-meter silhouette.
  const heights = [8, 12, 16, 20];

  return (
    <View style={[confStyles.row, style]}>
      <View style={confStyles.bars}>
        {heights.map((h, i) => (
          <ConfidenceBar
            key={i}
            index={i}
            height={h}
            lit={i < litCount}
            litColor={c.ink}
            dimColor={c.surfaceSunken}
            progress={progress}
            reduce={reduce}
          />
        ))}
      </View>
      <Text style={[confStyles.label, { color: c.secondary }]}>{label}</Text>
    </View>
  );
}

/** A single bar of the ConfidenceMeter; lit bars fade/scale in with a stagger. */
function ConfidenceBar({
  index,
  height,
  lit,
  litColor,
  dimColor,
  progress,
  reduce,
}: {
  index: number;
  height: number;
  lit: boolean;
  litColor: string;
  dimColor: string;
  progress: SharedValue<number>;
  reduce: boolean;
}) {
  const animStyle = useAnimatedStyle(() => {
    if (!lit || reduce) return { opacity: 1, transform: [{ scaleY: 1 }] };
    // Stagger each lit bar across the shared 0→1 progress.
    const start = index * 0.18;
    const local = Math.max(0, Math.min(1, (progress.value - start) / (1 - start)));
    return { opacity: 0.35 + local * 0.65, transform: [{ scaleY: 0.4 + local * 0.6 }] };
  });
  return (
    <Animated.View
      style={[
        {
          width: 4,
          height,
          borderRadius: 2,
          backgroundColor: lit ? litColor : dimColor,
        },
        animStyle,
      ]}
    />
  );
}

const confStyles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  bars: { flexDirection: "row", alignItems: "flex-end", gap: 3, height: 20 },
  label: { fontFamily: "Inter_500Medium", fontSize: 11.5, letterSpacing: 0.2 },
});

/**
 * Staggered entry wrapper: content fades + rises in. Honors reduced-motion
 * (renders instantly) and keeps the native driver via Reanimated layout anims.
 */
export function EntryView({
  delay = 0,
  duration = 520,
  distance = 14,
  style,
  children,
}: {
  delay?: number;
  duration?: number;
  distance?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  const o = useSharedValue(reduce ? 1 : 0);
  const y = useSharedValue(reduce ? 0 : distance);
  useEffect(() => {
    if (reduce) return;
    o.value = withDelay(delay, withTiming(1, { duration, easing: Easing.out(Easing.cubic) }));
    y.value = withDelay(delay, withTiming(0, { duration, easing: Easing.out(Easing.cubic) }));
  }, [reduce, delay, duration, o, y]);
  const animStyle = useAnimatedStyle(() => ({
    opacity: o.value,
    transform: [{ translateY: y.value }],
  }));
  return <Animated.View style={[style, animStyle]}>{children}</Animated.View>;
}

export function PrimaryButton({
  label,
  onPress,
  icon,
  color,
  disabled,
  testID,
}: {
  label: string;
  onPress: () => void;
  icon?: React.ComponentProps<typeof Feather>["name"];
  color?: string;
  disabled?: boolean;
  testID?: string;
}) {
  const c = useColors();
  const bg = color ?? c.ink;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      onPressIn={tapFeedback}
      disabled={disabled}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.primaryBtn,
        { backgroundColor: bg },
        pressed && !disabled && { opacity: 0.9, transform: [{ scale: 0.98 }] },
        disabled && { opacity: 0.55 },
      ]}
    >
      {icon ? <Feather name={icon} size={18} color="#fff" /> : null}
      <Text style={styles.primaryBtnText}>{label}</Text>
    </Pressable>
  );
}

/**
 * Unified empty state — a calm centered placeholder for screens/sections that
 * have no data yet. Monochrome by default; optional CTA.
 */
export function EmptyState({
  icon = "inbox",
  title,
  message,
  actionLabel,
  onAction,
  style,
  compact,
}: {
  icon?: React.ComponentProps<typeof Feather>["name"];
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  const c = useColors();
  return (
    <View style={[styles.stateWrap, compact && { paddingVertical: 24 }, style]}>
      <View style={[styles.stateIcon, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
        <Feather name={icon} size={22} color={c.tertiary} />
      </View>
      <Text style={[styles.stateTitle, { color: c.ink }]}>{title}</Text>
      {message ? (
        <Text style={[styles.stateMsg, { color: c.secondary }]}>{message}</Text>
      ) : null}
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          onPressIn={tapFeedback}
          style={({ pressed }) => [
            styles.stateBtn,
            { borderColor: c.border, backgroundColor: c.surface },
            pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
          ]}
        >
          <Text style={[styles.stateBtnText, { color: c.ink }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Unified error state — mirrors EmptyState but signals a failure and offers a
 * retry. Monochrome; never alarming red (strictly black & white identity).
 */
export function ErrorState({
  title = "Etwas ist schiefgelaufen",
  message = "Bitte versuche es erneut.",
  onRetry,
  retryLabel = "Erneut versuchen",
  style,
  compact,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  const c = useColors();
  return (
    <View style={[styles.stateWrap, compact && { paddingVertical: 24 }, style]}>
      <View style={[styles.stateIcon, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
        <Feather name="alert-circle" size={22} color={c.secondary} />
      </View>
      <Text style={[styles.stateTitle, { color: c.ink }]}>{title}</Text>
      {message ? (
        <Text style={[styles.stateMsg, { color: c.secondary }]}>{message}</Text>
      ) : null}
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          onPressIn={tapFeedback}
          style={({ pressed }) => [
            styles.stateBtn,
            { borderColor: c.ink, backgroundColor: c.ink },
            pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
          ]}
        >
          <Feather name="refresh-cw" size={15} color="#fff" />
          <Text style={[styles.stateBtnText, { color: "#fff" }]}>{retryLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// Soft, "overflowing" Apple-style page backdrop. A gentle MONOCHROME vertical
// wash (light top → base → faintly sunken bottom) that bleeds seamlessly behind
// cards so surfaces float on it instead of sitting on a hard flat fill. Stays
// strictly grayscale — all stops come from the palette, never a colour token.
export function ScreenBackground() {
  const c = useColors();
  return (
    <LinearGradient
      colors={[c.surface, c.background, c.surfaceSunken]}
      locations={[0, 0.52, 1]}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    />
  );
}

export function withAlpha(hex: string, alpha: number) {
  // supports #RRGGBB
  if (hex.startsWith("rgba") || hex.startsWith("rgb")) return hex;
  const h = hex.replace("#", "");
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  statRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 9,
  },
  statIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 18,
  },
  primaryBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    color: "#fff",
  },
  stateWrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 44,
    paddingHorizontal: 28,
    gap: 10,
  },
  stateIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 4,
  },
  stateTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    textAlign: "center",
  },
  stateMsg: {
    fontFamily: "Inter_400Regular",
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: "center",
    maxWidth: 300,
  },
  stateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 8,
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stateBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
});
