import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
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

import { useColors } from "@/hooks/useColors";

/** Light tactile feedback on press; no-op on web. */
export function tapFeedback() {
  if (Platform.OS === "web") return;
  Haptics.selectionAsync().catch(() => {});
}

export const WEB_TOP_INSET = Platform.OS === "web" ? 67 : 0;
export const WEB_BOTTOM_INSET = Platform.OS === "web" ? 34 : 0;

export function Card({
  children,
  style,
  onPress,
  testID,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  testID?: string;
}) {
  const c = useColors();
  const base: ViewStyle = {
    backgroundColor: c.surface,
    borderRadius: c.radiusLg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    padding: 18,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 2,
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
          pressed && { opacity: 0.95, transform: [{ scale: 0.985 }] },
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
        <Pressable onPress={onAction} hitSlop={8}>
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
}: {
  value: number; // 0-100
  color: string;
  track?: string;
}) {
  const c = useColors();
  return (
    <View
      style={{
        height: 8,
        borderRadius: 999,
        backgroundColor: track ?? c.surfaceSunken,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          width: `${Math.max(2, Math.min(100, value))}%`,
          height: "100%",
          borderRadius: 999,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  icon,
  color,
  testID,
}: {
  label: string;
  onPress: () => void;
  icon?: React.ComponentProps<typeof Feather>["name"];
  color?: string;
  testID?: string;
}) {
  const c = useColors();
  const bg = color ?? c.ink;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      onPressIn={tapFeedback}
      style={({ pressed }) => [
        styles.primaryBtn,
        { backgroundColor: bg },
        pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
      ]}
    >
      {icon ? <Feather name={icon} size={18} color="#fff" /> : null}
      <Text style={styles.primaryBtnText}>{label}</Text>
    </Pressable>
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
});
