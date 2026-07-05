// Home-tab calorie/fuel card — the ONE sanctioned colorful exception on Home,
// scoped strictly to this component (pattern: components/StudioBookingCard.tsx
// with constants/connectAccent.ts). Score/macro logic is untouched: this only
// visualizes macroTargets() + foodLogs already computed elsewhere.
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { EmptyState, ProgressBar, tapFeedback, withAlpha } from "@/components/ui";
import { FUEL_ACCENT } from "@/constants/fuelAccent";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { macroTargets } from "@/lib/fuelPlanner";
import { DayMetrics, FoodLog } from "@/lib/types";

const MEAL_ORDER: FoodLog["mealType"][] = ["Frühstück", "Mittag", "Snack", "Abend"];
const DAY_LABELS_SHORT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

function timeOfDay(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Groups today's food logs into the four meal slots, in a fixed order. */
function groupLogsByMeal(logs: FoodLog[]): { mealType: FoodLog["mealType"]; logs: FoodLog[] }[] {
  return MEAL_ORDER.map((mealType) => ({
    mealType,
    logs: logs.filter((l) => l.mealType === mealType).sort((a, b) => a.at - b.at),
  })).filter((g) => g.logs.length > 0);
}

/** Last 7 days of calorie-goal adherence, oldest → newest (history ends WITH today). */
function buildWeekProgress(history: DayMetrics[], goal: string) {
  const last = history.slice(-7);
  return last.map((d) => {
    const t = macroTargets(d, goal);
    const dow = new Date(`${d.date}T12:00:00`).getDay();
    return {
      date: d.date,
      label: DAY_LABELS_SHORT[dow],
      pct: t.caloriePct,
      calories: t.calories,
      calorieTarget: t.calorieTarget,
      proteinPct: t.proteinPct,
    };
  });
}

const HEADER_IMG = require("@/assets/images/fuel/calorie-header.jpg");
const MEAL_IMG = require("@/assets/images/fuel/meal-yogurt.jpg");

type FuelSegment = "Home" | "Diary" | "Progress";

/** Thin ring showing % of the daily calorie target — scoped green accent only. */
function CalorieRing({ pct, size = 84 }: { pct: number; size?: number }) {
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = size / 2;
  const circumference = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = circumference * (1 - clamped / 100);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size}>
        <Circle
          cx={c}
          cy={c}
          r={r}
          stroke={FUEL_ACCENT.greenSoft}
          strokeWidth={stroke}
          fill="none"
        />
        <Circle
          cx={c}
          cy={c}
          r={r}
          stroke={FUEL_ACCENT.green}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={offset}
          fill="none"
          rotation={-90}
          origin={`${c}, ${c}`}
        />
      </Svg>
      <View style={StyleSheet.absoluteFill}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: FUEL_ACCENT.green }}>
            {Math.round(clamped)}%
          </Text>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 10, color: "#8A8A8A" }}>
            Heute
          </Text>
        </View>
      </View>
    </View>
  );
}

function MacroRow({
  label,
  grams,
  target,
  color,
}: {
  label: string;
  grams: number;
  target: number;
  color: string;
}) {
  const pct = target > 0 ? Math.min(100, Math.round((grams / target) * 100)) : 0;
  return (
    <View style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 5 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#3A3A3A" }}>
            {label}
          </Text>
        </View>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#8A8A8A" }}>
          {grams}g / {target}g
        </Text>
      </View>
      <ProgressBar value={pct} color={color} track={withAlpha(color, 0.14)} height={7} />
    </View>
  );
}

