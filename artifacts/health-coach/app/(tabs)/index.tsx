import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DriverCard } from "@/components/DriverCard";
import { PillarCard } from "@/components/PillarCard";
import { PlanTimeline } from "@/components/PlanTimeline";
import { ScoreRing } from "@/components/ScoreRing";
import { Card, SectionHeader, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";
import { PillarKey } from "@/lib/types";

function todayLabel() {
  return new Date().toLocaleDateString("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export default function TodayScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { profile, score, plan, togglePlanAction, checkin } = useFoodLoop();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  const pillarKeys: PillarKey[] = ["recover", "move", "fuel", "mind"];
  const topDrivers = score.drivers.slice(0, 3);

  const pillarColor: Record<PillarKey, string> = {
    recover: c.recover,
    move: c.move,
    fuel: c.fuel,
    mind: c.mind,
  };
  const orbPillars = pillarKeys.map((k) => ({
    color: pillarColor[k],
    value: score.pillars[k].score,
  }));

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
        <View style={styles.headerRow}>
          <View>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.tertiary }}>
              {todayLabel()}
            </Text>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 30, color: c.ink, letterSpacing: -0.6 }}>
              Hallo {profile.displayName}
            </Text>
          </View>
          <View style={[styles.logoMark, { backgroundColor: c.ink }]}>
            <Feather name="hexagon" size={18} color="#fff" />
          </View>
        </View>

        {/* Hero score */}
        <Animated.View entering={FadeInDown.delay(40).duration(520)}>
          <Pressable onPress={() => router.push("/score-detail")}>
            <LinearGradient
              colors={[c.surface, c.backgroundAlt]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.hero, { borderColor: c.border, borderRadius: c.radiusLg }]}
            >
              <ScoreRing
                value={score.total}
                category={score.category}
                size={210}
                pillars={orbPillars}
              />
              <View style={styles.heroFooter}>
              <View style={styles.confidence}>
                <Feather name="shield" size={13} color={c.tertiary} />
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary }}>
                  Konfidenz {Math.round(score.confidence * 100)}%
                </Text>
              </View>
              <View style={styles.detailLink}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.indigo }}>
                  Details
                </Text>
                <Feather name="chevron-right" size={15} color={c.indigo} />
              </View>
            </View>
            </LinearGradient>
          </Pressable>
        </Animated.View>

        {/* Daily check-in CTA */}
        <View style={{ height: 14 }} />
        <Animated.View entering={FadeInDown.delay(110).duration(520)}>
        <Card
          onPress={() => router.push("/checkin")}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
            backgroundColor: checkin ? c.surface : withAlpha(c.indigo, 0.06),
            borderColor: checkin ? c.border : withAlpha(c.indigo, 0.2),
          }}
        >
          <View style={[styles.checkinIcon, { backgroundColor: withAlpha(checkin ? c.green : c.indigo, 0.14) }]}>
            <Feather name={checkin ? "check-circle" : "edit-3"} size={20} color={checkin ? c.green : c.indigo} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>
              {checkin ? "Check-in erledigt" : "Täglicher Check-in"}
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 2 }}>
              {checkin ? "Werte aktualisieren" : "15 Sekunden — fließt direkt in deinen Score"}
            </Text>
          </View>
          <Feather name="chevron-right" size={20} color={c.tertiary} />
        </Card>
        </Animated.View>

        {/* Pillars 2x2 */}
        <View style={{ height: 24 }} />
        <Animated.View entering={FadeInDown.delay(180).duration(520)}>
        <SectionHeader
          title="Deine Pillars"
          action="Alle"
          onAction={() => router.push("/(tabs)/pillars")}
        />
        <View style={styles.grid}>
          {pillarKeys.slice(0, 2).map((k) => (
            <PillarCard
              key={k}
              pillarKey={k}
              score={score.pillars[k].score}
              compact
              onPress={() => router.push(`/pillar/${k}`)}
            />
          ))}
        </View>
        <View style={[styles.grid, { marginTop: 12 }]}>
          {pillarKeys.slice(2).map((k) => (
            <PillarCard
              key={k}
              pillarKey={k}
              score={score.pillars[k].score}
              compact
              onPress={() => router.push(`/pillar/${k}`)}
            />
          ))}
        </View>
        </Animated.View>

        {/* Top drivers */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(250).duration(520)}>
        <SectionHeader title="Wichtigste Treiber" />
        <View style={{ gap: 12 }}>
          {topDrivers.map((d) => (
            <DriverCard key={d.metricKey} driver={d} />
          ))}
        </View>
        </Animated.View>

        {/* Coach nudge */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(320).duration(520)}>
        <Card
          onPress={() => router.push("/(tabs)/coach")}
          style={{ backgroundColor: c.ink }}
        >
          <View style={styles.coachRow}>
            <View style={[styles.coachIcon, { backgroundColor: withAlpha("#FFFFFF", 0.14) }]}>
              <Feather name="message-circle" size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: "#fff" }}>
                Frag deinen Coach
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: withAlpha("#FFFFFF", 0.7), marginTop: 2 }}>
                Soll ich heute intensiv trainieren?
              </Text>
            </View>
            <Feather name="arrow-up-right" size={20} color="#fff" />
          </View>
        </Card>
        </Animated.View>

        {/* Plan */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(390).duration(520)}>
        <SectionHeader title="Heutiger Plan" />
        <PlanTimeline plan={plan} onToggle={togglePlanAction} />

        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 8, lineHeight: 16 }}>
          {PILLAR_META.recover.label} {Math.round(score.pillars.recover.score)} ·{" "}
          {PILLAR_META.move.label} {Math.round(score.pillars.move.score)} ·{" "}
          {PILLAR_META.fuel.label} {Math.round(score.pillars.fuel.score)} ·{" "}
          {PILLAR_META.mind.label} {Math.round(score.pillars.mind.score)}
        </Text>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  logoMark: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  hero: {
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 20,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 14 },
    elevation: 3,
  },
  heroFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    marginTop: 22,
  },
  confidence: { flexDirection: "row", alignItems: "center", gap: 6 },
  detailLink: { flexDirection: "row", alignItems: "center", gap: 2 },
  grid: { flexDirection: "row", gap: 12 },
  checkinIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  coachRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  coachIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
});
