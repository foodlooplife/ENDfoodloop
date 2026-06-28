import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useGetBillingSubscription } from "@workspace/api-client-react";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DriverCard } from "@/components/DriverCard";
import { HealthGraphConstellation } from "@/components/HealthGraphConstellation";
import { LogoMark } from "@/components/Logo";
import { OperatingPlan } from "@/components/OperatingPlan";
import { QuickLoopButton, QuickLoopSheet } from "@/components/QuickLoopSheet";
import { ScoreRing } from "@/components/ScoreRing";
import { ScoreTrend } from "@/components/ScoreTrend";
import { Sparkline, StatusPill } from "@/components/pillars/parts";
import { Card, SectionHeader, tapFeedback, withAlpha } from "@/components/ui";
import { BandedBar } from "@/components/viz";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { useServerScore } from "@/hooks/useServerScore";
import { serverScoreToScoreResult } from "@/lib/serverScoreAdapter";
import {
  addEventToCalendar,
  calendarOutcomeMessage,
  isScheduleCalendarable,
  parseScheduleWindow,
} from "@/lib/calendar";
import { buildDailyOperatingPlan } from "@/lib/dailyPlan";
import { demoPartners } from "@/lib/demoData";
import { topLoopMatch } from "@/lib/loopMatch";
import { track } from "@/lib/analytics";
import { buildScoreSeries, PILLAR_META } from "@/lib/scoreEngine";
import { getProduct } from "@/lib/shopServices";
import { currentPhase, latestEntry as rehabLatestEntry, loadClearance } from "@/lib/rehabEngine";
import { useWeather } from "@/hooks/useWeather";
import { cityToCoords } from "@/lib/geo";
import { weatherIcon } from "@/lib/weatherHints";
import {
  buildGreetingSubline,
  buildMainInsight,
  buildOneAction,
  buildProfileTimeline,
  coachQuickQuestions,
  type CoachQuickQuestion,
  type MainInsight,
  type OneAction,
} from "@/lib/todayCenter";
import type { PillarKey, ScoreResult } from "@/lib/types";

// ── helpers ────────────────────────────────────────────────────────────────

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

function pillarStatusTone(s: number): "good" | "neutral" | "warn" {
  if (s >= 70) return "good";
  if (s >= 55) return "neutral";
  return "warn";
}