export function FuelCalorieCard() {
  const router = useRouter();
  const { today, profile, foodLogs, history } = useFoodLoop();
  const [segment, setSegment] = React.useState<FuelSegment>("Home");

  const goal = profile.primaryGoal ?? "balanced";

  const targets = React.useMemo(() => macroTargets(today, goal), [today, goal]);

  const todaysLogs: FoodLog[] = React.useMemo(
    () => foodLogs.filter((f) => f.date === today.date).slice(-4).reverse(),
    [foodLogs, today.date],
  );

  const diaryGroups = React.useMemo(
    () => groupLogsByMeal(foodLogs.filter((f) => f.date === today.date)),
    [foodLogs, today.date],
  );

  const weekProgress = React.useMemo(() => buildWeekProgress(history, goal), [history, goal]);
  const weekAvgPct = weekProgress.length
    ? Math.round(weekProgress.reduce((s, d) => s + d.pct, 0) / weekProgress.length)
    : 0;
  const weekAvgProteinPct = weekProgress.length
    ? Math.round(weekProgress.reduce((s, d) => s + d.proteinPct, 0) / weekProgress.length)
    : 0;

  const openScan = () => {
    tapFeedback();
    router.push("/pillar/fuel?tab=track" as any);
  };

  const openFullDiary = () => {
    tapFeedback();
    router.push("/pillar/fuel?tab=track" as any);
  };

  const openFullHistory = () => {
    tapFeedback();
    router.push("/pillar/fuel?tab=history" as any);
  };

  return (
    <View style={[styles.card, styles.cardShadow]}>
      {/* ── Photo header ── */}
      <Image source={HEADER_IMG} style={styles.header} resizeMode="cover" />
      <View style={styles.headerScrim} />

      <View style={styles.body}>
        {/* ── Segment control ── */}
        <View style={styles.segmentRow}>
          {(["Home", "Diary", "Progress"] as FuelSegment[]).map((seg) => (
            <Pressable
              key={seg}
              onPress={() => {
                tapFeedback();
                setSegment(seg);
              }}
              style={[
                styles.segmentBtn,
                segment === seg && { backgroundColor: "#111111" },
              ]}
            >
              <Text
                style={[
                  styles.segmentTxt,
                  { color: segment === seg ? "#FFFFFF" : "#8A8A8A" },
                ]}
              >
                {seg}
              </Text>
            </Pressable>
          ))}
        </View>

        {segment === "Home" && (
          <>
            <Text style={styles.eyebrow}>CALORIE GOAL</Text>

            <View style={styles.topRow}>
              <CalorieRing pct={targets.caloriePct} />
              <View style={{ flex: 1, marginLeft: 16 }}>
                <Text style={styles.bigNumber}>
                  {targets.calories}
                  <Text style={styles.bigNumberUnit}> / {targets.calorieTarget} kcal</Text>
                </Text>
                <Text style={styles.remainingTxt}>
                  {targets.remainingCalories > 0
                    ? `Noch ${targets.remainingCalories} kcal übrig`
                    : "Tagesziel erreicht"}
                </Text>
              </View>
            </View>

            <View style={styles.macros}>
              <MacroRow label="Kohlenhydrate" grams={targets.carbs} target={targets.carbsTarget} color={FUEL_ACCENT.orange} />
              <MacroRow label="Fett" grams={targets.fat} target={targets.fatTarget} color={FUEL_ACCENT.purple} />
              <MacroRow label="Protein" grams={targets.protein} target={targets.proteinTarget} color={FUEL_ACCENT.green} />
            </View>

            {/* ── Scan CTA ── */}
            <Pressable
              onPress={openScan}
              onPressIn={tapFeedback}
              style={({ pressed }) => [styles.scanBtn, pressed && { opacity: 0.88 }]}
            >
              <Feather name="camera" size={18} color="#FFFFFF" />
              <Text style={styles.scanBtnTxt}>Scan Your Food</Text>
            </Pressable>

            {/* ── Today's Meals ── */}
            {todaysLogs.length > 0 && (
              <View style={styles.mealsSection}>
                <Text style={styles.mealsTitle}>Today's Meals</Text>
                {todaysLogs.map((log) => (
                  <View key={log.id} style={styles.mealRow}>
                    <Image
                      source={log.photoUris?.[0] ? { uri: log.photoUris[0] } : MEAL_IMG}
                      style={styles.mealThumb}
                    />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={styles.mealName} numberOfLines={1}>{log.name}</Text>
                      <Text style={styles.mealMeta}>{log.mealType} · {Math.round(log.calories)} kcal</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </>
        )}

        {segment === "Diary" && (
          <View>
            <View style={styles.diaryHeaderRow}>
              <Text style={styles.eyebrow}>HEUTE PROTOKOLLIERT</Text>
              <Text style={styles.diaryTotal}>
                {targets.calories} / {targets.calorieTarget} kcal
              </Text>
            </View>

            {diaryGroups.length === 0 ? (
              <EmptyState
                compact
                icon="book-open"
                title="Noch nichts geloggt"
                message="Scanne dein Essen oder füge eine Mahlzeit hinzu, um dein Tagebuch zu füllen."
                actionLabel="Essen scannen"
                onAction={openScan}
              />
            ) : (
              diaryGroups.map((group) => {
                const groupCals = group.logs.reduce((s, l) => s + l.calories, 0);
                return (
                  <View key={group.mealType} style={styles.diaryGroup}>
                    <View style={styles.diaryGroupHeader}>
                      <Text style={styles.diaryGroupTitle}>{group.mealType}</Text>
                      <Text style={styles.diaryGroupMeta}>{Math.round(groupCals)} kcal</Text>
                    </View>
                    {group.logs.map((log) => (
                      <View key={log.id} style={styles.mealRow}>
                        <Image
                          source={log.photoUris?.[0] ? { uri: log.photoUris[0] } : MEAL_IMG}
                          style={styles.mealThumb}
                        />
                        <View style={{ flex: 1, marginLeft: 12 }}>
                          <Text style={styles.mealName} numberOfLines={1}>{log.name}</Text>
                          <Text style={styles.mealMeta}>
                            {timeOfDay(log.at)} · {Math.round(log.calories)} kcal · {Math.round(log.protein)}g P
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                );
              })
            )}

            <Pressable
              onPress={openFullDiary}
              onPressIn={tapFeedback}
              style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.6 }]}
            >
              <Text style={styles.linkRowTxt}>Vollständiges Fuel-Tracking öffnen</Text>
              <Feather name="chevron-right" size={16} color="#8A8A8A" />
            </Pressable>
          </View>
        )}

        {segment === "Progress" && (
          <View>
            <Text style={styles.eyebrow}>LETZTE 7 TAGE</Text>

            {weekProgress.length === 0 ? (
              <EmptyState
                compact
                icon="trending-up"
                title="Noch kein Verlauf"
                message="Sobald erste Tage geloggt sind, erscheint hier dein Kalorien-Trend."
              />
            ) : (
              <>
                <View style={styles.progressSummaryRow}>
                  <View style={styles.progressSummaryCol}>
                    <Text style={styles.progressSummaryValue}>{weekAvgPct}%</Text>
                    <Text style={styles.progressSummaryLabel}>Ø Kalorienziel</Text>
                  </View>
                  <View style={styles.progressSummaryCol}>
                    <Text style={styles.progressSummaryValue}>{weekAvgProteinPct}%</Text>
                    <Text style={styles.progressSummaryLabel}>Ø Proteinziel</Text>
                  </View>
                </View>

                <View style={styles.chartRow}>
                  {weekProgress.map((d, i) => {
                    const barPct = Math.max(4, Math.min(100, d.pct));
                    const isToday = i === weekProgress.length - 1;
                    return (
                      <View key={d.date} style={styles.chartCol}>
                        <View style={styles.chartTrack}>
                          <View
                            style={[
                              styles.chartFill,
                              {
                                height: `${barPct}%`,
                                backgroundColor: isToday ? FUEL_ACCENT.green : FUEL_ACCENT.greenSoft,
                              },
                            ]}
                          />
                        </View>
                        <Text style={[styles.chartLabel, isToday && { color: "#111111" }]}>
                          {d.label}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </>
            )}

            <Pressable
              onPress={openFullHistory}
              onPressIn={tapFeedback}
              style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.6 }]}
            >
              <Text style={styles.linkRowTxt}>Fuel-Verlauf öffnen</Text>
              <Feather name="chevron-right" size={16} color="#8A8A8A" />
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
    marginBottom: 16,
  },
  cardShadow: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
  },
  header: {
    width: "100%",
    height: 120,
  },
  headerScrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 120,
    backgroundColor: "rgba(0,0,0,0.08)",
  },
  body: {
    padding: 18,
  },
  segmentRow: {
    flexDirection: "row",
    backgroundColor: "#F1F1F1",
    borderRadius: 999,
    padding: 3,
    marginBottom: 16,
    alignSelf: "flex-start",
  },
  segmentBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  segmentTxt: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
  },
  eyebrow: {
    fontFamily: "Inter_700Bold",
    fontSize: 11,
    letterSpacing: 1.2,
    color: "#8A8A8A",
    marginBottom: 10,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 18,
  },
  bigNumber: {
    fontFamily: "Inter_700Bold",
    fontSize: 24,
    color: "#111111",
  },
  bigNumberUnit: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: "#8A8A8A",
  },
  remainingTxt: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: "#8A8A8A",
    marginTop: 4,
  },
  macros: {
    marginBottom: 18,
  },
  scanBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: FUEL_ACCENT.orange,
    borderRadius: 16,
    paddingVertical: 14,
  },
  scanBtnTxt: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: "#FFFFFF",
  },
  mealsSection: {
    marginTop: 20,
  },
  mealsTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: "#111111",
    marginBottom: 10,
  },
  mealRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  mealThumb: {
    width: 46,
    height: 46,
    borderRadius: 12,
  },
  mealName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: "#111111",
  },
  mealMeta: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "#8A8A8A",
    marginTop: 2,
  },
  diaryHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  diaryTotal: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    color: "#111111",
    marginBottom: 10,
  },
  diaryGroup: {
    marginBottom: 16,
  },
  diaryGroupHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  diaryGroupTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    color: "#111111",
  },
  diaryGroupMeta: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    color: "#8A8A8A",
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 12,
    marginTop: 4,
  },
  linkRowTxt: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: "#8A8A8A",
  },
  progressSummaryRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 20,
  },
  progressSummaryCol: {
    flex: 1,
    backgroundColor: "#F7F7F7",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  progressSummaryValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    color: "#111111",
  },
  progressSummaryLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    color: "#8A8A8A",
    marginTop: 2,
  },
  chartRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    height: 120,
    marginBottom: 6,
  },
  chartCol: {
    flex: 1,
    alignItems: "center",
  },
  chartTrack: {
    width: 18,
    height: 96,
    borderRadius: 9,
    backgroundColor: "#F1F1F1",
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  chartFill: {
    width: "100%",
    borderRadius: 9,
  },
  chartLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "#8A8A8A",
    marginTop: 6,
  },
});
