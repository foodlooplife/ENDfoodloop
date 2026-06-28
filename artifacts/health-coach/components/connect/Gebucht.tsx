import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo } from "react";
import { Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { bookingGroup, isUpcoming } from "@/lib/loopMatch";
import type { Booking } from "@/lib/types";

import { SectionLabel } from "./parts";

function fmtDate(dateISO: string) {
  return new Date(dateISO + "T00:00:00").toLocaleDateString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
}

export function Gebucht() {
  const c = useColors();
  const { bookings, cancelBooking } = useFoodLoop();

  const { active, past } = useMemo(() => {
    const a: Booking[] = [];
    const p: Booking[] = [];
    for (const b of bookings) {
      (isUpcoming(b.dateISO, b.time) ? a : p).push(b);
    }
    a.sort((x, y) => (x.dateISO + x.time).localeCompare(y.dateISO + y.time));
    p.sort((x, y) => (y.dateISO + y.time).localeCompare(x.dateISO + x.time));
    return { active: a, past: p };
  }, [bookings]);

  const grouped = useMemo(() => {
    const map = new Map<string, Booking[]>();
    for (const b of past) {
      const g = bookingGroup(b.dateISO);
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(b);
    }
    return Array.from(map.entries());
  }, [past]);

  if (bookings.length === 0) {
    return (
      <View style={styles.empty}>
        <View style={[styles.emptyIcon, { backgroundColor: c.surfaceSunken }]}>
          <Feather name="calendar" size={22} color={c.tertiary} />
        </View>
        <Text style={[styles.emptyTitle, { color: c.ink }]}>Noch keine Buchungen</Text>
        <Text style={[styles.emptyBody, { color: c.tertiary }]}>
          Deine gebuchten und vergangenen Sessions erscheinen hier – inklusive
          deinem persönlichen Verlauf.
        </Text>
        <Pressable
          onPress={() => {
            tapFeedback();
            router.push("/(tabs)/discover" as never);
          }}
          style={[styles.emptyCta, { backgroundColor: c.ink }]}
        >
          <Text style={styles.emptyCtaTxt}>Partner entdecken</Text>
        </Pressable>
      </View>
    );
  }

  const onCancel = (b: Booking) => {
    if (Platform.OS === "web") {
      cancelBooking(b.id);
      return;
    }
    Alert.alert(
      "Session stornieren?",
      `${b.sessionTitle} bei ${b.partner} – kostenlos bis 24 h vorher.`,
      [
        { text: "Behalten", style: "cancel" },
        { text: "Stornieren", onPress: () => cancelBooking(b.id) },
      ],
    );
  };

  return (
    <View style={{ gap: 22 }}>
      {active.length > 0 ? (
        <View>
          <SectionLabel label="AKTIV · ANSTEHEND" />
          <View style={{ gap: 12 }}>
            {active.map((b) => (
              <View
                key={b.id}
                style={[styles.card, { backgroundColor: c.ink, borderRadius: c.radiusLg }]}
              >
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardEyebrowLight}>
                      {fmtDate(b.dateISO).toUpperCase()} · {b.time}
                    </Text>
                    <Text style={styles.cardTitleLight}>{b.sessionTitle}</Text>
                    <Text style={styles.cardMetaLight}>
                      {b.partner} · {b.category}
                    </Text>
                  </View>
                  <View style={styles.statusPillLight}>
                    <Text style={styles.statusPillLightTxt}>Gebucht</Text>
                  </View>
                </View>
                <Pressable onPress={() => onCancel(b)} style={styles.cancelBtn} hitSlop={6}>
                  <Feather name="x" size={13} color="rgba(255,255,255,0.7)" />
                  <Text style={styles.cancelTxt}>Stornieren</Text>
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {grouped.map(([group, items]) => (
        <View key={group}>
          <SectionLabel label={group} />
          <View style={{ gap: 12 }}>
            {items.map((b) => (
              <View
                key={b.id}
                style={[
                  styles.card,
                  { backgroundColor: c.surface, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: c.radiusLg },
                ]}
              >
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardEyebrow, { color: c.tertiary }]}>
                      {fmtDate(b.dateISO).toUpperCase()} · {b.time}
                    </Text>
                    <Text style={[styles.cardTitle, { color: c.ink }]}>{b.sessionTitle}</Text>
                    <Text style={[styles.cardMeta, { color: c.secondary }]}>
                      {b.partner} · {b.category}
                    </Text>
                  </View>
                </View>
                {b.rated ? (
                  <View style={[styles.ratedRow, { borderTopColor: c.border }]}>
                    <Feather name="check" size={14} color={c.ink} />
                    <Text style={[styles.ratedTxt, { color: c.secondary }]}>Bewertet</Text>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => {
                      tapFeedback();
                      router.push(`/rate?bookingId=${b.id}` as never);
                    }}
                    style={[styles.rateBtn, { borderTopColor: c.border }]}
                  >
                    <Text style={[styles.rateTxt, { color: c.ink }]}>Bewerten</Text>
                    <Feather name="arrow-right" size={15} color={c.ink} />
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18 },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  cardEyebrow: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 0.8 },
  cardEyebrowLight: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 0.8,
    color: "rgba(255,255,255,0.6)",
  },
  cardTitle: { fontFamily: "Inter_700Bold", fontSize: 17, marginTop: 5 },
  cardTitleLight: { fontFamily: "Inter_700Bold", fontSize: 17, marginTop: 5, color: "#fff" },
  cardMeta: { fontFamily: "Inter_400Regular", fontSize: 13, marginTop: 3 },
  cardMetaLight: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    marginTop: 3,
    color: "rgba(255,255,255,0.7)",
  },
  statusPillLight: {
    backgroundColor: "rgba(255,255,255,0.16)",
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusPillLightTxt: { fontFamily: "Inter_600SemiBold", fontSize: 11, color: "#fff" },
  cancelBtn: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 14 },
  cancelTxt: { fontFamily: "Inter_500Medium", fontSize: 13, color: "rgba(255,255,255,0.7)" },
  rateBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    paddingTop: 13,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rateTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  ratedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 14,
    paddingTop: 13,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  ratedTxt: { fontFamily: "Inter_500Medium", fontSize: 13 },
  empty: { alignItems: "center", paddingVertical: 60, paddingHorizontal: 20 },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: { fontFamily: "Inter_700Bold", fontSize: 18 },
  emptyBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 8,
  },
  emptyCta: { marginTop: 20, paddingHorizontal: 22, paddingVertical: 13, borderRadius: 14 },
  emptyCtaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" },
});
