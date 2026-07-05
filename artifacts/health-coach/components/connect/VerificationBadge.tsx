import { Feather } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";

/**
 * Subtle monochrome verification mark for verified creators.
 *
 * Deliberately NOT a cheap blue check — a small ink-filled rosette with a white
 * tick, sized to sit inline next to a name. Meaning is carried by shape + the
 * app's monochrome ink color, never by hue.
 */
export function VerificationBadge({ size = 15 }: { size?: number }) {
  const c = useColors();
  const inner = Math.round(size * 0.62);
  return (
    <View
      accessibilityLabel="Verifizierter Creator"
      style={[
        styles.wrap,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: c.ink },
      ]}
    >
      <Feather name="check" size={inner} color={c.surface} />
    </View>
  );
}

/** Inline pill used on profile headers: badge + "Verifiziert" label. */
export function VerificationPill({ label = "Verifiziert" }: { label?: string }) {
  const c = useColors();
  return (
    <View style={[styles.pill, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
      <VerificationBadge size={13} />
      <Text style={[styles.pillTxt, { color: c.ink }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillTxt: { fontFamily: "Inter_600SemiBold", fontSize: 11.5 },
});
