import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Card, tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { DailyOperatingPlan, DailyPlanRow, WeatherAdaptation } from "@/lib/dailyPlan";

type IconName = React.ComponentProps<typeof Feather>["name"];

/** Small monochrome chip shown on the Move row when a weather adaptation is active. */
function WeatherBadge({ adaptation }: { adaptation: WeatherAdaptation }) {
  const c = useColors();
  if (!adaptation.active || !adaptation.badge) return null;
  return (
    <View style={[styles.weatherChip, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
      <Feather name={adaptation.icon as IconName} size={11} color={c.secondary} />
      <Text style={[styles.weatherChipText, { color: c.secondary }]}>{adaptation.badge}</Text>
    </View>
  );
}

function PlanRow({
  row,
  onPress,
  showDivider,
  weatherAdaptation,
}: {
  row: DailyPlanRow;
  onPress: () => void;
  showDivider: boolean;
  weatherAdaptation?: WeatherAdaptation;
}) {
  const c = useColors();
  const showWeather = row.pillar === "move" && weatherAdaptation?.active;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={tapFeedback}
      style={({ pressed }) => [
        styles.row,
        showDivider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
        pressed && { opacity: 0.6 },
      ]}
    >
      <View style={[styles.rowIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
        <Feather name={row.icon as IconName} size={16} color={c.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, { color: c.ink }]}>{row.label}</Text>
        <Text style={[styles.rowReason, { color: c.secondary }]}>{row.reason}</Text>
        {showWeather && weatherAdaptation ? (
          <WeatherBadge adaptation={weatherAdaptation} />
        ) : null}
      </View>
      {row.time ? (
        <Text style={[styles.rowTime, { color: c.ink }]}>{row.time}</Text>
      ) : null}
      <Feather name="chevron-right" size={16} color={c.tertiary} />
    </Pressable>
  );
}

export function OperatingPlan({
  plan,
  onNavigate,
}: {
  plan: DailyOperatingPlan;
  onNavigate: (route: string) => void;
}) {
  const c = useColors();

  return (
    <View style={{ gap: 14 }}>
      {/* Tagesziel + Last-Direktive */}
      <Card>
        <Text style={[styles.eyebrow, { color: c.tertiary }]}>DEIN TAG IM PLAN</Text>
        <Text style={[styles.goal, { color: c.ink }]}>{plan.goal}</Text>
        <Text style={[styles.goalDetail, { color: c.secondary }]}>{plan.goalDetail}</Text>
        <View style={[styles.loadPill, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
          <Feather name={plan.loadIcon as IconName} size={13} color={c.ink} />
          <Text style={[styles.loadText, { color: c.ink }]}>{plan.loadLabel}</Text>
        </View>
      </Card>

      {/* Vier Säulen-Empfehlungen */}
      <Card style={{ padding: 0, overflow: "hidden" }}>
        <Text style={[styles.cardTitle, { color: c.ink }]}>Empfehlungen je Säule</Text>
        {plan.pillarRows.map((row, i) => (
          <PlanRow
            key={row.id}
            row={row}
            showDivider={i > 0}
            onPress={() => onNavigate(row.route)}
            weatherAdaptation={plan.weatherAdaptation}
          />
        ))}
      </Card>

      {/* Tagesablauf */}
      <Card style={{ padding: 0, overflow: "hidden" }}>
        <Text style={[styles.cardTitle, { color: c.ink }]}>Tagesablauf</Text>
        {plan.scheduleRows.map((row, i) => (
          <PlanRow
            key={row.id}
            row={row}
            showDivider={i > 0}
            onPress={() => onNavigate(row.route)}
          />
        ))}
      </Card>

      {/* Warnungen */}
      {plan.warnings.length > 0 ? (
        <Card style={{ padding: 0, overflow: "hidden" }}>
          <Text style={[styles.cardTitle, { color: c.ink }]}>Worauf du heute achten solltest</Text>
          {plan.warnings.map((row, i) => (
            <PlanRow
              key={row.id}
              row={row}
              showDivider={i > 0}
              onPress={() => onNavigate(row.route)}
            />
          ))}
        </Card>
      ) : (
        <View style={[styles.clear, { borderColor: c.border }]}>
          <Feather name="check-circle" size={14} color={c.secondary} />
          <Text style={[styles.clearText, { color: c.secondary }]}>
            Keine Warnungen — grünes Licht für deinen Plan.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.4,
  },
  goal: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    letterSpacing: -0.4,
    marginTop: 8,
  },
  goalDetail: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
  loadPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 14,
  },
  loadText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12.5,
    letterSpacing: 0.2,
  },
  cardTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    letterSpacing: -0.2,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  rowLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    letterSpacing: -0.2,
  },
  rowReason: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },
  rowTime: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    letterSpacing: -0.2,
  },
  clear: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  clearText: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
  },
  weatherChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    marginTop: 5,
  },
  weatherChipText: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    letterSpacing: 0.1,
  },
});
