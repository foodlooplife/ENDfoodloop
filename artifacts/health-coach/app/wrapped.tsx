import { Feather } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Card, SectionHeader, tapFeedback, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { buildWrapped, type WrappedPeriod } from "@/lib/community";

export default function WrappedScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const {
    profile,
    score,
    history,
    joinedChallenges,
    bookings,
    buddyConnections,
    realBuddies,
    challengeCheckins,
  } = useFoodLoop();

  const [period, setPeriod] = useState<WrappedPeriod>("year");
  const [toast, setToast] = useState<string | null>(null);

  const wrapped = useMemo(
    () =>
      buildWrapped({
        history,
        score,
        name: profile.displayName,
        period,
        counts: {
          challenges: joinedChallenges.length,
          bookings: bookings.length,
          buddies: buddyConnections.length + realBuddies.length,
          checkins: challengeCheckins.length,
        },
      }),
    [history, score, profile.displayName, period, joinedChallenges.length, bookings.length, buddyConnections.length, realBuddies.length, challengeCheckins.length],
  );

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const handleShare = async () => {
    tapFeedback();
    if (Platform.OS === "web") {
      setToast("Teilen ist auf dem Gerät verfügbar. Vorschau des Texts unten.");
      return;
    }
    try {
      await Share.share({ message: wrapped.shareText });
    } catch {
      setToast("Teilen abgebrochen.");
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 80, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
          FoodLoop Wrapped
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 6, lineHeight: 20 }}>
          {wrapped.periodLabel} — deterministisch aus deinen Daten, bereit zum Teilen.
        </Text>

        {/* Period toggle */}
        <View style={{ flexDirection: "row", gap: 8, marginTop: 16, backgroundColor: withAlpha(c.ink, 0.05), borderRadius: 999, padding: 4 }}>
          {([
            { key: "year" as const, label: "Jahr" },
            { key: "quarter" as const, label: "90 Tage" },
          ]).map((opt) => {
            const active = period === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => { tapFeedback(); setPeriod(opt.key); }}
                style={{ flex: 1, paddingVertical: 9, borderRadius: 999, alignItems: "center", backgroundColor: active ? c.ink : "transparent" }}
              >
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: active ? "#fff" : c.secondary }}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Hero card */}
        <Card style={{ marginTop: 16, backgroundColor: c.ink }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: withAlpha("#FFFFFF", 0.7) }}>
            {wrapped.name}, deine stärkste Säule
          </Text>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 40, color: "#fff", letterSpacing: -1, marginTop: 4 }}>
            {wrapped.topPillarLabel}
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: withAlpha("#FFFFFF", 0.75), lineHeight: 19, marginTop: 6 }}>
            {wrapped.daysTracked} Tage getrackt · Bester Score {wrapped.bestScore} · Ø {wrapped.avgScore}
          </Text>
        </Card>

        {/* Stat grid */}
        <View style={{ height: 22 }} />
        <SectionHeader title="Deine Zahlen" />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {wrapped.stats.map((s) => (
            <Card key={s.key} style={{ width: "47.5%", flexGrow: 1 }}>
              <View style={[styles.icon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
                <Feather name={s.icon as React.ComponentProps<typeof Feather>["name"]} size={18} color={c.ink} />
              </View>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, marginTop: 12, letterSpacing: -0.4 }}>
                {s.value}
              </Text>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink, marginTop: 2 }}>
                {s.label}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, marginTop: 2, lineHeight: 15 }}>
                {s.caption}
              </Text>
            </Card>
          ))}
        </View>

        {/* Highlights */}
        <View style={{ height: 22 }} />
        <SectionHeader title="Highlights" />
        <Card style={{ gap: 12 }}>
          {wrapped.highlights.map((h, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
              <Feather name="star" size={15} color={c.ink} style={{ marginTop: 2 }} />
              <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 14, color: c.ink, lineHeight: 20 }}>
                {h}
              </Text>
            </View>
          ))}
        </Card>

        {/* Share */}
        <Pressable
          onPress={handleShare}
          style={{ marginTop: 22, backgroundColor: c.ink, paddingVertical: 15, borderRadius: 999, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8 }}
        >
          <Feather name="share-2" size={17} color="#fff" />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>
            Wrapped teilen
          </Text>
        </Pressable>

        {toast ? (
          <View style={{ marginTop: 12, backgroundColor: withAlpha(c.ink, 0.06), borderRadius: c.radius, padding: 14, flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
            <Feather name="info" size={16} color={c.ink} style={{ marginTop: 1 }} />
            <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink, lineHeight: 18 }}>
              {toast}
            </Text>
          </View>
        ) : null}

        {/* Share preview */}
        <View style={{ marginTop: 14, backgroundColor: withAlpha(c.ink, 0.04), borderRadius: c.radius, padding: 16 }}>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 20 }}>
            {wrapped.shareText}
          </Text>
        </View>

        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 16, lineHeight: 16 }}>
          Demo-Wrapped. Alle Werte sind deterministisch aus deiner Health-Graph-Historie berechnet.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
});
