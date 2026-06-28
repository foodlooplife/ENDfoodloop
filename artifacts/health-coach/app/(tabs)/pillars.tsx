import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ProgressBar, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";
import { PillarKey } from "@/lib/types";

const PILLAR_FEATURES: Record<PillarKey, string[]> = {
  recover: ["Schlafphasen", "Ursachenanalyse", "HRV", "Koffein", "Biohacking"],
  move: ["Belastung", "Kalibrierung", "Verletzungsrisiko", "HF-Zonen", "VO₂max"],
  fuel: ["Foto-Logging", "Makros", "Mikronährstoffe", "Supplemente", "Chrono"],
  mind: ["Kognition", "Burnout", "Meditation", "Dopamin"],
};

export default function PillarsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { score } = useFoodLoop();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;
  const pillarKeys: PillarKey[] = ["recover", "move", "fuel", "mind"];

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 12,
          paddingBottom: bottomPad + 110,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 30, color: c.ink, letterSpacing: -0.6, marginBottom: 4 }}>
          Pillars
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 15, color: c.tertiary, marginBottom: 22 }}>
          Vier Dimensionen deiner Gesundheit
        </Text>

        <View style={{ gap: 16 }}>
          {pillarKeys.map((k) => {
            const pillar = score.pillars[k];
            const meta = PILLAR_META[k];
            const color = c[k];
            const top = [...pillar.metrics].sort((a, b) => b.score - a.score)[0];
            const low = [...pillar.metrics].sort((a, b) => a.score - b.score)[0];
            return (
              <Pressable
                key={k}
                onPress={() => router.push(`/pillar/${k}`)}
                style={({ pressed }) => [
                  styles.card,
                  { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
                  pressed && { opacity: 0.94 },
                ]}
              >
                <View style={styles.cardHead}>
                  <View style={[styles.icon, { backgroundColor: withAlpha(color, 0.12) }]}>
                    <Feather name={meta.icon as any} size={20} color={color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink }}>
                      {meta.label}
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>
                      {meta.tagline}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
                    {Math.round(pillar.score)}
                  </Text>
                </View>

                <View style={{ marginTop: 16 }}>
                  <ProgressBar value={pillar.score} color={color} />
                </View>

                <View style={styles.metaRow}>
                  <View style={styles.metaItem}>
                    <Feather name="trending-up" size={13} color={c.ink} />
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }} numberOfLines={1}>
                      {top.label}
                    </Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Feather name="trending-down" size={13} color={c.tertiary} />
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }} numberOfLines={1}>
                      {low.label}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={18} color={c.tertiary} />
                </View>

                <View style={[styles.featRow, { borderTopColor: c.border }]}>
                  {PILLAR_FEATURES[k].map((f) => (
                    <View key={f} style={[styles.featChip, { backgroundColor: c.surfaceSunken }]}>
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.secondary }} numberOfLines={1}>
                        {f}
                      </Text>
                    </View>
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 2,
  },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 14 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginTop: 14,
  },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 6, flex: 1 },
  featRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  featChip: {
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 9,
  },
});