function pillarStatusLabel(k: PillarKey, s: number): string {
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

// ── sub-components ──────────────────────────────────────────────────────────

const ONE_ACTION_DONE_KEY = "foodloop:today:oneActionDone";

/** The single most important measurable action — checkable with haptics,
 *  persisted per-day so the check survives reloads. Tied to a real score lever. */
function OneActionCard({
  action,
  onNavigate,
}: {
  action: OneAction;
  onNavigate: (r: string) => void;
}) {
  const c = useColors();
  const [checked, setChecked] = useState(false);

  // Restore today's check from storage (keyed by action id = date:pillar).
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(ONE_ACTION_DONE_KEY)
      .then((raw) => {
        if (!alive || !raw) return;
        try {
          const stored = JSON.parse(raw) as { id: string; done: boolean };
          if (stored.id === action.id && stored.done) setChecked(true);
        } catch {
          /* ignore malformed */
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [action.id]);

  const done = checked || action.alreadyDone;

  const toggle = () => {
    tapFeedback();
    const next = !checked;
    setChecked(next);
    AsyncStorage.setItem(
      ONE_ACTION_DONE_KEY,
      JSON.stringify({ id: action.id, done: next }),
    ).catch(() => {});
  };

  return (
    <Card
      style={{
        borderLeftWidth: 3,
        borderLeftColor: c.ink,
        borderRadius: c.radiusLg,
      }}
    >
      <Text style={[sheet.sectionEyebrow, { color: c.tertiary }]}>
        DIE EINE AKTION, DIE ZÄHLT
      </Text>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, marginTop: 8 }}>
        <Pressable
          onPress={toggle}
          hitSlop={10}
          style={[
            sheet.oneActionCheck,
            { borderColor: done ? c.ink : c.borderStrong, backgroundColor: done ? c.ink : "transparent" },
          ]}
        >
          {done ? <Feather name="check" size={15} color={c.primaryForeground} /> : null}
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text
            style={[
              sheet.nbaLabel,
              { color: c.ink, marginTop: 0 },
              done && { textDecorationLine: "line-through", color: c.tertiary },
            ]}
          >
            {action.title}
          </Text>
          <Text style={[sheet.nbaReason, { color: c.secondary }]}>{action.measurable}</Text>
          <View style={[sheet.leverChip, { borderColor: c.border }]}>
            <Feather name="zap" size={11} color={c.tertiary} />
            <Text style={[sheet.leverChipText, { color: c.tertiary }]}>{action.lever}</Text>
          </View>
        </View>
      </View>
      <Pressable
        onPress={() => onNavigate(action.route)}
        onPressIn={tapFeedback}
        style={({ pressed }) => [
          sheet.nbaButton,
          { backgroundColor: done ? c.surface : c.ink, borderWidth: done ? StyleSheet.hairlineWidth : 0, borderColor: c.border },
          pressed && { opacity: 0.88, transform: [{ scale: 0.98 }] },
        ]}
      >
        <Feather
          name={action.icon as React.ComponentProps<typeof Feather>["name"]}
          size={15}
          color={done ? c.ink : c.primaryForeground}
        />
        <Text style={[sheet.nbaButtonText, { color: done ? c.ink : c.primaryForeground }]}>
          {done ? "Erledigt — Details ansehen" : "Jetzt starten"}
        </Text>
      </Pressable>
    </Card>
  );
}

/** Combined cross-pillar insight: which pillar leads today + 2 tappable links. */
function MainInsightCard({
  insight,
  onNavigate,
}: {
  insight: MainInsight;
  onNavigate: (r: string) => void;
}) {
  const c = useColors();
  return (
    <Card style={{ backgroundColor: c.ink, borderColor: c.ink, borderRadius: c.radiusLg }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Feather name="cpu" size={13} color={withAlpha(c.primaryForeground, 0.6)} />
        <Text style={[sheet.sectionEyebrow, { color: withAlpha(c.primaryForeground, 0.6) }]}>
          HEUTIGE KERNERKENNTNIS
        </Text>
      </View>
      <Text style={[sheet.insightHeadline, { color: c.primaryForeground }]}>{insight.headline}</Text>
      <Text style={[sheet.insightBody, { color: withAlpha(c.primaryForeground, 0.8) }]}>
        {insight.body}
      </Text>
      <View style={{ gap: 8, marginTop: 14 }}>
        {insight.connections.map((conn) => (
          <Pressable
            key={conn.to}
            onPress={() => onNavigate(conn.route)}
            onPressIn={tapFeedback}
            style={({ pressed }) => [
              sheet.connRow,
              { borderColor: withAlpha(c.primaryForeground, 0.18) },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Feather
              name={PILLAR_META[conn.to].icon as React.ComponentProps<typeof Feather>["name"]}
              size={14}
              color={c.primaryForeground}
            />
            <Text style={[sheet.connText, { color: withAlpha(c.primaryForeground, 0.92) }]} numberOfLines={2}>
              {conn.text}
            </Text>
            <Feather name="arrow-up-right" size={14} color={withAlpha(c.primaryForeground, 0.6)} />
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

// Per-pillar quick action: label + deep link to the most useful tab.
const PILLAR_ACTION: Record<PillarKey, { label: string; route: string }> = {
  recover: { label: "Schlaf planen", route: "/pillar/recover?tab=plan" },
  move: { label: "Training tracken", route: "/pillar/move?tab=track" },
  fuel: { label: "Mahlzeit loggen", route: "/pillar/fuel?tab=track" },
  mind: { label: "Atemübung", route: "/breathwork" },
};

function PillarGrid({
  pillarKeys,
  scores,
  sparkData,
  onNavigate,
  onAction,
}: {
  pillarKeys: PillarKey[];
  scores: Record<PillarKey, number>;
  sparkData: number[];
  onNavigate: (k: PillarKey) => void;
  onAction: (route: string) => void;
}) {
  const c = useColors();
  return (
    <View style={sheet.pillarGrid}>
      {pillarKeys.map((k, i) => {
        const s = Math.round(scores[k]);
        const tone = pillarStatusTone(s);
        const label = pillarStatusLabel(k, s);
        const action = PILLAR_ACTION[k];
        return (
          <Animated.View
            key={k}
            entering={FadeInDown.delay(60 + i * 50).duration(480)}
            style={{ width: "48.5%" }}
          >
            <Pressable
              onPress={() => onNavigate(k)}
              onPressIn={tapFeedback}
              style={({ pressed }) => [
                sheet.pillarCard,
                {
                  backgroundColor: c.surface,
                  borderColor: c.border,
                },
                pressed && { opacity: 0.88, transform: [{ scale: 0.97 }] },
              ]}
            >
              <View style={sheet.pillarCardHeader}>
                <View style={[sheet.pillarCardIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
                  <Feather
                    name={PILLAR_META[k].icon as React.ComponentProps<typeof Feather>["name"]}
                    size={16}
                    color={c.ink}
                  />
                </View>
                <Text style={[sheet.pillarCardScore, { color: c.ink }]}>{s}</Text>
              </View>
              <Text style={[sheet.pillarCardName, { color: c.ink }]}>
                {PILLAR_META[k].label}
              </Text>
              <View style={{ marginTop: 6 }}>
                <StatusPill label={label} tone={tone} />
              </View>
              <View style={{ marginTop: 10 }}>
                <Sparkline data={sparkData} height={36} showLast />
              </View>
              <Pressable
                onPress={() => onAction(action.route)}
                onPressIn={tapFeedback}
                style={({ pressed }) => [
                  sheet.pillarActionBtn,
                  { borderColor: c.border },
                  pressed && { backgroundColor: c.backgroundAlt },
                ]}
              >
                <Text style={[sheet.pillarActionText, { color: c.ink }]} numberOfLines={1}>
                  {action.label}
                </Text>
                <Feather name="arrow-right" size={13} color={c.ink} />
              </Pressable>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

function AICoachCard({
  limitingPillar,
  quickQuestions,
  onNavigate,
}: {
  limitingPillar: PillarKey | null;
  quickQuestions: CoachQuickQuestion[];
  onNavigate: (r: string) => void;
}) {
  const c = useColors();
  const hour = new Date().getHours();

  let copy: { headline: string; sub: string };
  if (hour >= 20) {
    copy = {
      headline: "Gute Nacht-Routine starten",
      sub: "Es ist Abend — dein Coach hilft dir, heute ruhig abzuschließen und morgen stark zu starten.",
    };
  } else if (limitingPillar === "recover") {
    copy = {
      headline: "Deine Erholung steht im Fokus",
      sub: "Recovery ist heute limitierend. Dein Coach erklärt warum — und was dich morgen in Bestform bringt.",
    };
  } else if (limitingPillar === "fuel") {
    copy = {
      headline: "Ernährung heute optimieren",
      sub: "Fuel zieht deinen Score etwas. Frag deinen Coach, welche Mahlzeit heute den größten Unterschied macht.",
    };
  } else {
    copy = {
      headline: "Dein KI-Coach ist bereit",
      sub: "Frag deinen persönlichen AI Health Coach — er kennt alle deine Daten und erklärt heute jeden Score.",
    };
  }

  const handleSprechen = () => {
    tapFeedback();
    onNavigate("/(tabs)/coach?intent=voice");
  };

  return (
    <Card style={{ borderColor: c.borderStrong }}>
      <View style={sheet.coachTop}>
        <View style={[sheet.coachIconBox, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
          <Feather name="message-circle" size={20} color={c.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[sheet.coachHeadline, { color: c.ink }]}>{copy.headline}</Text>
          <Text style={[sheet.coachSub, { color: c.secondary }]}>{copy.sub}</Text>
        </View>
      </View>
      {quickQuestions.length > 0 ? (
        <View style={sheet.quickQRow}>
          {quickQuestions.map((qq) => (
            <Pressable
              key={qq.question}
              onPress={() => {
                tapFeedback();
                onNavigate(`/(tabs)/coach?intent=ask&q=${encodeURIComponent(qq.question)}`);
              }}
              style={({ pressed }) => [
                sheet.quickQChip,
                { borderColor: c.border, backgroundColor: c.surface },
                pressed && { backgroundColor: c.backgroundAlt },
              ]}
            >
              <Text style={[sheet.quickQText, { color: c.ink }]} numberOfLines={1}>
                {qq.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={sheet.coachButtons}>
        <Pressable
          onPress={handleSprechen}
          onPressIn={tapFeedback}
          style={({ pressed }) => [
            sheet.coachBtnSecondary,
            { borderColor: c.borderStrong },
            pressed && { opacity: 0.7 },
          ]}
        >
          <Feather name="mic" size={15} color={c.ink} />
          <Text style={[sheet.coachBtnSecondaryText, { color: c.ink }]}>Sprechen</Text>
        </Pressable>
        <Pressable
          onPress={() => onNavigate("/(tabs)/coach?intent=ask")}
          onPressIn={tapFeedback}
          style={({ pressed }) => [
            sheet.coachBtnPrimary,
            { backgroundColor: c.ink },
            pressed && { opacity: 0.88, transform: [{ scale: 0.98 }] },
          ]}
        >
          <Feather name="message-square" size={15} color={c.primaryForeground} />
          <Text style={[sheet.coachBtnPrimaryText, { color: c.primaryForeground }]}>Chatten</Text>
        </Pressable>
      </View>
    </Card>
  );
}

function TodayTimeline({
  rows,
  onNavigate,
}: {
  rows: { id: string; time?: string; icon: string; label: string; route: string }[];
  onNavigate: (r: string) => void;
}) {
  const c = useColors();
  const [calStatus, setCalStatus] = useState<Record<string, "working" | "done" | "error">>({});

  const addRowToCalendar = async (row: {
    id: string;
    time?: string;
    label: string;
  }) => {
    if (calStatus[row.id] === "working" || calStatus[row.id] === "done") return;
    const win = parseScheduleWindow(row.time);
    if (!win) return;
    tapFeedback();
    setCalStatus((s) => ({ ...s, [row.id]: "working" }));
    const ev = {
      title: row.label,
      start: win.start,
      durationMin: win.durationMin,
      notes: "FoodLoop Tagesablauf",
    };
    const outcome = await addEventToCalendar(ev);
    setCalStatus((s) => ({ ...s, [row.id]: outcome.ok ? "done" : "error" }));
    const m = calendarOutcomeMessage(outcome, ev.title);
    if (Platform.OS !== "web" || !outcome.ok) {
      Alert.alert(m.title, m.body);
    }
  };

  return (
    <Card style={{ padding: 0, overflow: "hidden" }}>
      <Text style={[sheet.sectionCardTitle, { color: c.ink }]}>Tagesablauf</Text>
      {rows.map((row, i) => {
        const calendarable = isScheduleCalendarable(row.time);
        const done = calStatus[row.id] === "done";
        return (
          <Pressable
            key={row.id}
            onPress={() => onNavigate(row.route)}
            onPressIn={tapFeedback}
            style={({ pressed }) => [
              sheet.timelineRow,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
              pressed && { backgroundColor: c.backgroundAlt },
            ]}
          >
            <Text style={[sheet.timelineTime, { color: c.g5 }]} numberOfLines={1}>
              {row.time ?? "—"}
            </Text>
            <View style={[sheet.timelineIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
              <Feather name={row.icon as React.ComponentProps<typeof Feather>["name"]} size={14} color={c.ink} />
            </View>
            <Text style={[sheet.timelineLabel, { color: c.ink }]} numberOfLines={1}>
              {row.label}
            </Text>
            {calendarable ? (
              <Pressable
                onPress={() => addRowToCalendar(row)}
                hitSlop={10}
                style={[sheet.timelineCalBtn, { borderColor: done ? c.ink : c.border }]}
              >
                <Feather
                  name={done ? "check" : "calendar"}
                  size={13}
                  color={c.ink}
                />
              </Pressable>
            ) : null}
            <Feather name="chevron-right" size={14} color={c.g6} />
          </Pressable>
        );
      })}
    </Card>
  );
}

function ConnectShopRewardsTeaser({
  partnerName,
  partnerId,
  topProductName,
  rewardsPoints,
  onNavigate,
}: {
  partnerName: string | null;
  partnerId: string | null;
  topProductName: string | null;
  rewardsPoints: number;
  onNavigate: (r: string) => void;
}) {
  const c = useColors();
  const chips: {
    label: string;
    sub: string;
    icon: React.ComponentProps<typeof Feather>["name"];
    route: string;
  }[] = [];

  if (partnerName && partnerId) {
    chips.push({ label: partnerName, sub: "Jetzt buchen", icon: "calendar", route: `/partner/${partnerId}` });
  }
  if (topProductName) {
    chips.push({ label: topProductName, sub: "Im Shop", icon: "shopping-bag", route: "/shop" });
  }
  chips.push({
    label: `${rewardsPoints} Punkte`,
    sub: "Einlösen",
    icon: "star",
    route: "/rewards",
  });

  return (
    <View style={sheet.teaserRow}>
      {chips.map((chip) => (
        <Pressable
          key={chip.route}
          onPress={() => onNavigate(chip.route)}
          onPressIn={tapFeedback}
          style={({ pressed }) => [
            sheet.teaserChip,
            { backgroundColor: c.surface, borderColor: c.border },
            pressed && { opacity: 0.75, transform: [{ scale: 0.97 }] },
          ]}
        >
          <Feather name={chip.icon} size={14} color={c.ink} />
          <View style={{ flex: 1 }}>
            <Text style={[sheet.teaserLabel, { color: c.ink }]} numberOfLines={1}>
              {chip.label}
            </Text>
            <Text style={[sheet.teaserSub, { color: c.tertiary }]}>{chip.sub}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

function CollapsiblePlan({
  plan,
  onNavigate,
}: {
  plan: Parameters<typeof OperatingPlan>[0]["plan"];
  onNavigate: (r: string) => void;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const rot = useSharedValue(0);
  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rot.value * 180}deg` }],
  }));

  const toggle = () => {
    tapFeedback();
    const next = !open;
    setOpen(next);
    rot.value = withTiming(next ? 1 : 0, { duration: 220 });
  };

  return (
    <View>
      <Pressable
        onPress={toggle}
        onPressIn={tapFeedback}
        style={({ pressed }) => [
          sheet.planToggle,
          { backgroundColor: c.surface, borderColor: c.border },
          pressed && { opacity: 0.75 },
        ]}
      >
        <Feather name="list" size={16} color={c.secondary} />
        <Text style={[sheet.planToggleText, { color: c.secondary }]}>Vollständiger Plan</Text>
        <Animated.View style={chevronStyle}>
          <Feather name="chevron-down" size={16} color={c.tertiary} />
        </Animated.View>
      </Pressable>
      {open ? (
        <Animated.View entering={FadeInDown.duration(320)} style={{ marginTop: 14 }}>
          <OperatingPlan plan={plan} onNavigate={onNavigate} />
        </Animated.View>
      ) : null}
    </View>
  );
}

// ── payment failure banner ───────────────────────────────────────────────────

const PAYMENT_BANNER_DISMISS_KEY = "foodloop:paymentBannerDismissedKey";

function PaymentFailureBanner({ onNavigate }: { onNavigate: (r: string) => void }) {
  const c = useColors();
  const subQuery = useGetBillingSubscription();
  const subscription = subQuery.data?.subscription ?? null;

  const status = subscription?.status;
  const isPastDue = status === "past_due" || status === "unpaid";

  // Identity of the *current* dunning episode. When the billing cycle rolls
  // over (currentPeriodEnd changes) or the status flips, this key changes and a
  // previous dismissal no longer applies — so the banner resurfaces.
  const dismissKey = isPastDue
    ? `${subscription?.subscriptionId ?? "sub"}:${status}:${subscription?.currentPeriodEnd ?? "na"}`
    : null;

  // null = not yet loaded from storage; string = the key the user dismissed.
  const [dismissedKey, setDismissedKey] = useState<string | null | undefined>(
    undefined,
  );

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(PAYMENT_BANNER_DISMISS_KEY)
      .then((v) => {
        if (active) setDismissedKey(v);
      })
      .catch(() => {
        if (active) setDismissedKey(null);
      });
    return () => {
      active = false;
    };
  }, []);

  // Auto-clear a stale dismissal once the subscription is healthy again, so a
  // future failed cycle always re-surfaces from a clean slate.
  useEffect(() => {
    if (!isPastDue && dismissedKey != null) {
      AsyncStorage.removeItem(PAYMENT_BANNER_DISMISS_KEY).catch(() => {});
      setDismissedKey(null);
    }
  }, [isPastDue, dismissedKey]);

  const dismiss = useCallback(() => {
    if (!dismissKey) return;
    setDismissedKey(dismissKey);
    AsyncStorage.setItem(PAYMENT_BANNER_DISMISS_KEY, dismissKey).catch(() => {});
  }, [dismissKey]);

  // Wait for storage so we never flash the banner before reading the dismissal.
  if (!isPastDue || dismissedKey === undefined) return null;
  if (dismissedKey === dismissKey) return null;

  return (
    <Animated.View entering={FadeInDown.duration(380)} style={{ marginBottom: 18 }}>
      <View
        style={{
          backgroundColor: c.ink,
          borderRadius: 16,
          padding: 16,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
        }}
      >
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            backgroundColor: withAlpha("#FFFFFF", 0.12),
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Feather name="alert-circle" size={18} color="#fff" />
        </View>

        <Pressable
          style={{ flex: 1 }}
          onPress={() => {
            tapFeedback();
            onNavigate("/membership");
          }}
        >
          <Text
            style={{
              fontFamily: "Inter_600SemiBold",
              fontSize: 14,
              color: "#fff",
              lineHeight: 20,
            }}
          >
            Zahlung fehlgeschlagen
          </Text>
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 12.5,
              color: withAlpha("#FFFFFF", 0.75),
              lineHeight: 18,
              marginTop: 2,
            }}
          >
            Deine Mitgliedschaft ist gefährdet. Jetzt Zahlungsmethode aktualisieren →
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            tapFeedback();
            dismiss();
          }}
          hitSlop={12}
          style={{ padding: 4 }}
          accessibilityRole="button"
          accessibilityLabel="Hinweis ausblenden"
        >
          <Feather name="x" size={16} color={withAlpha("#FFFFFF", 0.5)} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

// ── main screen ─────────────────────────────────────────────────────────────

export default function TodayScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [quickLoopOpen, setQuickLoopOpen] = useState(false);

  const {
    profile,
    healthProfile,
    sources,
    score,
    lifeScore,
    today,
    checkin,
    history,
    lifeScoreSeries,
    rewardsPoints,
    topShopRec,
    feedbackReminder,
    activeTravelPlan,
    rehabCase,
    rehabEntries,
    rehabDaily,
    autopilotEnabled,
    autopilotPendingCount,
  } = useFoodLoop();

  // Weather is pure context — derived from the onboarding profile city via an
  // offline lookup, so we NEVER request location permission. Never blocks.
  const weatherCoords = useMemo(() => cityToCoords(profile.city), [profile.city]);
  const weather = useWeather(weatherCoords);

  const serverScore = useServerScore();

  useEffect(() => {
    track("daily_plan_viewed");
  }, []);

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

  // When signed in and server data has loaded, use the server-computed
  // Biological Score; otherwise fall back to the identical offline demo engine.
  const activeScore: ScoreResult = useMemo(
    () =>
      serverScore.source === "server"
        ? serverScoreToScoreResult(serverScore)
        : score,
    [serverScore, score],
  );

  const pillarKeys: PillarKey[] = ["recover", "move", "fuel", "mind"];
  const topDrivers = activeScore.drivers.slice(0, 3);
  const limiting = activeScore.drivers.find((d) => d.direction === "negative");
  const limitingPillar: PillarKey | null = limiting
    ? (limiting.pillar as PillarKey)
    : null;

  const dailyPlan = useMemo(
    () => buildDailyOperatingPlan(today, history, activeScore, profile.primaryGoal),
    [today, history, activeScore, profile.primaryGoal],
  );

  // Command-center builders — all deterministic, derived from existing data.
  // Weather is contextual only and never affects the score.
  const greetingSub = useMemo(
    () =>
      buildGreetingSubline({
        now: new Date(),
        day: today,
        hist: history,
        score: activeScore,
        hp: healthProfile,
        weather: weather.data,
      }),
    [today, history, activeScore, healthProfile, weather.data],
  );

  const mainInsight = useMemo(
    () => buildMainInsight({ day: today, hist: history, score: activeScore }),
    [today, history, activeScore],
  );

  const oneAction = useMemo(
    () =>
      buildOneAction({
        day: today,
        score: activeScore,
        load: dailyPlan.load,
        hp: healthProfile,
      }),
    [today, activeScore, dailyPlan.load, healthProfile],
  );

  const profileTimeline = useMemo(
    () =>
      buildProfileTimeline({
        hp: healthProfile,
        day: today,
        recoverScore: activeScore.pillars.recover?.score ?? 0,
        now: new Date(),
      }),
    [healthProfile, today, activeScore],
  );

  const quickQuestions = useMemo(
    () => coachQuickQuestions({ score: activeScore, now: new Date(), weather: weather.data }),
    [activeScore, weather.data],
  );

  // Honest wearable-sync status — derived from connected data sources only.
  const connectedSources = sources.filter((s) => s.connected);

  const pillarColor: Record<PillarKey, string> = {
    recover: c.recover,
    move: c.move,
    fuel: c.fuel,
    mind: c.mind,
  };
  const orbPillars = pillarKeys.map((k) => ({
    color: pillarColor[k],
    value: activeScore.pillars[k]?.score ?? 0,
  }));

  // Orb displays server total when signed in, Life Score composite otherwise.
  const orbValue = serverScore.source === "server" ? serverScore.total : lifeScore.total;

  const series = buildScoreSeries(history, 90);
  const spark7 = series.slice(-7).map((s) => s.total);

  const topPartner = useMemo(() => topLoopMatch(demoPartners, activeScore), [activeScore]);

  const nav = (route: string) => router.push(route as never);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 14,
          paddingBottom: bottomPad + 160,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Greeting header ── */}
        <View style={mainStyles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={mainStyles.brandRow}>
              <LogoMark size={15} color={c.tertiary} />
              <Text style={[mainStyles.eyebrow, { color: c.tertiary }]}>
                {eyebrowLabel()} · {clockLabel()}
              </Text>
            </View>
            <Text style={[mainStyles.greeting, { color: c.ink }]}>
              {greetingLabel()},{"\n"}
              {profile.displayName}.
            </Text>
            <Text style={[mainStyles.greetingSubline, { color: c.secondary }]}>
              {greetingSub}
            </Text>
            <View style={mainStyles.statusRow}>
              {weather.data ? (
                <View style={[mainStyles.statusChip, { borderColor: c.border }]}>
                  <Feather
                    name={
                      weatherIcon(weather.data.weatherCode) as React.ComponentProps<
                        typeof Feather
                      >["name"]
                    }
                    size={12}
                    color={c.tertiary}
                  />
                  <Text style={[mainStyles.statusChipText, { color: c.tertiary }]}>
                    {weather.data.temperature}°
                    {profile.city ? ` · ${profile.city}` : ""}
                  </Text>
                </View>
              ) : null}
              <View style={[mainStyles.statusChip, { borderColor: c.border }]}>
                <Feather
                  name={connectedSources.length > 0 ? "check-circle" : "circle"}
                  size={12}
                  color={c.tertiary}
                />
                <Text style={[mainStyles.statusChipText, { color: c.tertiary }]}>
                  {connectedSources.length > 0
                    ? `${connectedSources.length} ${connectedSources.length === 1 ? "Quelle" : "Quellen"} synchron`
                    : "Keine Quelle verbunden"}
                </Text>
              </View>
            </View>
          </View>
          <View style={mainStyles.headerActions}>
            <Pressable
              onPress={() => nav("/discover")}
              onPressIn={tapFeedback}
              style={[mainStyles.iconBtn, { backgroundColor: c.surface, borderColor: c.border }]}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Connect – Partner entdecken"
            >
              <Feather name="users" size={17} color={c.ink} />
            </Pressable>
            <Pressable
              onPress={() => nav("/(tabs)/profile")}
              onPressIn={tapFeedback}
              style={[mainStyles.avatar, { backgroundColor: withAlpha(c.ink, 0.06), borderColor: c.border }]}
              hitSlop={6}
            >
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink }}>
                {initials(profile.displayName)}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* ── Payment failure banner ── */}
        <PaymentFailureBanner onNavigate={nav} />

        {/* ── Life Score hero ── */}
        <Animated.View entering={FadeInDown.delay(40).duration(560)} style={mainStyles.hero}>
          <Pressable
            onPress={() => nav("/score-detail")}
            onPressIn={tapFeedback}
            style={({ pressed }) => [{ alignItems: "center" }, pressed && { opacity: 0.96 }]}
          >
            <View style={mainStyles.heroEyebrowRow}>
              <Text style={[mainStyles.heroEyebrow, { color: c.tertiary }]}>FOODLOOP LIFE SCORE</Text>
              {serverScore.source === "server" ? (
                <View style={[mainStyles.liveBadge, { borderColor: c.ink }]}>
                  <View style={[mainStyles.liveDot, { backgroundColor: c.ink }]} />
                  <Text style={[mainStyles.liveBadgeText, { color: c.ink }]}>ECHTE DATEN</Text>
                </View>
              ) : null}
            </View>
            <View style={{ height: 6 }} />
            <ScoreRing value={orbValue} category={serverScore.source === "server" ? activeScore.category : lifeScore.category} size={224} pillars={orbPillars} />
            {lifeScore.deltaVsYesterday !== null && lifeScore.deltaVsYesterday !== 0 ? (
              <View style={mainStyles.deltaRow}>
                <Feather
                  name={lifeScore.deltaVsYesterday > 0 ? "trending-up" : "trending-down"}
                  size={13}
                  color={c.secondary}
                />
                <Text style={[mainStyles.deltaText, { color: c.secondary }]}>
                  {lifeScore.deltaVsYesterday > 0 ? "+" : ""}
                  {lifeScore.deltaVsYesterday} ggü. gestern
                </Text>
              </View>
            ) : null}
            <View style={mainStyles.verdict}>
              <Text style={[mainStyles.verdictTitle, { color: c.ink }]}>
                {limiting
                  ? `${PILLAR_META[limiting.pillar as PillarKey].label} ist heute limitiert`
                  : "Alle Systeme stabil"}
              </Text>
              {limiting ? (
                <Text style={[mainStyles.verdictBody, { color: c.secondary }]}>{limiting.explanation}</Text>
              ) : (
                <Text style={[mainStyles.verdictBody, { color: c.secondary }]}>
                  Deine vier Pillars sind heute in Balance — halte das Tempo.
                </Text>
              )}
              <Text style={[mainStyles.lifeBreakdown, { color: c.tertiary }]}>
                Biologie {Math.round(lifeScore.bioTotal)} · Consistency{" "}
                {lifeScore.consistency.score} · Social {lifeScore.social.score} · Lifestyle{" "}
                {lifeScore.lifestyle.score}
              </Text>
            </View>
          </Pressable>

          {/* Inline pillar micro-readout */}
          <View style={mainStyles.readout}>
            {pillarKeys.map((k) => (
              <Pressable
                key={k}
                onPress={() => nav(`/pillar/${k}` as never)}
                onPressIn={tapFeedback}
                style={({ pressed }) => [mainStyles.readoutCol, pressed && { opacity: 0.6 }]}
              >
                <Text style={[mainStyles.readoutLabel, { color: c.tertiary }]}>
                  {PILLAR_META[k].label.toUpperCase()}
                </Text>
                <Text style={[mainStyles.readoutValue, { color: c.ink }]}>
                  {Math.round(activeScore.pillars[k]?.score ?? 0)}
                </Text>
                <View style={mainStyles.readoutBarWrap}>
                  <BandedBar value={activeScore.pillars[k]?.score ?? 0} />
                </View>
              </Pressable>
            ))}
          </View>

          <View style={[mainStyles.heroFooter, { borderTopColor: c.border }]}>
            <View style={mainStyles.confidence}>
              <Feather name="shield" size={13} color={c.tertiary} />
              <Text style={[mainStyles.metaCaption, { color: c.tertiary }]}>
                Konfidenz {Math.round(activeScore.confidence * 100)}%
              </Text>
            </View>
            <Pressable
              onPress={() => nav("/score-detail")}
              onPressIn={tapFeedback}
              style={mainStyles.detailLink}
              hitSlop={8}
            >
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                Score-Details
              </Text>
              <Feather name="arrow-up-right" size={15} color={c.ink} />
            </Pressable>
          </View>
        </Animated.View>

        {/* ── Main cross-pillar insight ── */}
        <View style={{ height: 22 }} />
        <Animated.View entering={FadeInDown.delay(70).duration(500)}>
          <MainInsightCard insight={mainInsight} onNavigate={nav} />
        </Animated.View>

        {/* ── The one action that matters ── */}
        <View style={{ height: 14 }} />
        <Animated.View entering={FadeInDown.delay(90).duration(500)}>
          <OneActionCard action={oneAction} onNavigate={nav} />
        </Animated.View>

        {/* ── Pillar 2×2 grid ── */}
        <View style={{ height: 22 }} />
        <Animated.View entering={FadeInDown.delay(100).duration(500)}>
          <SectionHeader
            title="Deine Pillars"
            action="Alle"
            onAction={() => nav("/(tabs)/pillars")}
          />
        </Animated.View>
        <PillarGrid
          pillarKeys={pillarKeys}
          scores={{
            recover: activeScore.pillars.recover?.score ?? 0,
            move: activeScore.pillars.move?.score ?? 0,
            fuel: activeScore.pillars.fuel?.score ?? 0,
            mind: activeScore.pillars.mind?.score ?? 0,
          }}
          sparkData={spark7}
          onNavigate={(k) => nav(`/pillar/${k}` as never)}
          onAction={nav}
        />

        {/* ── AI Coach card ── */}
        <View style={{ height: 22 }} />
        <Animated.View entering={FadeInDown.delay(160).duration(500)}>
          <AICoachCard
            limitingPillar={limitingPillar}
            quickQuestions={quickQuestions}
            onNavigate={nav}
          />
        </Animated.View>

        {/* ── Today Timeline ── */}
        <View style={{ height: 22 }} />
        <Animated.View entering={FadeInDown.delay(200).duration(500)}>
          <TodayTimeline rows={profileTimeline} onNavigate={nav} />
        </Animated.View>

        {/* ── Connect / Shop / Rewards teaser ── */}
        <View style={{ height: 22 }} />
        <Animated.View entering={FadeInDown.delay(230).duration(500)}>
          <ConnectShopRewardsTeaser
            partnerName={topPartner?.name ?? null}
            partnerId={topPartner?.id ?? null}
            topProductName={topShopRec?.product.name ?? null}
            rewardsPoints={rewardsPoints}
            onNavigate={nav}
          />
        </Animated.View>

        {/* ── Daily check-in ── */}
        <View style={{ height: 22 }} />
        <Animated.View entering={FadeInDown.delay(260).duration(500)}>
          <Card
            onPress={() => nav("/checkin")}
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
                mainStyles.checkinIcon,
                { backgroundColor: checkin ? withAlpha(c.ink, 0.06) : withAlpha(c.primaryForeground, 0.14) },
              ]}
            >
              <Feather
                name={checkin ? "check-circle" : "edit-3"}
                size={20}
                color={checkin ? c.ink : c.primaryForeground}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: checkin ? c.ink : c.primaryForeground }}>
                {checkin ? "Check-in erledigt" : "Täglicher Check-in"}
              </Text>
              <Text
                style={{
                  fontFamily: "Inter_400Regular",
                  fontSize: 13,
                  color: checkin ? c.secondary : withAlpha(c.primaryForeground, 0.72),
                  marginTop: 2,
                }}
              >
                {checkin ? "Werte aktualisieren" : "15 Sekunden — fließt direkt in deinen Score"}
              </Text>
            </View>
            <Feather
              name="chevron-right"
              size={20}
              color={checkin ? c.tertiary : withAlpha(c.primaryForeground, 0.6)}
            />
          </Card>
        </Animated.View>

        {/* Autopilot — surfaced only when active */}
        {autopilotEnabled ? (
          <>
            <View style={{ height: 12 }} />
            <Animated.View entering={FadeInDown.delay(170).duration(520)}>
              <Card onPress={() => nav("/autopilot" as never)}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={[mainStyles.checkinIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
                    <Feather name="compass" size={20} color={c.ink} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>
                      Autopilot aktiv
                    </Text>
                    <Text
                      style={{
                        fontFamily: "Inter_400Regular",
                        fontSize: 13,
                        color: c.secondary,
                        marginTop: 2,
                      }}
                    >
                      {autopilotPendingCount > 0
                        ? `${autopilotPendingCount} ${autopilotPendingCount === 1 ? "Vorschlag wartet" : "Vorschläge warten"} auf dich`
                        : "Alle Vorschläge bearbeitet — sauber gemacht"}
                    </Text>
                  </View>
                  {autopilotPendingCount > 0 ? (
                    <View
                      style={{
                        minWidth: 24,
                        height: 24,
                        borderRadius: 12,
                        paddingHorizontal: 7,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: c.ink,
                      }}
                    >
                      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 12, color: c.primaryForeground }}>
                        {autopilotPendingCount}
                      </Text>
                    </View>
                  ) : (
                    <Feather name="chevron-right" size={20} color={c.tertiary} />
                  )}
                </View>
              </Card>
            </Animated.View>
          </>
        ) : null}

        {/* Travel Mode — active-trip adjustments */}
        {activeTravelPlan ? (
          <>
            <View style={{ height: 12 }} />
            <Animated.View entering={FadeInDown.delay(280).duration(500)}>
              <Card onPress={() => nav("/travel" as never)}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={[mainStyles.checkinIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
                    <Feather name="navigation" size={20} color={c.ink} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink }}>
                        Travel Mode aktiv
                      </Text>
                      <View style={{ backgroundColor: c.ink, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 10, color: c.primaryForeground, letterSpacing: 0.3 }}>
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

        {/* ── Rehab Mode ── */}
        {activeRehab && rehabPhaseInfo && rehabDaily && rehabClearance ? (
          <>
            <View style={{ height: 12 }} />
            <Animated.View entering={FadeInDown.delay(290).duration(500)}>
              <Card onPress={() => nav("/rehab" as never)}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={[mainStyles.checkinIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
                    <Feather name="activity" size={20} color={c.ink} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink }}>
                        Reha-Modus
                      </Text>
                      <View style={{ backgroundColor: c.ink, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 10, color: c.primaryForeground, letterSpacing: 0.3 }}>
                          {rehabPhaseInfo.phase.label.toUpperCase()}
                        </Text>
                      </View>
                    </View>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 3, lineHeight: 18 }} numberOfLines={2}>
                      {rehabDaily.headline}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={20} color={c.tertiary} />
                </View>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
                  {[
                    { label: "Phase", value: `${rehabPhaseInfo.index + 1} / ${rehabPhaseInfo.phases.length}` },
                    { label: "Belastung", value: `${rehabClearance.loadCap} %` },
                    { label: "Freigabe", value: rehabClearance.label },
                  ].map((s) => (
                    <View key={s.label} style={{ flex: 1, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 10 }}>
                      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 13, color: c.ink, letterSpacing: -0.2 }} numberOfLines={1} adjustsFontSizeToFit>
                        {s.value}
                      </Text>
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.tertiary, marginTop: 2 }}>
                        {s.label}
                      </Text>
                    </View>
                  ))}
                </View>
                <Pressable
                  onPress={() => nav("/rehab-entry" as never)}
                  onPressIn={tapFeedback}
                  style={({ pressed }) => [
                    { marginTop: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, borderRadius: 12, paddingVertical: 11, alignItems: "center" as const, flexDirection: "row" as const, justifyContent: "center" as const, gap: 8 },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Feather name="edit-3" size={15} color={c.ink} />
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>Heute erfassen</Text>
                </Pressable>
              </Card>
            </Animated.View>
          </>
        ) : null}

        {/* ── Feedback reminder ── */}
        {feedbackReminder && reminderProduct ? (
          <>
            <View style={{ height: 12 }} />
            <Animated.View entering={FadeInDown.delay(300).duration(500)}>
              <Card
                onPress={() => nav(`/product-feedback?purchaseId=${feedbackReminder.purchase.id}` as never)}
                style={{ flexDirection: "row", alignItems: "center", gap: 14, borderColor: c.borderStrong }}
              >
                <View style={[mainStyles.checkinIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
                  <Feather name="message-square" size={20} color={c.ink} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>
                    Wie wirkt {reminderProduct.name}?
                  </Text>
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 2, lineHeight: 18 }}>
                    Seit {feedbackReminder.daysSince} Tagen in deiner Routine — dein Feedback schließt den Loop.
                  </Text>
                </View>
                <Feather name="chevron-right" size={20} color={c.tertiary} />
              </Card>
            </Animated.View>
          </>
        ) : null}

        {/* ── Vollständiger Plan (collapsible) ── */}
        <View style={{ height: 22 }} />
        <Animated.View entering={FadeInDown.delay(320).duration(500)}>
          <CollapsiblePlan plan={dailyPlan} onNavigate={nav} />
        </Animated.View>

        {/* ── Score trend ── */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(360).duration(500)}>
          <SectionHeader title="Score-Verlauf" action="Details" onAction={() => nav("/score-detail")} />
          <Card>
            <ScoreTrend life={lifeScoreSeries} bio={series} />
          </Card>
        </Animated.View>

        {/* ── Top drivers ── */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(400).duration(500)}>
          <SectionHeader title="Wichtigste Treiber" />
          <View style={{ gap: 12 }}>
            {topDrivers.map((d) => (
              <DriverCard key={d.metricKey} driver={d} />
            ))}
          </View>
        </Animated.View>

        {/* ── Health graph constellation ── */}
        <View style={{ height: 28 }} />
        <Animated.View entering={FadeInDown.delay(440).duration(500)}>
          <Card>
            <View style={mainStyles.loopHeader}>
              <View style={[mainStyles.loopIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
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
              <HealthGraphConstellation scoreText={String(Math.round(activeScore.total))} />
            </View>
          </Card>
        </Animated.View>
      </ScrollView>

      {/* ── Quick Loop FAB (floating) ── */}
      <QuickLoopButton onPress={() => setQuickLoopOpen(true)} />
      <QuickLoopSheet
        visible={quickLoopOpen}
        onClose={() => setQuickLoopOpen(false)}
        onNavigate={nav}
      />
    </View>
  );
}

// ── layout-only stylesheet (no color values) ────────────────────────────────

const mainStyles = StyleSheet.create({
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
  },
  greeting: {
    fontFamily: "Inter_700Bold",
    fontSize: 32,
    letterSpacing: -0.8,
    lineHeight: 37,
    marginTop: 10,
  },
  greetingSubline: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
  },
  statusRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
  },
  statusChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statusChipText: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    letterSpacing: 0.1,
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
  heroEyebrowRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  heroEyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.6,
  },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 999,
  },
  liveBadgeText: {
    fontFamily: "Inter_700Bold",
    fontSize: 9,
    letterSpacing: 1.2,
  },
  verdict: {
    marginTop: 18,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  verdictTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 21,
    textAlign: "center",
    letterSpacing: -0.4,
  },
  verdictBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 20,
  },
  lifeBreakdown: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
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
  },
  readoutValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 19,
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
  metaCaption: { fontFamily: "Inter_500Medium", fontSize: 12 },
  detailLink: { flexDirection: "row", alignItems: "center", gap: 4 },
  checkinIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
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

// ── sub-component layout-only stylesheet ─────────────────────────────────────

const sheet = StyleSheet.create({
  sectionEyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.3,
    marginBottom: 8,
  },
  sectionCardTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    letterSpacing: -0.2,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 4,
  },
  // Next Best Action
  nbaLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    letterSpacing: -0.3,
    marginBottom: 6,
  },
  nbaReason: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 16,
  },
  nbaButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
  },
  nbaButtonText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
  },
  // One action
  oneActionCheck: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  leverChip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    marginTop: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  leverChipText: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    letterSpacing: 0.2,
  },
  // Main insight
  insightHeadline: {
    fontFamily: "Inter_700Bold",
    fontSize: 19,
    letterSpacing: -0.3,
    marginTop: 10,
    marginBottom: 8,
  },
  insightBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 13.5,
    lineHeight: 20,
  },
  connRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  connText: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 12.5,
    lineHeight: 17,
  },
  // Pillar quick action
  pillarActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillarActionText: {
    flex: 1,
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    letterSpacing: -0.1,
  },
  // Coach quick-questions
  quickQRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 14,
  },
  quickQChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  quickQText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12.5,
    letterSpacing: -0.1,
  },
  // Pillar grid
  pillarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginTop: 12,
    rowGap: 12,
  },
  pillarCard: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  pillarCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  pillarCardIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  pillarCardScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    letterSpacing: -0.5,
  },
  pillarCardName: {
    fontFamily: "Inter_700Bold",
    fontSize: 14,
    letterSpacing: -0.2,
  },
  // AI Coach
  coachTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
    marginBottom: 16,
  },
  coachIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  coachHeadline: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    letterSpacing: -0.2,
    marginBottom: 4,
  },
  coachSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 18,
  },
  coachButtons: {
    flexDirection: "row",
    gap: 10,
  },
  coachBtnPrimary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
  },
  coachBtnPrimaryText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
  coachBtnSecondary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  coachBtnSecondaryText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
  // Today Timeline
  timelineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  timelineTime: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    width: 68,
    letterSpacing: -0.1,
  },
  timelineIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  timelineLabel: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    letterSpacing: -0.1,
  },
  timelineCalBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  // Teaser chips
  teaserRow: {
    flexDirection: "row",
    gap: 8,
  },
  teaserChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    paddingHorizontal: 12,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  teaserLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    letterSpacing: -0.1,
  },
  teaserSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 10.5,
    marginTop: 1,
  },
  // Collapsible plan toggle
  planToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  planToggleText: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    letterSpacing: -0.1,
  },
});
