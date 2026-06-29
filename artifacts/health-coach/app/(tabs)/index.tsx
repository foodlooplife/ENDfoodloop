import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LogoMark } from "@/components/Logo";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { DigitalTwinFigure } from "@/components/DigitalTwinFigure";
import { ScoreHeroCard } from "@/components/ScoreHeroCard";
import { ProductDetailSheet } from "@/components/shop/ProductDetailSheet";
import { tapFeedback, withAlpha } from "@/components/ui";
import { demoProducts, useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { useServerScore } from "@/hooks/useServerScore";
import { serverScoreToScoreResult } from "@/lib/serverScoreAdapter";
import { buildDailyOperatingPlan, PurchasedScheduleItem } from "@/lib/dailyPlan";
import { PILLAR_META } from "@/lib/scoreEngine";
import { buildGreetingSubline } from "@/lib/todayCenter";
import { PillarKey, Product, ScoreResult } from "@/lib/types";
import { toWeatherContext } from "@/lib/weatherUtils";

// ─────────────────────────────────────────────────────────────────────────────
// Digital Twin card (compact inline component, Today-screen only)
// ─────────────────────────────────────────────────────────────────────────────
function DigitalTwinCard({ score, onPress }: { score: ScoreResult; onPress: () => void }) {
  const c = useColors();
  const pillarScores = {
    recover: score.pillars.recover.score,
    move: score.pillars.move.score,
    fuel: score.pillars.fuel.score,
    mind: score.pillars.mind.score,
  };
  const limiting = score.drivers.find((d) => d.direction === "negative");
  const limitingLabel = limiting ? PILLAR_META[limiting.pillar].label : null;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={tapFeedback}
      style={({ pressed }) => ({
        backgroundColor: c.surface,
        borderRadius: 20,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: c.border,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        paddingHorizontal: 16,
        paddingVertical: 14,
        marginBottom: 14,
        opacity: pressed ? 0.85 : 1,
        shadowColor: "#000",
        shadowOpacity: 0.05,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 3 },
        elevation: 2,
      })}
    >
      {/* Compact figure */}
      <DigitalTwinFigure score={score.total} pillarScores={pillarScores} compact />
      {/* Text */}
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.1, color: c.tertiary, marginBottom: 4 }}>
          DIGITALER ZWILLING
        </Text>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink, letterSpacing: -0.2 }}>
          {limitingLabel ? `${limitingLabel} limitiert dich` : "Alles in Balance"}
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12.5, color: c.secondary, marginTop: 3 }}>
          Muster & Szenarien →
        </Text>
      </View>
    </Pressable>
  );
}

function greetingLabel(name: string): string {
  const h = new Date().getHours();
  const first = name.split(" ")[0];
  if (h < 11) return `Guten Morgen, ${first}`;
  if (h < 17) return `Guten Tag, ${first}`;
  return `Guten Abend, ${first}`;
}

