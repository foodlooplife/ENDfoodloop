import React from "react";
import { View } from "react-native";

import { Card } from "@/components/ui";
import { ScoreTrend } from "@/components/ScoreTrend";

type Point = { date: string; total: number };

export function TrendWidget({ life, bio }: { life?: Point[]; bio?: Point[] }) {
  return (
    <Card style={{ padding: 0 }}>
      <View style={{ padding: 18 }}>
        <ScoreTrend life={life} bio={bio} />
      </View>
    </Card>
  );
}
