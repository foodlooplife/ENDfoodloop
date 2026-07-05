// Home-tab calorie/fuel card — the ONE sanctioned colorful exception on Home,
// scoped strictly to this component (pattern: components/StudioBookingCard.tsx
// with constants/connectAccent.ts). Score/macro logic is untouched: this only
// visualizes macroTargets() + foodLogs already computed elsewhere.
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { ProgressBar, tapFeedback, withAlpha } from "@/components/ui";
import { FUEL_ACCENT } from "@/constants/fuelAccent";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { macroTargets } from "@/lib/fuelPlanner";
import { FoodLog } from "@/lib/types";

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
  const { today, profile, foodLogs } = useFoodLoop();
  const [segment, setSegment] = React.useState<FuelSegment>("Home");

  const targets = React.useMemo(
    () => macroTargets(today, profile.primaryGoal ?? "balanced"),
    [today, profile.primaryGoal],
  );

  const todaysLogs: FoodLog[] = React.useMemo(
    () => foodLogs.filter((f) => f.date === today.date).slice(-4).reverse(),
    [foodLogs, today.date],
  );

  const openScan = () => {
    tapFeedback();
    router.push("/pillar/fuel?tab=track" as any);
  };

  const openDiary = () => {
    tapFeedback();
    router.push("/pillar/fuel?tab=track" as any);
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
                if (seg === "Diary") { openDiary(); return; }
                if (seg === "Progress") {
                  router.push("/pillar/fuel?tab=history" as any);
                  return;
                }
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
});
