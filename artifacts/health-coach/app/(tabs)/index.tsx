import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionCard } from "@/components/ActionCard";
import { DriverCard } from "@/components/DriverCard";
import { LogoMark } from "@/components/Logo";
import { PillarCard } from "@/components/PillarCard";
import { PlanTimeline } from "@/components/PlanTimeline";
import { ScoreRing } from "@/components/ScoreRing";
import { Card, SectionHeader, tapFeedback, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { dailySummary } from "@/lib/coach";
import { PILLAR_META } from "@/lib/scoreEngine";
import { PillarKey } from "@/lib/types";

function todayLabel() {
  return new Date().toLocaleDateString("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

function clockLabel() {
  return new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

function greetingLabel() {
  const h = new Date().getHours();
  if (h < 11) return "Guten Morgen";
  if (h < 17) return "Guten Tag";
  return "Guten Abend";
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

// Deterministic, pillar-specific status copy derived from the live pillar score.
function pillarStatus(k: PillarKey, s: number): string {
  const low = s < 55;
  const mid = s < 70;
  switch (k) {
    case "recover":
      return low ? "Braucht Aufmerksamkeit" : mid ? "Im Aufbau" : "Stabil";
    case "move":
      return low ? "Intensität reduzieren" : mid ? "Moderat halten" : "Bereit";
    case "fuel":
      return low ? "Proteinziel offen" : mid ? "Timing optimieren" : "Ausgewogen";
    case "mind":
      return low ? "Stress hoch" : mid ? "Achtsam bleiben" : "Stabil";
  }
}

const LOOP_FLOW = ["Daten", "Score", "Coach", "Aktion", "Ergebnis", "Besserer Score"];

export default function TodayScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { profile, score, plan, togglePlanAction, checkin } = useFoodLoop();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  const pillarKeys: PillarKey[] = ["recover", "move", "fuel", "mind"];
  const topDrivers = score.drivers.slice(0, 3);
  const limiting = score.drivers.find((d) => d.direction === "negative");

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
        {/* Command-center header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={styles.brandRow}>
              <LogoMark size={18} color={c.ink} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>
                Dein tägliches Gesundheits-Cockpit
              </Text>
            </View>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.6, marginTop: 6 }}>
              {greetingLabel()}, {profile.displayName}
            </Text>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary, marginTop: 2 }}>
              {clockLabel()} · {todayLabel()}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => router.push("/(tabs)/community")}
              onPressIn={tapFeedback}
              style={[styles.iconBtn, { backgroundColor: c.surface, borderColor: c.border }]}
              hitSlop={6}
            >
              <Feather name="users" size={18} color={c.ink} />
            </Pressable>
            <Pressable
              onPress={() => router.push("/(tabs)/profile")}
              onPressIn={tapFeedback}
              style={[styles.avatar, { backgroundColor: withAlpha(c.ink, 0.06), borderColor: c.border }]}
              hitSlop={6}
            >
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink }}>
                {initials(profile.displayName)}
              </Text>
            </Pressable>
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
              {/* Status line: what the score means today + why */}
              <View style={styles.statusBlock}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink, textAlign: "center", letterSpacing: -0.2 }}>
                  {limiting
                    ? `${PILLAR_META[limiting.pillar as PillarKey].label} ist heute limitiert`
                    : "Alle Systeme stabil"}
                </Text>
                {limiting ? (
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, textAlign: "center", marginTop: 4, lineHeight: 19 }}>
                    {limiting.explanation}
                  </Text>
                ) : null}
              </View>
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

        {/* Daily check-in CTA (stateful daily hook) */}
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

        {/* AI Coach recommendation */}
        <View style={{ height: 24 }} />
        <Animated.View entering={FadeInDown.delay(170).duration(520)}>
          <Card style={{ backgroundColor: c.ink }}>
            <View style={styles.coachRow}>
              <View style={[styles.coachIcon, { backgroundColor: withAlpha("#FFFFFF", 0.14) }]}>
                <Feather name="message-circle" size={20} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: "#fff" }}>
                  AI Coach
                </Text>
                <Text
                  style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: withAlpha("#FFFFFF", 0.72), marginTop: 4, lineHeight: 19 }}
                  numberOfLines={3}
                >
                  {dailySummary(score)}
                </Text>
              </View>
            </View>
            <View style={styles.coachButtons}>
              <Pressable
                onPress={() => router.push("/(tabs)/coach")}
                onPressIn={tapFeedback}
                style={({ pressed }) => [
                  styles.coachPrimary,
                  { backgroundColor: "#fff" },
                  pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
                ]}
              >
                <Feather name="zap" size={16} color={c.ink} />
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
                  Heutigen Plan starten
                </Text>
              </Pressable>
              <Pressable
                onPress={() => router.push("/(tabs)/coach?intent=ask")}
                onPressIn={tapFeedback}
                style={({ pressed }) => [
                  styles.coachSecondary,
                  { borderColor: withAlpha("#FFFFFF", 0.3) },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>
                  Coach fragen
                </Text>
              </Pressable>
            </View>
          </Card>
        </Animated.View>

        {/* Pillars 2x2 */}
        <View style={{ height: 24 }} />
        <Animated.View entering={FadeInDown.delay(230).duration(520)}>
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
                status={pillarStatus(k, score.pillars[k].score)}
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
                status={pillarStatus(k, score.pillars[k].score)}
                compact
                onPress={() => router.push(`/pillar/${k}`)}
              />
            ))}
          </View>
        </Animated.View>

        {/* Recommended actions — score → action → transaction */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(290).duration(520)}>
          <SectionHeader title="Empfohlene Aktionen" />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 12, paddingRight: 4, paddingVertical: 2 }}
          >
            <ActionCard
              icon="calendar"
              title="Mobility-Kurs buchen"
              subtitle="Beste Recovery-Aktion heute"
              cta="Verbinden"
              onPress={() => router.push("/(tabs)/discover")}
            />
            <ActionCard
              icon="shopping-bag"
              title="Recovery-Protokoll"
              subtitle="Magnesium + früheres Abendessen"
              cta="Shop"
              onPress={() => router.push("/(tabs)/discover")}
            />
            <ActionCard
              icon="edit-3"
              title="Check-in machen"
              subtitle="Sag FoodLoop, wie du dich fühlst"
              cta="Check-in"
              onPress={() => router.push("/checkin")}
            />
          </ScrollView>
        </Animated.View>

        {/* Top drivers */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(350).duration(520)}>
          <SectionHeader title="Wichtigste Treiber" />
          <View style={{ gap: 12 }}>
            {topDrivers.map((d) => (
              <DriverCard key={d.metricKey} driver={d} />
            ))}
          </View>
        </Animated.View>

        {/* Plan */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(410).duration(520)}>
          <SectionHeader title="Heutiger Plan" />
          <PlanTimeline plan={plan} onToggle={togglePlanAction} />
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 8, lineHeight: 16 }}>
            {PILLAR_META.recover.label} {Math.round(score.pillars.recover.score)} ·{" "}
            {PILLAR_META.move.label} {Math.round(score.pillars.move.score)} ·{" "}
            {PILLAR_META.fuel.label} {Math.round(score.pillars.fuel.score)} ·{" "}
            {PILLAR_META.mind.label} {Math.round(score.pillars.mind.score)}
          </Text>
        </Animated.View>

        {/* Feedback loop */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(470).duration(520)}>
          <Card>
            <View style={styles.loopHeader}>
              <View style={[styles.loopIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
                <Feather name="trending-up" size={18} color={c.ink} />
              </View>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink, flex: 1 }}>
                Dein Gesundheitsgraph lernt
              </Text>
            </View>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 10, lineHeight: 19 }}>
              Jeder Check-in, jedes Training, jede Mahlzeit und jedes Schlafsignal verbessert den Score von morgen.
            </Text>
            <View style={styles.loopFlow}>
              {LOOP_FLOW.map((step, i) => (
                <React.Fragment key={step}>
                  <View style={[styles.loopChip, { backgroundColor: withAlpha(c.ink, 0.05) }]}>
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.ink }}>{step}</Text>
                  </View>
                  {i < LOOP_FLOW.length - 1 ? (
                    <Feather name="chevron-right" size={14} color={c.tertiary} />
                  ) : null}
                </React.Fragment>
              ))}
            </View>
          </Card>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 2,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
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
  statusBlock: {
    marginTop: 18,
    paddingHorizontal: 8,
  },
  heroFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    marginTop: 20,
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
  coachButtons: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  coachPrimary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
  },
  coachSecondary: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  loopHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  loopIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  loopFlow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 14,
  },
  loopChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
});
