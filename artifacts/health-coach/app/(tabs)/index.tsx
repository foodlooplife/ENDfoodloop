import { Feather, Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MetricCard } from "@/components/MetricCard";
import { RecoveryRing } from "@/components/RecoveryRing";
import { StatusPill } from "@/components/StatusPill";
import { useHealth } from "@/context/HealthContext";
import { useColors } from "@/hooks/useColors";

function formatDate(date: Date) {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function isToday(date: Date) {
  const t = new Date();
  return (
    date.getDate() === t.getDate() &&
    date.getMonth() === t.getMonth() &&
    date.getFullYear() === t.getFullYear()
  );
}

export default function TodayScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { today, selectedDate, setSelectedDate } = useHealth();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  const goBack = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() - 1);
    setSelectedDate(d);
  };

  const goForward = () => {
    if (!isToday(selectedDate)) {
      const d = new Date(selectedDate);
      d.setDate(d.getDate() + 1);
      setSelectedDate(d);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: topPad + 16, paddingBottom: bottomPad + 100 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Date Navigator */}
      <View style={styles.dateRow}>
        <TouchableOpacity onPress={goBack} style={styles.dateArrow}>
          <Feather name="chevron-left" size={22} color={colors.foreground} />
        </TouchableOpacity>
        <View style={styles.dateCenter}>
          <Text style={[styles.dateLabel, { color: colors.mutedForeground }]}>
            {isToday(selectedDate) ? "TODAY" : "PAST"}
          </Text>
          <Text style={[styles.dateText, { color: colors.foreground }]}>
            {formatDate(selectedDate)}
          </Text>
        </View>
        <TouchableOpacity
          onPress={goForward}
          style={[styles.dateArrow, { opacity: isToday(selectedDate) ? 0.3 : 1 }]}
          disabled={isToday(selectedDate)}
        >
          <Feather name="chevron-right" size={22} color={colors.foreground} />
        </TouchableOpacity>
      </View>

      {/* Status */}
      <View style={styles.statusRow}>
        <StatusPill status={today.status} />
        <Text style={[styles.statusNote, { color: colors.mutedForeground }]}>
          Resting HR {today.restingHR} bpm
        </Text>
      </View>

      {/* Recovery & Strain Rings */}
      <View
        style={[styles.ringsCard, { backgroundColor: colors.card, borderColor: colors.border }]}
      >
        <View style={styles.rings}>
          <RecoveryRing
            value={today.recovery}
            size={130}
            color={colors.recovery}
            label="Recovery"
            sublabel="Body readiness"
          />
          <View style={[styles.ringDivider, { backgroundColor: colors.border }]} />
          <RecoveryRing
            value={Math.round((today.strain / 21) * 100)}
            size={130}
            color={colors.strain}
            label="Strain"
            sublabel={`${today.strain} / 21`}
            unit="%"
          />
        </View>
        <View style={[styles.ringsFooter, { borderTopColor: colors.border }]}>
          <Text style={[styles.ringsFooterText, { color: colors.mutedForeground }]}>
            {today.recovery >= 67
              ? "High effort activities recommended"
              : today.recovery >= 34
              ? "Moderate activities recommended"
              : "Rest and recovery recommended"}
          </Text>
        </View>
      </View>

      {/* Metrics Grid */}
      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Vitals</Text>
      <View style={styles.grid}>
        <MetricCard
          label="Resting HR"
          value={today.restingHR}
          unit="bpm"
          subtitle="Normal"
          color={colors.heartRate}
          icon={<Ionicons name="heart" size={18} color={colors.heartRate} />}
          trend="neutral"
          trendValue="Stable"
        />
        <MetricCard
          label="HRV"
          value={today.hrv}
          unit="ms"
          subtitle="Above baseline"
          color={colors.hrv}
          icon={<Feather name="activity" size={18} color={colors.hrv} />}
          trend="up"
          trendValue="8ms"
        />
      </View>

      <View style={styles.grid}>
        <MetricCard
          label="Sleep"
          value={today.sleepHours}
          unit="hrs"
          subtitle={`${today.sleepQuality}% quality`}
          color={colors.sleep}
          icon={<Ionicons name="moon" size={18} color={colors.sleep} />}
          trend={today.sleepHours >= 7 ? "up" : "down"}
          trendValue={today.sleepHours >= 7 ? "Good" : "Short"}
        />
        <MetricCard
          label="Steps"
          value={today.steps.toLocaleString()}
          subtitle={`${today.activeMinutes} active min`}
          color={colors.steps}
          icon={<Feather name="trending-up" size={18} color={colors.steps} />}
          trend="up"
          trendValue="12%"
        />
      </View>

      {/* Calories row */}
      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Activity</Text>
      <View
        style={[styles.caloriesCard, { backgroundColor: colors.card, borderColor: colors.border }]}
      >
        <View style={styles.caloriesRow}>
          <View style={styles.calItem}>
            <Feather name="zap" size={18} color={colors.strain} />
            <Text style={[styles.calValue, { color: colors.foreground }]}>
              {today.calories.toLocaleString()}
            </Text>
            <Text style={[styles.calLabel, { color: colors.mutedForeground }]}>Calories</Text>
          </View>
          <View style={[styles.calDivider, { backgroundColor: colors.border }]} />
          <View style={styles.calItem}>
            <Feather name="clock" size={18} color={colors.primary} />
            <Text style={[styles.calValue, { color: colors.foreground }]}>
              {today.activeMinutes}
            </Text>
            <Text style={[styles.calLabel, { color: colors.mutedForeground }]}>Active Min</Text>
          </View>
          <View style={[styles.calDivider, { backgroundColor: colors.border }]} />
          <View style={styles.calItem}>
            <Feather name="map-pin" size={18} color={colors.hrv} />
            <Text style={[styles.calValue, { color: colors.foreground }]}>
              {(today.steps * 0.0008).toFixed(1)}
            </Text>
            <Text style={[styles.calLabel, { color: colors.mutedForeground }]}>km</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 0 },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  dateArrow: { padding: 8 },
  dateCenter: { alignItems: "center", gap: 2 },
  dateLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 1.5 },
  dateText: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  statusNote: { fontSize: 13, fontFamily: "Inter_400Regular" },
  ringsCard: {
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 28,
    overflow: "hidden",
  },
  rings: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    padding: 28,
  },
  ringDivider: { width: 1, height: 80 },
  ringsFooter: {
    borderTopWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  ringsFooterText: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center" },
  sectionTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    marginBottom: 12,
    letterSpacing: -0.3,
  },
  grid: { flexDirection: "row", gap: 12, marginBottom: 12 },
  caloriesCard: { borderRadius: 20, borderWidth: 1, marginTop: 0 },
  caloriesRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 20,
  },
  calItem: { flex: 1, alignItems: "center", gap: 6 },
  calDivider: { width: 1, height: 50 },
  calValue: { fontSize: 22, fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
  calLabel: { fontSize: 12, fontFamily: "Inter_500Medium" },
});
