import { Feather } from "@expo/vector-icons";
import React from "react";
import { Text, View } from "react-native";

import { HealthGraphConstellation } from "@/components/HealthGraphConstellation";
import { Card, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";

export function HealthGraphWidget({ scoreText }: { scoreText: string }) {
  const c = useColors();
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 }}>
        <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: withAlpha(c.ink, 0.06), alignItems: "center", justifyContent: "center" }}>
          <Feather name="trending-up" size={18} color={c.ink} />
        </View>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink, flex: 1 }}>
          Dein Gesundheitsgraph lernt
        </Text>
      </View>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 19, marginBottom: 6 }}>
        Jeder Check-in, jedes Training und jede Mahlzeit verbessert den Score von morgen.
      </Text>
      <HealthGraphConstellation scoreText={scoreText} />
    </Card>
  );
}
