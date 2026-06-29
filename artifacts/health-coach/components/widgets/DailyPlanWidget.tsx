import React from "react";
import { View } from "react-native";

import { OperatingPlan } from "@/components/OperatingPlan";
import type { DailyOperatingPlan } from "@/lib/dailyPlan";

export function DailyPlanWidget({
  plan,
  onNavigate,
  onPurchasedRowPress,
}: {
  plan: DailyOperatingPlan;
  onNavigate: (r: string) => void;
  onPurchasedRowPress?: (productId: string) => void;
}) {
  return (
    <View>
      <OperatingPlan
        plan={plan}
        onNavigate={onNavigate}
        onPurchasedRowPress={onPurchasedRowPress}
      />
    </View>
  );
}
