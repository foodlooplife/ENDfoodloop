import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionCard } from "@/components/ActionCard";
import { DriverCard } from "@/components/DriverCard";
import { HealthGraphConstellation } from "@/components/HealthGraphConstellation";
import { LogoMark } from "@/components/Logo";
import { PlanTimeline } from "@/components/PlanTimeline";
import { ScoreRing } from "@/components/ScoreRing";
import { ScoreTrend } from "@/components/ScoreTrend";
import { Card, ProgressBar, SectionHeader, tapFeedback, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { buildScoreSeries, PILLAR_META } from "@/lib/scoreEngine";
import { getProduct } from "@/lib/shopServices";
import { dailySummary } from "@/lib/coach";
import { currentPhase, latestEntry as rehabLatestEntry, loadClearance } from "@/lib/rehabEngine";
import { PillarKey, RecommendationType } from "@/lib/types";

function eyebrowLabel() {
  return new Date()
    .toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })
    .toUpperCase();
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

const RECO_ICON: Record<RecommendationType, React.ComponentProps<typeof Feather>["name"]> = {
  recover: "moon",
  move: "activity",
  fuel: "coffee",
  mind: "wind",
  shop: "shopping-bag",
  connect: "calendar",
  rehab: "activity",
};

function recoRoute(type: RecommendationType, pillar: PillarKey): string {
  if (type === "shop") return "/shop";
  if (type === "connect") return "/(tabs)/discover";
  if (type === "rehab") return "/rehab";
  return `/pillar/${pillar}`;
}

