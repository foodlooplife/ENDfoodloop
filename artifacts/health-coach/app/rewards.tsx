import { Feather } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge, Card, EmptyState, SectionHeader, tapFeedback, withAlpha } from "@/components/ui";
import { ScoreConnectionBadge } from "@/components/ScoreConnectionBadge";
import { CoreNavBar } from "@/components/CoreNavBar";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { REWARD_CATALOG } from "@/lib/rewardsEngine";
import { RewardCatalogItem, RewardRuleId } from "@/lib/types";

function euro(cents: number) {
  return `${(cents / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

const RULE_ICON: Record<RewardRuleId, React.ComponentProps<typeof Feather>["name"]> = {
  checkin: "check-circle",
  meal: "coffee",
  breathwork: "wind",
  workout: "activity",
  sleep: "moon",
  recovery: "heart",
  booking: "calendar",
  challenge: "flag",
  consistency: "repeat",
  improvement: "trending-up",
};

export default function RewardsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const {
    rewardEarnEntries,
    rewardRedemptions,
    rewardsPoints,
    rewardsEarnedTotal,
    redeemReward,
  } = useFoodLoop();

  const [toast, setToast] = useState<string | null>(null);

  const ledger = useMemo(() => {
    const earns = rewardEarnEntries.map((e) => ({
      key: e.id,
      icon: RULE_ICON[e.ruleId],
      title: e.label,
      date: e.date,
      points: e.points,
      kind: "earn" as const,
    }));
    const reds = rewardRedemptions.map((r) => ({
      key: r.id,
      icon: "gift" as React.ComponentProps<typeof Feather>["name"],
      title: r.title,
      date: r.date,
      points: -r.pointsCost,
      kind: "redeem" as const,
    }));
    return [...earns, ...reds].sort((a, b) =>
      a.date === b.date ? b.points - a.points : a.date.localeCompare(b.date),
    );
  }, [rewardEarnEntries, rewardRedemptions]);

  const handleRedeem = (item: RewardCatalogItem) => {
    tapFeedback();
    const ok = redeemReward(item.id);
    setToast(
      ok
        ? item.creditCents > 0
          ? `${item.title} eingelöst — ${euro(item.creditCents)} im Wallet gutgeschrieben.`
          : `${item.title} eingelöst.`
        : "Nicht genug Punkte für diese Einlösung.",
    );
  };

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 60, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
          Rewards
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 6, lineHeight: 20 }}>
          Verdiene Punkte für gesundes Verhalten und löse sie gegen echte Vorteile ein — transparent nachvollziehbar.
        </Text>

        <View style={{ marginTop: 14 }}>
          <ScoreConnectionBadge subScore="consistency" text="Punkte spiegeln deine Consistency wider" />
        </View>

        {/* Balance hero */}
        <Card style={{ marginTop: 18, backgroundColor: c.ink }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: withAlpha("#FFFFFF", 0.7) }}>
            Verfügbare Punkte
          </Text>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 40, color: "#fff", letterSpacing: -1, marginTop: 4, fontVariant: ["tabular-nums"] }}>
            {rewardsPoints.toLocaleString("de-DE")}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}>
            <Feather name="trending-up" size={13} color={withAlpha("#FFFFFF", 0.7)} />
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: withAlpha("#FFFFFF", 0.7) }}>
              {rewardsEarnedTotal.toLocaleString("de-DE")} Punkte insgesamt verdient
            </Text>
          </View>
        </Card>

        {toast ? (
          <View style={{ marginTop: 12, backgroundColor: withAlpha(c.ink, 0.06), borderRadius: c.radius, padding: 14, flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
            <Feather name="info" size={16} color={c.ink} style={{ marginTop: 1 }} />
            <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink, lineHeight: 18 }}>
              {toast}
            </Text>
          </View>
        ) : null}

        {/* Redeem catalog */}
        <View style={{ height: 26 }} />
        <SectionHeader title="Einlösen" />
        <View style={{ gap: 12 }}>
          {REWARD_CATALOG.map((item) => {
            const affordable = rewardsPoints >= item.pointsCost;
            return (
              <Card key={item.id} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                <View style={[styles.icon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
                  <Feather name={item.icon as React.ComponentProps<typeof Feather>["name"]} size={20} color={c.ink} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                    {item.title}
                  </Text>
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 2, lineHeight: 17 }}>
                    {item.detail}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 }}>
                    <Badge label={`${item.pointsCost.toLocaleString("de-DE")} Punkte`} color={c.ink} />
                    {item.creditCents > 0 ? (
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary }}>
                        = {euro(item.creditCents)} Guthaben
                      </Text>
                    ) : (
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary }}>
                        Benefit
                      </Text>
                    )}
                  </View>
                </View>
                <Pressable
                  onPress={() => affordable && handleRedeem(item)}
                  disabled={!affordable}
                  hitSlop={6}
                  style={{
                    backgroundColor: affordable ? c.ink : withAlpha(c.ink, 0.08),
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    borderRadius: 999,
                  }}
                >
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: affordable ? "#fff" : c.tertiary }}>
                    Einlösen
                  </Text>
                </Pressable>
              </Card>
            );
          })}
        </View>

        {/* How to earn */}
        <View style={{ height: 26 }} />
        <SectionHeader title="So verdienst du Punkte" />
        <Card style={{ paddingVertical: 6 }}>
          {ledger.length === 0 ? (
            <EmptyState
              icon="award"
              title="Noch keine Punkte"
              message="Mach deinen Check-in, logge eine Mahlzeit oder schließe ein Training ab — Punkte erscheinen automatisch."
              compact
            />
          ) : (
            ledger
              .slice()
              .reverse()
              .map((row, i) => (
                <View
                  key={row.key}
                  style={[
                    styles.row,
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
                  ]}
                >
                  <View style={[styles.icon, { width: 36, height: 36, borderRadius: 11, backgroundColor: withAlpha(c.ink, row.kind === "redeem" ? 0.1 : 0.06) }]}>
                    <Feather name={row.icon} size={16} color={c.ink} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }} numberOfLines={1}>
                      {row.title}
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
                      {row.kind === "redeem" ? "Eingelöst" : "Verdient"} ·{" "}
                      {new Date(row.date).toLocaleDateString("de-DE", { day: "numeric", month: "short" })}
                    </Text>
                  </View>
                  <Text
                    style={{
                      fontFamily: "Inter_700Bold",
                      fontSize: 15,
                      color: c.ink,
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {row.points > 0 ? "+" : "−"}
                    {Math.abs(row.points).toLocaleString("de-DE")}
                  </Text>
                </View>
              ))
          )}
        </Card>

        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 16, lineHeight: 16 }}>
          Demo-Rewards. Punkte werden deterministisch aus deinem Verhalten berechnet; Einlösungen mit Guthaben laufen über das Wallet.
        </Text>

        <View style={{ marginTop: 22 }}>
          <CoreNavBar />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, paddingHorizontal: 12 },
  icon: { width: 44, height: 44, borderRadius: 13, alignItems: "center", justifyContent: "center" },
});
