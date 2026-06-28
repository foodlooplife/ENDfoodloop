import React from "react";
import { View } from "react-native";

import { OperatingPlan } from "@/components/OperatingPlan";
import type { DailyOperatingPlan } from "@/lib/dailyPlan";

export function DailyPlanWidget({
  plan,
  onNavigate,
}: {
  plan: DailyOperatingPlan;
  onNavigate: (r: string) => void;
}) {
  return (
    <View>
      <OperatingPlan plan={plan} onNavigate={onNavigate} />
    </View>
  );
}