export default function TodayScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    profile,
    score,
    lifeScore,
    plan,
    togglePlanAction,
    checkin,
    history,
    lifeScoreSeries,
    recommendations,
    feedbackReminder,
    activeTravelPlan,
    rehabCase,
    rehabEntries,
    rehabDaily,
  } = useFoodLoop();

  const reminderProduct = feedbackReminder
    ? getProduct(feedbackReminder.purchase.productId)
    : undefined;

  const todayISO = history[history.length - 1]?.date ?? "";
  const activeRehab = rehabCase?.active ? rehabCase : null;
  const rehabPhaseInfo = activeRehab
    ? currentPhase(activeRehab, rehabLatestEntry(rehabEntries, todayISO), todayISO)
    : null;
  const rehabClearance = rehabDaily ? loadClearance(rehabDaily) : null;

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  const pillarKeys: PillarKey[] = ["recover", "move", "fuel", "mind"];
  const topDrivers = score.drivers.slice(0, 3);
  const limiting = score.drivers.find((d) => d.direction === "negative");
  const focus = recommendations[0];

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

  const series = buildScoreSeries(history, 90);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 14,
          paddingBottom: bottomPad + 110,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Editorial header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={styles.brandRow}>
              <LogoMark size={15} color={c.tertiary} />
              <Text style={styles.eyebrow}>
                {eyebrowLabel()} · {clockLabel()}
              </Text>
            </View>
            <Text style={styles.greeting}>
              {greetingLabel()},{"\n"}
              {profile.displayName}.
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => router.push("/discover")}
              onPressIn={tapFeedback}
              style={[styles.iconBtn, { backgroundColor: c.surface, borderColor: c.border }]}
              hitSlop={6}
            >
              <Feather name="users" size={17} color={c.ink} />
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

        {/* Cinematic, boxless hero — the verdict of the day */}
        <Animated.View entering={FadeInDown.delay(40).duration(560)} style={styles.hero}>
          <Pressable
            onPress={() => router.push("/score-detail")}
            onPressIn={tapFeedback}
            style={({ pressed }) => [{ alignItems: "center" }, pressed && { opacity: 0.96 }]}
          >
            <Text style={styles.heroEyebrow}>FOODLOOP LIFE SCORE</Text>
            <View style={{ height: 6 }} />
            <ScoreRing value={lifeScore.total} category={lifeScore.category} size={224} pillars={orbPillars} />
            {lifeScore.deltaVsYesterday !== null && lifeScore.deltaVsYesterday !== 0 ? (
              <View style={styles.deltaRow}>
                <Feather
                  name={lifeScore.deltaVsYesterday > 0 ? "trending-up" : "trending-down"}
                  size={13}
                  color={c.secondary}
                />
                <Text style={styles.deltaText}>
                  {lifeScore.deltaVsYesterday > 0 ? "+" : ""}
                  {lifeScore.deltaVsYesterday} ggü. gestern
                </Text>
              </View>
            ) : null}
            <View style={styles.verdict}>
              <Text style={styles.verdictTitle}>
                {limiting
                  ? `${PILLAR_META[limiting.pillar as PillarKey].label} ist heute limitiert`
                  : "Alle Systeme stabil"}
              </Text>
              {limiting ? (
                <Text style={styles.verdictBody}>{limiting.explanation}</Text>
              ) : (
                <Text style={styles.verdictBody}>
                  Deine vier Pillars sind heute in Balance — halte das Tempo.
                </Text>
              )}
              <Text style={styles.lifeBreakdown}>
                Biologie {Math.round(lifeScore.bioTotal)} · Consistency{" "}
                {lifeScore.consistency.score} · Social {lifeScore.social.score} · Lifestyle{" "}
                {lifeScore.lifestyle.score}
              </Text>
            </View>
          </Pressable>

          {/* Inline pillar micro-readout */}
          <View style={styles.readout}>
            {pillarKeys.map((k) => (
              <Pressable
                key={k}
                onPress={() => router.push(`/pillar/${k}` as never)}
                onPressIn={tapFeedback}
                style={({ pressed }) => [styles.readoutCol, pressed && { opacity: 0.6 }]}
              >
                <Text style={styles.readoutLabel}>{PILLAR_META[k].label.toUpperCase()}</Text>
                <Text style={styles.readoutValue}>{Math.round(score.pillars[k].score)}</Text>
                <View style={styles.readoutBarWrap}>
                  <ProgressBar value={score.pillars[k].score} color={pillarColor[k]} />
                </View>
              </Pressable>
            ))}
          </View>

          <View style={[styles.heroFooter, { borderTopColor: c.border }]}>
            <View style={styles.confidence}>
              <Feather name="shield" size={13} color={c.tertiary} />
              <Text style={styles.metaCaption}>Konfidenz {Math.round(score.confidence * 100)}%</Text>
            </View>
            <Pressable
              onPress={() => router.push("/score-detail")}
              onPressIn={tapFeedback}
              style={styles.detailLink}
              hitSlop={8}
            >
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                Score-Details
              </Text>
              <Feather name="arrow-up-right" size={15} color={c.ink} />
            </Pressable>
          </View>
        </Animated.View>

        {/* Fokus heute — the single most important next step */}
        <View style={{ height: 24 }} />
        <Animated.View entering={FadeInDown.delay(110).duration(520)}>
          <SectionHeader title="Fokus heute" />
          <Card
            onPress={() =>
              focus
                ? router.push(recoRoute(focus.type, focus.pillar) as never)
                : router.push("/(tabs)/coach")
            }
            style={styles.focusCard}
          >
            <View style={[styles.focusIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
              <Feather name={focus ? RECO_ICON[focus.type] : "check-circle"} size={22} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.focusTitle}>
                {focus ? focus.title : "Du bist auf Kurs"}
              </Text>
              <Text style={styles.focusReason} numberOfLines={2}>
                {focus ? focus.reason : "Keine kritischen Treiber — folge deinem Plan und bleib konsistent."}
              </Text>
              <View style={styles.focusCta}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                  {focus ? focus.action : "Plan ansehen"}
                </Text>
                <Feather name="chevron-right" size={16} color={c.ink} />
              </View>
            </View>
          </Card>
        </Animated.View>

        {/* Daily check-in — the daily hook */}
        <View style={{ height: 12 }} />
        <Animated.View entering={FadeInDown.delay(160).duration(520)}>
          <Card
            onPress={() => router.push("/checkin")}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              backgroundColor: checkin ? c.surface : c.ink,
              borderColor: checkin ? c.border : c.ink,
            }}
          >
            <View
              style={[
                styles.checkinIcon,
                { backgroundColor: checkin ? withAlpha(c.ink, 0.06) : withAlpha("#FFFFFF", 0.14) },
              ]}
            >
              <Feather
                name={checkin ? "check-circle" : "edit-3"}
                size={20}
                color={checkin ? c.ink : "#fff"}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: checkin ? c.ink : "#fff" }}>
                {checkin ? "Check-in erledigt" : "Täglicher Check-in"}
              </Text>
              <Text
                style={{
                  fontFamily: "Inter_400Regular",
                  fontSize: 13,
                  color: checkin ? c.secondary : withAlpha("#FFFFFF", 0.72),
                  marginTop: 2,
                }}
              >
                {checkin ? "Werte aktualisieren" : "15 Sekunden — fließt direkt in deinen Score"}
              </Text>
            </View>
            <Feather name="chevron-right" size={20} color={checkin ? c.tertiary : withAlpha("#FFFFFF", 0.6)} />
          </Card>
        </Animated.View>

        {/* Travel Mode — active-trip adjustments */}
        {activeTravelPlan ? (
          <>
            <View style={{ height: 12 }} />
            <Animated.View entering={FadeInDown.delay(180).duration(520)}>
              <Card onPress={() => router.push("/travel" as never)}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={[styles.checkinIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
                    <Feather name="navigation" size={20} color={c.ink} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink }}>
                        Travel Mode aktiv
                      </Text>
                      <View style={{ backgroundColor: c.ink, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 10, color: "#fff", letterSpacing: 0.3 }}>
                          {activeTravelPlan.destination.toUpperCase()}
                        </Text>
                      </View>
                    </View>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 3, lineHeight: 18 }}>
                      {activeTravelPlan.summary}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={20} color={c.tertiary} />
                </View>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
                  {[
                    { label: "Schlaf", value: `${activeTravelPlan.bedtimeShifted} Uhr` },
                    { label: "Koffein bis", value: `${activeTravelPlan.caffeineCutoffShifted} Uhr` },
                    { label: "Schritte", value: activeTravelPlan.stepGoal.toLocaleString("de-DE") },
                  ].map((s) => (
                    <View key={s.label} style={{ flex: 1, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 10 }}>
                      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink, letterSpacing: -0.3 }}>
                        {s.value}
                      </Text>
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.tertiary, marginTop: 2 }}>
                        {s.label}
                      </Text>
                    </View>
                  ))}
                </View>
              </Card>
            </Animated.View>
          </>
        ) : null}

        {/* Rehab Mode — compact status card, visible only when a case is active */}
        {activeRehab && rehabPhaseInfo && rehabDaily && rehabClearance ? (
          <>
            <View style={{ height: 12 }} />
            <Animated.View entering={FadeInDown.delay(188).duration(520)}>
              <Card onPress={() => router.push("/rehab" as never)}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={[styles.checkinIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
                    <Feather name="activity" size={20} color={c.ink} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink }}>
                        Reha-Modus
                      </Text>
                      <View
                        style={{
                          backgroundColor: c.ink,
                          borderRadius: 999,
                          paddingHorizontal: 8,
                          paddingVertical: 2,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: "Inter_600SemiBold",
                            fontSize: 10,
                            color: "#fff",
                            letterSpacing: 0.3,
                          }}
                        >
                          {rehabPhaseInfo.phase.label.toUpperCase()}
                        </Text>
                      </View>
                    </View>
                    <Text
                      style={{
                        fontFamily: "Inter_400Regular",
                        fontSize: 13,
                        color: c.secondary,
                        marginTop: 3,
                        lineHeight: 18,
                      }}
                      numberOfLines={2}
                    >
                      {rehabDaily.headline}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={20} color={c.tertiary} />
                </View>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
                  {[
                    {
                      label: "Phase",
                      value: `${rehabPhaseInfo.index + 1} / ${rehabPhaseInfo.phases.length}`,
                    },
                    {
                      label: "Belastung",
                      value: `${rehabClearance.loadCap} %`,
                    },
                    {
                      label: "Freigabe",
                      value: rehabClearance.label,
                    },
                  ].map((s) => (
                    <View
                      key={s.label}
                      style={{
                        flex: 1,
                        borderWidth: StyleSheet.hairlineWidth,
                        borderColor: c.border,
                        borderRadius: 12,
                        paddingVertical: 10,
                        paddingHorizontal: 10,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: "Inter_700Bold",
                          fontSize: 13,
                          color: c.ink,
                          letterSpacing: -0.2,
                        }}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {s.value}
                      </Text>
                      <Text
                        style={{
                          fontFamily: "Inter_500Medium",
                          fontSize: 11,
                          color: c.tertiary,
                          marginTop: 2,
                        }}
                      >
                        {s.label}
                      </Text>
                    </View>
                  ))}
                </View>
                <Pressable
                  onPress={() => router.push("/rehab-entry" as never)}
                  onPressIn={tapFeedback}
                  style={({ pressed }) => [
                    {
                      marginTop: 12,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: c.borderStrong,
                      borderRadius: 12,
                      paddingVertical: 11,
                      alignItems: "center",
                      flexDirection: "row",
                      justifyContent: "center",
                      gap: 8,
                    },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Feather name="edit-3" size={15} color={c.ink} />
                  <Text
                    style={{
                      fontFamily: "Inter_600SemiBold",
                      fontSize: 14,
                      color: c.ink,
                    }}
                  >
                    Heute erfassen
                  </Text>
                </Pressable>
              </Card>
            </Animated.View>
          </>
        ) : null}

        {/* Feedback reminder — close the Score-to-Cart loop */}
        {feedbackReminder && reminderProduct ? (
          <>
            <View style={{ height: 12 }} />
            <Animated.View entering={FadeInDown.delay(185).duration(520)}>
              <Card
                onPress={() =>
                  router.push(
                    `/product-feedback?purchaseId=${feedbackReminder.purchase.id}` as never,
                  )
                }
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 14,
                  backgroundColor: c.surface,
                  borderColor: c.borderStrong,
                }}
              >
                <View
                  style={[
                    styles.checkinIcon,
                    { backgroundColor: withAlpha(c.ink, 0.06) },
                  ]}
                >
                  <Feather name="message-square" size={20} color={c.ink} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontFamily: "Inter_600SemiBold",
                      fontSize: 16,
                      color: c.ink,
                    }}
                  >
                    Wie wirkt {reminderProduct.name}?
                  </Text>
                  <Text
                    style={{
                      fontFamily: "Inter_400Regular",
                      fontSize: 13,
                      color: c.secondary,
                      marginTop: 2,
                      lineHeight: 18,
                    }}
                  >
                    Seit {feedbackReminder.daysSince} Tagen in deiner Routine —
                    dein Feedback schließt den Loop und zählt in den Score.
                  </Text>
                </View>
                <Feather name="chevron-right" size={20} color={c.tertiary} />
              </Card>
            </Animated.View>
          </>
        ) : null}

        {/* AI Coach */}
        <View style={{ height: 24 }} />
        <Animated.View entering={FadeInDown.delay(210).duration(520)}>
          <Card style={{ backgroundColor: c.surface, borderColor: c.borderStrong }}>
            <View style={styles.coachRow}>
              <View style={[styles.coachIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
                <Feather name="message-circle" size={20} color={c.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>
                  AI Coach
                </Text>
                <Text
                  style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 4, lineHeight: 19 }}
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
                  { backgroundColor: c.ink },
                  pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
                ]}
              >
                <Feather name="zap" size={16} color="#fff" />
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>
                  Heutigen Plan starten
                </Text>
              </Pressable>
              <Pressable
                onPress={() => router.push("/(tabs)/coach?intent=ask")}
                onPressIn={tapFeedback}
                style={({ pressed }) => [
                  styles.coachSecondary,
                  { borderColor: c.borderStrong },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
                  Coach fragen
                </Text>
              </Pressable>
            </View>
          </Card>
        </Animated.View>

        {/* Pillars — editorial readout list */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(260).duration(520)}>
          <SectionHeader title="Deine Pillars" action="Alle" onAction={() => router.push("/(tabs)/pillars")} />
          <Card style={{ padding: 0, overflow: "hidden" }}>
            {pillarKeys.map((k, i) => {
              const s = Math.round(score.pillars[k].score);
              return (
                <Pressable
                  key={k}
                  onPress={() => router.push(`/pillar/${k}` as never)}
                  onPressIn={tapFeedback}
                  style={({ pressed }) => [
                    styles.pillarRow,
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
                    pressed && { backgroundColor: c.backgroundAlt },
                  ]}
                >
                  <View style={[styles.pillarDot, { backgroundColor: pillarColor[k] }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                      {PILLAR_META[k].label}
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 1 }}>
                      {pillarStatus(k, s)}
                    </Text>
                  </View>
                  <View style={styles.pillarBar}>
                    <ProgressBar value={s} color={pillarColor[k]} />
                  </View>
                  <Text style={styles.pillarValue}>{s}</Text>
                  <Feather name="chevron-right" size={18} color={c.tertiary} />
                </Pressable>
              );
            })}
          </Card>
        </Animated.View>

        {/* Score trend */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(310).duration(520)}>
          <SectionHeader title="Score-Verlauf" action="Details" onAction={() => router.push("/score-detail")} />
          <Card>
            <ScoreTrend life={lifeScoreSeries} bio={series} />
          </Card>
        </Animated.View>

        {/* Recommended actions — driven by the live recommendation engine */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(360).duration(520)}>
          <SectionHeader title="Empfohlene Aktionen" />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 12, paddingRight: 4, paddingVertical: 2 }}
          >
            {recommendations.length ? (
              recommendations.map((r) => (
                <ActionCard
                  key={r.id}
                  icon={RECO_ICON[r.type]}
                  title={r.title}
                  subtitle={r.reason}
                  cta={r.action}
                  onPress={() => router.push(recoRoute(r.type, r.pillar) as never)}
                />
              ))
            ) : (
              <>
                <ActionCard
                  icon="calendar"
                  title="Mobility-Kurs buchen"
                  subtitle="Beste Recovery-Aktion heute"
                  cta="Verbinden"
                  onPress={() => router.push("/(tabs)/discover")}
                />
                <ActionCard
                  icon="edit-3"
                  title="Check-in machen"
                  subtitle="Sag FoodLoop, wie du dich fühlst"
                  cta="Check-in"
                  onPress={() => router.push("/checkin")}
                />
              </>
            )}
          </ScrollView>
        </Animated.View>

        {/* Top drivers */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(410).duration(520)}>
          <SectionHeader title="Wichtigste Treiber" />
          <View style={{ gap: 12 }}>
            {topDrivers.map((d) => (
              <DriverCard key={d.metricKey} driver={d} />
            ))}
          </View>
        </Animated.View>

        {/* Plan */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(460).duration(520)}>
          <SectionHeader title="Heutiger Plan" />
          <PlanTimeline plan={plan} onToggle={togglePlanAction} />
        </Animated.View>

        {/* Feedback loop — cinematic health-graph constellation */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(510).duration(520)}>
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
            <View style={{ marginTop: 6 }}>
              <HealthGraphConstellation scoreText={String(Math.round(score.total))} />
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
    marginBottom: 22,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.1,
    color: "#A1A1A6",
  },
  greeting: {
    fontFamily: "Inter_700Bold",
    fontSize: 32,
    color: "#1D1D1F",
    letterSpacing: -0.8,
    lineHeight: 37,
    marginTop: 10,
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
    paddingTop: 8,
  },
  heroEyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.6,
    color: "#A1A1A6",
  },
  verdict: {
    marginTop: 18,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  verdictTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 21,
    color: "#1D1D1F",
    textAlign: "center",
    letterSpacing: -0.4,
  },
  verdictBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: "#6E6E73",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 20,
  },
  lifeBreakdown: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "#A1A1A6",
    textAlign: "center",
    marginTop: 10,
    letterSpacing: 0.2,
  },
  deltaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 12,
  },
  deltaText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "#6E6E73",
    letterSpacing: 0.2,
  },
  readout: {
    flexDirection: "row",
    gap: 10,
    marginTop: 24,
    width: "100%",
  },
  readoutCol: {
    flex: 1,
    alignItems: "center",
    gap: 6,
  },
  readoutLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 9.5,
    letterSpacing: 0.8,
    color: "#A1A1A6",
  },
  readoutValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 19,
    color: "#1D1D1F",
    letterSpacing: -0.3,
  },
  readoutBarWrap: {
    width: "100%",
    marginTop: 2,
  },
  heroFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    marginTop: 22,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  confidence: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaCaption: { fontFamily: "Inter_500Medium", fontSize: 12, color: "#A1A1A6" },
  detailLink: { flexDirection: "row", alignItems: "center", gap: 4 },
  focusCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  focusIcon: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  focusTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    color: "#1D1D1F",
    letterSpacing: -0.2,
  },
  focusReason: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "#6E6E73",
    marginTop: 3,
    lineHeight: 18,
  },
  focusCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginTop: 8,
  },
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
  pillarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 18,
  },
  pillarDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  pillarBar: {
    width: 78,
  },
  pillarValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    color: "#1D1D1F",
    width: 28,
    textAlign: "right",
    letterSpacing: -0.3,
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
});