function initialsFrom(displayName: string) {
  return displayName.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

function eyebrowLabel() {
  return new Date()
    .toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })
    .toUpperCase();
}

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useColors();
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);

  const {
    today,
    history,
    score: localScore,
    profile,
    healthProfile,
    checkin,
    weather: weatherState,
    userLocation,
    requestWeatherLocation,
    purchases,
    shopRecommendations,
  } = useFoodLoop();

  const serverScoreRaw = useServerScore();
  const score = useMemo(
    () =>
      serverScoreRaw &&
      typeof serverScoreRaw === "object" &&
      "total" in serverScoreRaw &&
      (serverScoreRaw as any).total > 0
        ? serverScoreToScoreResult(serverScoreRaw as Parameters<typeof serverScoreToScoreResult>[0])
        : localScore,
    [serverScoreRaw, localScore],
  );

  // Weather is fetched once in FoodLoopContext and passed through here.
  // Only propagate a WeatherContext when data is confirmed ready — any other
  // status (idle / loading / unavailable) must leave the plan unchanged.
  const weatherCtx = useMemo(
    () => (weatherState.status === "ready" ? toWeatherContext(weatherState.data) : undefined),
    [weatherState.status, weatherState.data],
  );

  const purchasedSupplements = useMemo<PurchasedScheduleItem[]>(() => {
    const purchasedIds = new Set(purchases.map((p) => p.productId));
    return demoProducts
      .filter(
        (p) =>
          purchasedIds.has(p.id) &&
          p.active &&
          !p.placeholder &&
          p.category !== "hardware" &&
          p.takingTime,
      )
      .map((p) => ({
        id: p.id,
        name: p.name,
        dosageLabel: p.dosageLabel,
        takingTime: p.takingTime,
        usageInstructions: p.usageInstructions,
        pillar: p.pillar,
      }));
  }, [purchases]);

  const plan = useMemo(
    () =>
      buildDailyOperatingPlan(
        today,
        history,
        score,
        profile.primaryGoal ?? "balanced",
        weatherCtx,
        purchasedSupplements,
      ),
    [today, history, score, profile.primaryGoal, weatherCtx, purchasedSupplements],
  );

  const topShopRec = useMemo(() => shopRecommendations[0] ?? null, [shopRecommendations]);

  const now = useMemo(() => new Date(), []);

  const greetingSubLine = useMemo(
    () =>
      buildGreetingSubline({
        now,
        day: today,
        hist: history,
        score,
        hp: healthProfile,
        weather: weatherState.data,
      }),
    [now, today, history, score, healthProfile, weatherState.data],
  );

  const limitingPillar = plan.limitingPillar;

  const topThreeActions = useMemo(() => {
    const pillarOrder: PillarKey[] = ["recover", "move", "fuel"];
    return pillarOrder
      .map((pk) => plan.pillarRows.find((r) => r.pillar === pk))
      .filter((r): r is NonNullable<typeof r> => r != null);
  }, [plan.pillarRows]);

  const displayName = profile.displayName ?? "Anna";

  const purchasedScheduleRows = useMemo(
    () => plan.scheduleRows.filter((r) => r.id.startsWith("sch-purchased-")),
    [plan.scheduleRows],
  );

  const selectedProduct = useMemo<Product | null>(() => {
    if (!selectedProductId) return null;
    return demoProducts.find((p) => p.id === selectedProductId) ?? null;
  }, [selectedProductId]);

  const navigate = useCallback(
    (route: string) => {
      router.push(route as any);
    },
    [router],
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 100,
          paddingHorizontal: 20,
        }}
      >
        {/* ── Header ── */}
        <View style={s.header}>
          <View style={s.headerLeft}>
            <LogoMark size={26} color={c.ink} />
            <Text style={[s.eyebrow, { color: c.tertiary }]}>{eyebrowLabel()}</Text>
          </View>
          <Pressable
            onPress={() => navigate("/profile")}
            onPressIn={tapFeedback}
            accessibilityRole="button"
            accessibilityLabel="Profil öffnen"
          >
            <ProfileAvatar
              imageUri={healthProfile?.imageUri}
              initials={initialsFrom(displayName)}
              size={36}
            />
          </Pressable>
        </View>

        {/* ── Greeting ── */}
        <View style={{ marginTop: 22, marginBottom: 20 }}>
          <Text style={[s.greeting, { color: c.ink }]}>{greetingLabel(displayName)}</Text>
          <Text style={[s.greetingSub, { color: c.secondary }]}>{greetingSubLine}</Text>
          {/* Show a subtle chip to let the user personalise weather to their real location.
              Hidden once granted (the weather already uses real coords then). */}
          {userLocation.status !== "granted" && userLocation.status !== "loading" && (
            <Pressable
              onPress={requestWeatherLocation}
              onPressIn={tapFeedback}
              accessibilityRole="button"
              accessibilityLabel="Standort für Wetter verwenden"
              style={({ pressed }) => [
                s.locationChip,
                { borderColor: c.border },
                pressed && { opacity: 0.65 },
              ]}
            >
              <Feather name="map-pin" size={11} color={c.tertiary} />
              <Text style={[s.locationChipLabel, { color: c.tertiary }]}>
                Standort für Wetter verwenden
              </Text>
            </Pressable>
          )}
        </View>

        {/* ── Score Hero Card ── */}
        <ScoreHeroCard
          score={score}
          limitingPillar={limitingPillar}
          ctaLabel="Tagesplan starten"
          onScoreTap={() => navigate("/score-detail")}
          onCtaTap={() => navigate("/(tabs)/coach")}
        />

        {/* ── Fokus heute ── */}
        <View style={[s.focusCard, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={[s.focusLabel, { color: c.tertiary }]}>FOKUS HEUTE</Text>
          <Text style={[s.focusGoal, { color: c.ink }]}>{plan.goal}</Text>
          <Text style={[s.focusDetail, { color: c.secondary }]}>{plan.goalDetail}</Text>
        </View>

        {/* ── Nächste Schritte ── */}
        <Text style={[s.sectionTitle, { color: c.tertiary }]}>NÄCHSTE SCHRITTE</Text>
        <View style={[s.nextStepsCard, { backgroundColor: c.surface, borderColor: c.border }]}>
          {topThreeActions.map((row, idx) => {
            const pk = (row.pillar ?? "recover") as PillarKey;
            return (
              <Pressable
                key={row.id}
                onPress={() => navigate(row.route)}
                onPressIn={tapFeedback}
                style={({ pressed }) => [
                  s.actionRow,
                  idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <View style={[s.actionIconWrap, { backgroundColor: c.surfaceSunken }]}>
                  <Feather name={PILLAR_META[pk].icon as any} size={16} color={c.ink} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.actionLabel, { color: c.ink }]} numberOfLines={1}>
                    {row.label}
                  </Text>
                  <Text style={[s.actionReason, { color: c.tertiary }]} numberOfLines={1}>
                    {PILLAR_META[pk].label} · {row.reason}
                  </Text>
                </View>
                <Feather name="chevron-right" size={16} color={c.tertiary} />
              </Pressable>
            );
          })}
        </View>

        {/* ── Aktive Supplemente heute ── */}
        {purchasedScheduleRows.length > 0 ? (
          <>
            <Text style={[s.sectionTitle, { color: c.tertiary }]}>DEINE SUPPLEMENTE HEUTE</Text>
            <View style={[s.nextStepsCard, { backgroundColor: c.surface, borderColor: c.border }]}>
              {purchasedScheduleRows.map((row, idx) => {
                const productId = row.id.replace("sch-purchased-", "");
                return (
                  <Pressable
                    key={row.id}
                    onPress={() => { tapFeedback(); setSelectedProductId(productId); }}
                    onPressIn={tapFeedback}
                    style={({ pressed }) => [
                      s.actionRow,
                      idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <View style={[s.actionIconWrap, { backgroundColor: c.surfaceSunken }]}>
                      <Feather name="package" size={16} color={c.ink} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Text style={[s.actionLabel, { color: c.ink, flex: 1 }]} numberOfLines={1}>
                          {row.label}
                        </Text>
                        <View style={[s.purchasedBadge, { backgroundColor: withAlpha(c.ink, 0.06), borderColor: withAlpha(c.ink, 0.12) }]}>
                          <Feather name="check-circle" size={10} color={c.secondary} />
                          <Text style={[s.purchasedBadgeText, { color: c.secondary }]}>Gekauft</Text>
                        </View>
                      </View>
                      <Text style={[s.actionReason, { color: c.tertiary }]} numberOfLines={1}>
                        {row.reason}
                      </Text>
                    </View>
                    {row.time ? (
                      <Text style={[s.supplementTime, { color: c.ink }]}>{row.time}</Text>
                    ) : null}
                    <Feather name="chevron-right" size={16} color={c.tertiary} />
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        {/* ── Check-in CTA (wenn noch nicht erledigt) ── */}
        {!checkin ? (
          <Pressable
            onPress={() => navigate("/checkin")}
            onPressIn={tapFeedback}
            style={({ pressed }) => [
              s.checkinCta,
              { borderColor: c.border },
              pressed && { opacity: 0.85 },
            ]}
          >
            <View style={[s.checkinIcon, { backgroundColor: c.surfaceSunken }]}>
              <Feather name="sun" size={18} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.checkinTitle, { color: c.ink }]}>Täglicher Check-in</Text>
              <Text style={[s.checkinSub, { color: c.tertiary }]}>
                15 Sek. · bewegt deinen Score live
              </Text>
            </View>
            <Feather name="chevron-right" size={16} color={c.tertiary} />
          </Pressable>
        ) : null}

        {/* ── Digital Twin Card ── */}
        <DigitalTwinCard score={score} onPress={() => navigate("/digital-twin")} />

        {/* ── Shop Spotlight Banner ── */}
        {topShopRec ? (
          <Pressable
            onPress={() => navigate("/(tabs)/shop")}
            onPressIn={tapFeedback}
            style={({ pressed }) => [
              s.spotlightCard,
              { backgroundColor: c.ink },
              pressed && { opacity: 0.88 },
            ]}
          >
            <View style={s.spotlightLeft}>
              <Text style={s.spotlightEyebrow}>EMPFEHLUNG</Text>
              <Text style={s.spotlightName} numberOfLines={1}>
                {topShopRec.product.name}
              </Text>
              <Text style={s.spotlightReason} numberOfLines={2}>
                {topShopRec.reason}
              </Text>
            </View>
            <View style={[s.spotlightBtn, { borderColor: "rgba(255,255,255,0.25)" }]}>
              <Text style={s.spotlightBtnTxt}>Shop</Text>
              <Feather name="arrow-right" size={13} color="#fff" />
            </View>
          </Pressable>
        ) : null}

        {/* ── Coach Card ── */}
        <Pressable
          onPress={() => navigate("/(tabs)/coach")}
          onPressIn={tapFeedback}
          style={({ pressed }) => [
            s.coachCard,
            { backgroundColor: c.surface, borderColor: c.border },
            pressed && { opacity: 0.85 },
          ]}
        >
          <View style={[s.coachAvatar, { backgroundColor: c.ink }]}>
            <Feather name="message-circle" size={18} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[s.coachTitle, { color: c.ink }]}>AI Coach</Text>
            <Text style={[s.coachSub, { color: c.secondary }]} numberOfLines={2}>
              {limitingPillar
                ? `Warum limitiert ${PILLAR_META[limitingPillar].label} meinen Score heute?`
                : "Was soll ich heute als Erstes tun?"}
            </Text>
          </View>
          <Feather name="arrow-right" size={16} color={c.tertiary} />
        </Pressable>
      </ScrollView>

      {/* ── Produkt-Detail-Sheet für gekaufte Supplemente ── */}
      <ProductDetailSheet
        product={selectedProduct}
        visible={selectedProduct !== null}
        inCart={false}
        isPurchased
        onClose={() => setSelectedProductId(null)}
        onAddToCart={() => {}}
        onActivate={() => {}}
        pillarScoreBefore={
          selectedProduct ? Math.round(score.pillars[selectedProduct.pillar]?.score ?? 60) : 60
        }
      />
    </View>
  );
}

const s = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  avatarText: { fontFamily: "Inter_700Bold", fontSize: 13 },

  greeting: {
    fontFamily: "Inter_700Bold",
    fontSize: 26,
    letterSpacing: -0.5,
  },
  greetingSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    lineHeight: 22,
    marginTop: 6,
  },
  locationChip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  locationChipLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
  },

  heroCard: {
    borderRadius: 26,
    padding: 22,
    alignItems: "flex-start",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
    marginBottom: 14,
  },
  heroBadge: {
    backgroundColor: "rgba(255,255,255,0.18)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 16,
  },
  heroBadgeText: {
    fontFamily: "Inter_700Bold",
    fontSize: 11,
    color: "rgba(255,255,255,0.85)",
    letterSpacing: 1,
  },
  heroScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 72,
    color: "#fff",
    letterSpacing: -2,
    lineHeight: 72,
  },
  heroScoreLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: "rgba(255,255,255,0.55)",
    marginTop: 4,
    marginBottom: 14,
  },
  heroHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 20,
  },
  heroHintText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "rgba(255,255,255,0.65)",
  },
  heroCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fff",
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
    alignSelf: "stretch",
    justifyContent: "center",
  },
  heroCtaText: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: "#1D1D1F",
    letterSpacing: -0.2,
  },

  focusCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    marginBottom: 20,
  },
  focusLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  focusGoal: {
    fontFamily: "Inter_700Bold",
    fontSize: 17,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  focusDetail: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
  },

  sectionTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
    marginBottom: 10,
  },
  nextStepsCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    marginBottom: 14,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  actionIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  actionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    letterSpacing: -0.1,
  },
  actionReason: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    marginTop: 2,
  },
  purchasedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    flexShrink: 0,
  },
  purchasedBadgeText: {
    fontFamily: "Inter_500Medium",
    fontSize: 10.5,
    letterSpacing: 0.1,
  },
  supplementTime: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    letterSpacing: -0.2,
  },

  checkinCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
  },
  checkinIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  checkinTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    letterSpacing: -0.2,
  },
  checkinSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    marginTop: 2,
  },

  spotlightCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 18,
    gap: 12,
    marginTop: 14,
    marginBottom: 4,
  },
  spotlightLeft: { flex: 1, gap: 3 },
  spotlightEyebrow: {
    fontFamily: "Inter_700Bold",
    fontSize: 10,
    letterSpacing: 1.0,
    color: "rgba(255,255,255,0.55)",
  },
  spotlightName: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    letterSpacing: -0.2,
    color: "#fff",
  },
  spotlightReason: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 16,
    color: "rgba(255,255,255,0.65)",
  },
  spotlightBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 12,
    borderWidth: 1,
  },
  spotlightBtnTxt: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: "#fff",
  },
  coachCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 16,
    paddingHorizontal: 16,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  coachAvatar: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  coachTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    letterSpacing: -0.2,
  },
  coachSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
});
