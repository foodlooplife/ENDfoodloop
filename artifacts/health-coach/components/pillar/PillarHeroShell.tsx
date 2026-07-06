import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";

// ============================================================
// Shared premium detail-screen shell (hero card + underline tab bar).
// Introduced for Fuel; extracted so Recover/Move/Mind can render the
// exact same look — strictly monochrome, useReducedMotion respected.
// ============================================================

export const PILLAR_EASE = Easing.bezier(0.25, 0.1, 0.25, 1);

/** Staggered card entrance (40 ms per index). Static when reduced motion is on. */
export function StaggerIn({ index, children }: { index: number; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const v = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) {
      v.value = 1;
      return;
    }
    v.value = 0;
    v.value = withDelay(index * 40, withTiming(1, { duration: 300, easing: PILLAR_EASE }));
  }, [reduce, index, v]);
  const st = useAnimatedStyle(() => ({
    opacity: v.value,
    transform: [{ translateY: (1 - v.value) * 8 }],
  }));
  return <Animated.View style={st}>{children}</Animated.View>;
}

type InsightCard = {
  kicker: string;
  title: string;
  sub: string;
  /** 0-100 mini progress bar under the title; omitted for CTA-style cards. */
  meter?: number;
  onPress: () => void;
  accessibilityLabel: string;
};

