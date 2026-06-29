import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useFoodLoop } from "@/context/FoodLoopContext";

export function DemoBanner() {
  const { demoMode, setDemoMode } = useFoodLoop();
  const insets = useSafeAreaInsets();

  if (!demoMode) return null;

  return (
    <View style={[styles.banner, { paddingTop: insets.top > 0 ? insets.top + 4 : 8 }]}>
      <Feather name="play-circle" size={13} color="rgba(255,255,255,0.75)" style={styles.icon} />
      <Text style={styles.text} numberOfLines={1}>
        Demo-Modus aktiv — alle Features mit Beispieldaten freigeschaltet.
      </Text>
      <Pressable
        onPress={() => setDemoMode(false)}
        hitSlop={10}
        accessibilityLabel="Demo-Modus beenden"
        accessibilityRole="button"
      >
        <Feather name="x" size={13} color="rgba(255,255,255,0.6)" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: "#1D1D1F",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 8,
  },
  icon: {
    flexShrink: 0,
  },
  text: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "rgba(255,255,255,0.8)",
    letterSpacing: -0.1,
  },
});
