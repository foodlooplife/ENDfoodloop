import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge, withAlpha } from "@/components/ui";
import {
  demoPartners,
  demoProducts,
  useFoodLoop,
} from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";

type Tab = "shop" | "connect";

export default function DiscoverScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { cart, addToCart, bookings, addBooking, score } = useFoodLoop();
  const [tab, setTab] = useState<Tab>("shop");

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  // Prioritize products whose pillar is weakest today
  const ranked = [...demoProducts].sort(
    (a, b) => score.pillars[a.pillar].score - score.pillars[b.pillar].score,
  );
  const partnersRanked = [...demoPartners].sort(
    (a, b) => Number(b.matchToday) - Number(a.matchToday),
  );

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
          Entdecken
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 15, color: c.tertiary, marginBottom: 18 }}>
          Empfehlungen passend zu deinem Score
        </Text>

        {/* Segmented control */}
        <View style={[styles.segment, { backgroundColor: c.surfaceSunken }]}>
          {(["shop", "connect"] as Tab[]).map((t) => (
            <Pressable
              key={t}
              onPress={() => setTab(t)}
              style={[
                styles.segmentBtn,
                tab === t && { backgroundColor: c.surface },
              ]}
            >
              <Text
                style={{
                  fontFamily: "Inter_600SemiBold",
                  fontSize: 14,
                  color: tab === t ? c.ink : c.tertiary,
                }}
              >
                {t === "shop" ? "Shop" : "Connect"}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={{ height: 18 }} />

        {tab === "shop" ? (
          <View style={{ gap: 14 }}>
            {ranked.map((p) => {
              const inCart = cart.includes(p.id);
              const color = c[p.pillar];
              return (
                <View
                  key={p.id}
                  style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}
                >
                  <View style={styles.cardTop}>
                    <View style={[styles.thumb, { backgroundColor: withAlpha(color, 0.12) }]}>
                      <Feather name={PILLAR_META[p.pillar].icon as any} size={20} color={color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>
                        {p.name}
                      </Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 1 }}>
                        {p.category}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink }}>
                      €{p.price.toFixed(2).replace(".", ",")}
                    </Text>
                  </View>

                  <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                    <Badge label={`Evidenz: ${p.evidenceTier}`} color={evidenceColor(p.evidenceTier, c)} />
                    <Badge label={PILLAR_META[p.pillar].label} color={color} />
                  </View>

                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 12, lineHeight: 19 }}>
                    {p.reason}
                  </Text>

                  <Pressable
                    onPress={() => addToCart(p.id)}
                    style={[
                      styles.cta,
                      { backgroundColor: inCart ? c.surfaceSunken : c.ink },
                    ]}
                  >
                    <Feather
                      name={inCart ? "check" : "shopping-bag"}
                      size={16}
                      color={inCart ? c.secondary : "#fff"}
                    />
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: inCart ? c.secondary : "#fff" }}>
                      {inCart ? "Im Warenkorb" : "Hinzufügen"}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 4, lineHeight: 16 }}>
              Empfehlungen sind kein medizinischer Rat. Evidenz-Tiers zeigen die Studienlage.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 14 }}>
            {partnersRanked.map((p) => {
              const color = c[p.pillar];
              const booked = bookings.some((b) => b.partner === p.name);
              return (
                <View
                  key={p.id}
                  style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}
                >
                  <View style={styles.cardTop}>
                    <View style={[styles.thumb, { backgroundColor: withAlpha(color, 0.12) }]}>
                      <Feather name={PILLAR_META[p.pillar].icon as any} size={20} color={color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>
                        {p.name}
                      </Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 1 }}>
                        {p.category} · {p.distanceKm.toFixed(1)} km
                      </Text>
                    </View>
                    <View style={styles.rating}>
                      <Feather name="star" size={13} color={c.orange} />
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                        {p.quality.toFixed(1)}
                      </Text>
                    </View>
                  </View>

                  {p.matchToday ? (
                    <View style={{ marginTop: 12 }}>
                      <Badge label="Passt zu heute" color={c.indigo} tone="soft" />
                    </View>
                  ) : null}

                  <View style={styles.slots}>
                    {p.slots.map((s) => {
                      const isBooked = bookings.some(
                        (b) => b.partner === p.name && b.slot === s,
                      );
                      return (
                        <Pressable
                          key={s}
                          onPress={() => addBooking(p.name, s)}
                          style={[
                            styles.slot,
                            {
                              backgroundColor: isBooked ? color : c.backgroundAlt,
                              borderColor: isBooked ? color : c.border,
                            },
                          ]}
                        >
                          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: isBooked ? "#fff" : c.ink }}>
                            {s}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {booked ? (
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.green, marginTop: 10 }}>
                      ✓ Gebucht (Demo)
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function evidenceColor(tier: string, c: ReturnType<typeof useColors>) {
  if (tier === "Stark") return c.green;
  if (tier === "Moderat") return c.blue;
  return c.orange;
}

const styles = StyleSheet.create({
  segment: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 14,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 9,
    borderRadius: 11,
  },
  card: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 16,
  },
  rating: { flexDirection: "row", alignItems: "center", gap: 4 },
  slots: { flexDirection: "row", gap: 8, marginTop: 14, flexWrap: "wrap" },
  slot: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
