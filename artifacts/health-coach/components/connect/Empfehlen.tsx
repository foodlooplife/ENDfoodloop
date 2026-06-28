import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";

export function Empfehlen() {
  const c = useColors();
  const { partnerSuggestions } = useFoodLoop();

  return (
    <View style={{ marginTop: 18 }}>
      {/* Hero section */}
      <View style={[styles.hero, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
        <View style={[styles.heroIcon, { backgroundColor: c.surfaceSunken }]}>
          <Feather name="map-pin" size={22} color={c.ink} />
        </View>
        <Text style={[styles.heroTitle, { color: c.ink }]}>Dein Top-Studio fehlt?</Text>
        <Text style={[styles.heroBody, { color: c.secondary }]}>
          Empfiehl uns einen Partner – wir prüfen ihn und bauen das lokale
          Netzwerk rund um deine Gesundheit weiter aus.
        </Text>
        <Pressable
          onPress={() => { tapFeedback(); router.push("/recommend-partner" as never); }}
          style={[styles.cta, { backgroundColor: c.ink }]}
        >
          <Feather name="plus" size={16} color="#fff" />
          <Text style={styles.ctaTxt}>Partner empfehlen</Text>
        </Pressable>
      </View>

      {/* Existing suggestions */}
      {partnerSuggestions.length > 0 ? (
        <View style={{ marginTop: 28 }}>
          <Text style={[styles.sectionLabel, { color: c.tertiary }]}>DEINE EMPFEHLUNGEN</Text>
          <View style={{ gap: 10 }}>
            {partnerSuggestions.map((s) => {
              const activated = s.status === "activated";
              return (
                <View
                  key={s.id}
                  style={[
                    styles.suggCard,
                    { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
                  ]}
                >
                  <View style={styles.suggRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.suggName, { color: c.ink }]}>{s.name}</Text>
                      {s.location && s.location !== "–" ? (
                        <Text style={[styles.suggMeta, { color: c.tertiary }]}>{s.location}</Text>
                      ) : null}
                      {s.category ? (
                        <Text style={[styles.suggMeta, { color: c.tertiary }]}>{s.category}</Text>
                      ) : null}
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: activated ? c.ink : c.surfaceSunken },
                      ]}
                    >
                      <Text style={[styles.statusTxt, { color: activated ? "#fff" : c.secondary }]}>
                        {activated ? "Aktiviert" : "Eingegangen"}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      <Text style={[styles.note, { color: c.tertiary }]}>
        Deine Empfehlung ist unverbindlich und hilft, Connect lokal relevant zu halten.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    padding: 24,
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  heroTitle: { fontFamily: "Inter_700Bold", fontSize: 22, letterSpacing: -0.3, textAlign: "center" },
  heroBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 8,
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 999,
    marginTop: 20,
  },
  ctaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" },

  sectionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
    marginBottom: 12,
  },
  suggCard: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  suggRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  suggName: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  suggMeta: { fontFamily: "Inter_400Regular", fontSize: 12.5, marginTop: 2 },
  statusPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusTxt: { fontFamily: "Inter_600SemiBold", fontSize: 11.5 },

  note: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 17,
    textAlign: "center",
    marginTop: 24,
  },
});