export function PillarHeroCard({
  icon,
  title,
  tagline,
  score,
  statusTitle,
  statusBody,
  insights,
  children,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
  tagline: string;
  score: number;
  statusTitle: string;
  statusBody: string;
  insights: InsightCard[];
  /** Optional extra content rendered below the insight cards (e.g. a suggestion card). */
  children?: React.ReactNode;
}) {
  const c = useColors();
  const reduce = useReducedMotion();

  const progress = useSharedValue(reduce ? score : 0);
  const [displayScore, setDisplayScore] = useState(reduce ? score : 0);
  useEffect(() => {
    if (reduce) {
      progress.value = score;
      setDisplayScore(score);
      return;
    }
    progress.value = withTiming(score, { duration: 900, easing: PILLAR_EASE });
  }, [score, reduce, progress]);
  useAnimatedReaction(
    () => Math.round(progress.value),
    (v, prev) => {
      if (v !== prev) runOnJS(setDisplayScore)(v);
    },
  );
  const barStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, progress.value))}%` as `${number}%`,
  }));

  return (
    <View style={[heroStyles.hero, { backgroundColor: c.ink, borderRadius: c.radiusLg }]}>
      <View style={heroStyles.heroTopRow}>
        <View style={heroStyles.heroIconBox}>
          <Feather name={icon} size={18} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={heroStyles.heroTitle}>{title}</Text>
          <Text style={heroStyles.heroTagline}>{tagline}</Text>
        </View>
        <Text style={heroStyles.heroScore}>{displayScore}</Text>
      </View>

      <View style={heroStyles.heroBarTrack}>
        <Animated.View style={[heroStyles.heroBarFill, barStyle]} />
      </View>

      <Text style={heroStyles.heroStatusLabel}>STATUS HEUTE</Text>
      <Text style={heroStyles.heroStatusTitle}>{statusTitle}</Text>
      <Text style={heroStyles.heroStatusBody}>{statusBody}</Text>

      {insights.map((ins, i) => (
        <Pressable
          key={i}
          onPress={() => {
            tapFeedback();
            ins.onPress();
          }}
          accessibilityRole="button"
          accessibilityLabel={ins.accessibilityLabel}
          style={({ pressed }) => [heroStyles.heroInsightCard, { opacity: pressed ? 0.8 : 1 }]}
        >
          <Text style={heroStyles.heroInsightLabel}>{ins.kicker}</Text>
          <View style={heroStyles.heroInsightTitleRow}>
            <Text style={heroStyles.heroInsightTitle}>{ins.title}</Text>
            {ins.meter !== undefined ? (
              <Text style={heroStyles.heroInsightScore}>{Math.round(ins.meter)}</Text>
            ) : (
              <Feather name="arrow-right" size={16} color="rgba(255,255,255,0.7)" />
            )}
          </View>
          {ins.meter !== undefined ? (
            <View style={heroStyles.heroMiniTrack}>
              <View style={[heroStyles.heroMiniFill, { width: `${Math.max(0, Math.min(100, ins.meter))}%` }]} />
            </View>
          ) : null}
          <Text style={heroStyles.heroInsightSub}>{ins.sub}</Text>
        </Pressable>
      ))}

      {children}
    </View>
  );
}

/** One weighted score-driver card (label, explanation, +/- point badge). */
export function PillarDriverCard({
  label,
  explanation,
  delta,
  index,
}: {
  label: string;
  explanation: string;
  delta: number;
  index: number;
}) {
  const c = useColors();
  const positive = delta >= 0;
  const badgeText = `${positive ? "+" : "−"}${Math.abs(delta)}`;
  return (
    <StaggerIn index={index}>
      <View style={[heroStyles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
        <View style={heroStyles.driverRow}>
          <View style={{ flex: 1 }}>
            <Text style={[heroStyles.driverTitle, { color: c.ink }]}>{label}</Text>
            <Text style={[heroStyles.driverSub, { color: c.secondary }]}>{explanation}</Text>
          </View>
          <View
            style={[
              heroStyles.driverBadge,
              positive
                ? { backgroundColor: c.ink }
                : { borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.surface },
            ]}
          >
            <Text style={[heroStyles.driverBadgeText, { color: positive ? "#fff" : c.ink }]}>{badgeText}</Text>
          </View>
        </View>
      </View>
    </StaggerIn>
  );
}

/** Small sparkline chart used for the N-day score trend card in the Insights tab. */
export function PillarTrendChart({ series }: { series: { date: string; score: number }[] }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const h = 120;
  const pad = 12;
  if (series.length === 0) return null;
  const scores = series.map((s) => s.score);
  const lo = Math.max(0, Math.min(...scores) - 6);
  const hi = Math.min(100, Math.max(...scores) + 6);
  const x = (i: number) => pad + (i / Math.max(1, series.length - 1)) * (w - pad * 2);
  const y = (v: number) => pad + (1 - (v - lo) / Math.max(1, hi - lo)) * (h - pad * 2);
  const points = series.map((s, i) => `${x(i)},${y(s.score)}`).join(" ");
  const last = series[series.length - 1];
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: h }}>
      {w > 0 ? (
        <Svg width={w} height={h}>
          {[0.25, 0.5, 0.75].map((f) => (
            <Line
              key={f}
              x1={pad}
              x2={w - pad}
              y1={pad + f * (h - pad * 2)}
              y2={pad + f * (h - pad * 2)}
              stroke={c.g7}
              strokeWidth={1}
            />
          ))}
          <Polyline points={points} fill="none" stroke={c.ink} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <Circle cx={x(series.length - 1)} cy={y(last.score)} r={4} fill={c.ink} />
        </Svg>
      ) : null}
    </View>
  );
}

export type PillarTab<K extends string> = { key: K; label: string };

/** Underline tab bar with a sliding indicator. Generic over the tab key union. */
export function PillarUnderlineTabBar<K extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: readonly PillarTab<K>[];
  active: K;
  onChange: (k: K) => void;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const ux = useSharedValue(0);
  const uw = useSharedValue(0);
  useEffect(() => {
    const l = layouts[active];
    if (!l) return;
    if (reduce || uw.value === 0) {
      ux.value = l.x;
      uw.value = l.width;
    } else {
      ux.value = withTiming(l.x, { duration: 260, easing: PILLAR_EASE });
      uw.value = withTiming(l.width, { duration: 260, easing: PILLAR_EASE });
    }
  }, [active, layouts, reduce, ux, uw]);
  const underline = useAnimatedStyle(() => ({
    transform: [{ translateX: ux.value }],
    width: uw.value,
  }));

  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: c.border }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {tabs.map((t) => {
          const activeTab = active === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => {
                tapFeedback();
                onChange(t.key);
              }}
              onLayout={(e) => {
                const { x, width } = e.nativeEvent.layout;
                setLayouts((p) => ({ ...p, [t.key]: { x, width } }));
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab }}
              style={heroStyles.tabItem}
            >
              <Text
                style={{
                  fontFamily: activeTab ? "Inter_700Bold" : "Inter_500Medium",
                  fontSize: 15,
                  color: activeTab ? c.ink : c.g4,
                }}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Animated.View
        style={[
          { position: "absolute", bottom: -1, left: 0, height: 2.5, borderRadius: 2, backgroundColor: c.ink },
          underline,
        ]}
      />
    </View>
  );
}

/** Custom screen header: centered title, back pill, share button. Same layout as Fuel. */
export function PillarScreenHeader({
  title,
  topInset,
  onShare,
}: {
  title: string;
  topInset: number;
  onShare: () => void;
}) {
  const c = useColors();
  return (
    <View style={[heroStyles.headerRow, { paddingTop: topInset + 8 }]}>
      <Text style={[heroStyles.headerTitle, { color: c.ink }]} pointerEvents="none">
        {title}
      </Text>
      <Pressable
        onPress={() => {
          tapFeedback();
          router.back();
        }}
        accessibilityRole="button"
        accessibilityLabel="Zurück"
        style={({ pressed }) => [
          heroStyles.backPill,
          { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Feather name="chevron-left" size={16} color={c.ink} />
        <Text style={[heroStyles.backText, { color: c.ink }]}>Zurück</Text>
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable
          onPress={() => {
            tapFeedback();
            router.push("/discover?sub=friends" as never);
          }}
          accessibilityRole="button"
          accessibilityLabel="Connect öffnen"
          style={({ pressed }) => [
            heroStyles.shareBtn,
            { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Feather name="users" size={15} color={c.ink} />
        </Pressable>
        <Pressable
          onPress={() => {
            tapFeedback();
            onShare();
          }}
          accessibilityRole="button"
          accessibilityLabel={`${title}-Score teilen`}
          style={({ pressed }) => [
            heroStyles.shareBtn,
            { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Feather name="share-2" size={15} color={c.ink} />
        </Pressable>
      </View>
    </View>
  );
}

export const heroStyles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  headerTitle: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 12,
    textAlign: "center",
    fontFamily: "Inter_700Bold",
    fontSize: 17,
  },
  backPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingLeft: 8,
    paddingRight: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  backText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
  },
  shareBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  hero: {
    padding: 22,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  heroIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 17,
    color: "#fff",
  },
  heroTagline: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "rgba(255,255,255,0.55)",
    marginTop: 1,
  },
  heroScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 44,
    color: "#fff",
    fontVariant: ["tabular-nums"],
  },
  heroBarTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.22)",
    overflow: "hidden",
    marginTop: 16,
  },
  heroBarFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "#fff",
  },
  heroStatusLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 10,
    letterSpacing: 1.4,
    color: "rgba(255,255,255,0.5)",
    marginTop: 20,
  },
  heroStatusTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    color: "#fff",
    marginTop: 6,
  },
  heroStatusBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
    color: "rgba(255,255,255,0.65)",
    marginTop: 4,
  },
  heroInsightCard: {
    marginTop: 12,
    borderRadius: 16,
    padding: 14,
    backgroundColor: "rgba(255,255,255,0.09)",
  },
  heroInsightLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 10,
    letterSpacing: 1.4,
    color: "rgba(255,255,255,0.5)",
  },
  heroInsightTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
  },
  heroInsightTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: "#fff",
  },
  heroInsightScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: "#fff",
    fontVariant: ["tabular-nums"],
  },
  heroInsightSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 18,
    color: "rgba(255,255,255,0.65)",
    marginTop: 4,
  },
  heroMiniTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.18)",
    overflow: "hidden",
    marginTop: 8,
    marginBottom: 2,
  },
  heroMiniFill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.9)",
  },
  tabItem: {
    paddingVertical: 12,
    marginRight: 22,
  },
  card: {
    borderWidth: 1,
    padding: 16,
  },
  cardHeadRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
  },
  cardHeadMeta: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
  paneTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
  },
  paneSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  driverRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  driverTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
  },
  driverSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  driverBadge: {
    minWidth: 44,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  driverBadgeText: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  historyDay: {
    width: 86,
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
  },
  historyTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
  },
  historyFill: {
    height: 6,
    borderRadius: 3,
  },
  historyScore: {
    width: 30,
    textAlign: "right",
    fontFamily: "Inter_700Bold",
    fontSize: 14,
    fontVariant: ["tabular-nums"],
  },
});
