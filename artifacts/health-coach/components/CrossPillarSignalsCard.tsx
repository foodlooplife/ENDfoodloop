// Cross-pillar signals — makes the deterministic cross-pillar rulebook
// (score.crossPillarSignals) VISIBLE on the Today screen. Each signal links two
// or more pillars that no single-pillar view would connect (e.g. late meals ->
// poor sleep). Strictly monochrome: no color tokens, only the grayscale palette.

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { CrossPillarSignal } from "@workspace/score-engine";

import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";
import { Card } from "@/components/ui";

export function CrossPillarSignalsCard({
  signals,
}: {
  signals: CrossPillarSignal[];
}) {
  const c = useColors();
  if (!signals.length) return null;

  return (
    <Card style={{ marginBottom: 12 }}>
      <View style={styles.header}>
        <Text style={[styles.eyebrow, { color: c.tertiary }]}>
          SÄULEN-VERBINDUNGEN
        </Text>
        <Text style={[styles.count, { color: c.secondary }]}>
          {signals.length}
        </Text>
      </View>

      {signals.map((sig, idx) => (
        <View key={sig.id}>
          {idx > 0 ? (
            <View style={[styles.divider, { backgroundColor: c.border }]} />
          ) : null}
          <View style={styles.chips}>
            {sig.pillarsAffected.map((p) => (
              <View
                key={p}
                style={[styles.chip, { backgroundColor: c.surfaceSunken }]}
              >
                <Text style={[styles.chipText, { color: c.secondary }]}>
                  {PILLAR_META[p]?.label ?? p}
                </Text>
              </View>
            ))}
          </View>
          <Text style={[styles.observation, { color: c.ink }]}>
            {sig.observation}
          </Text>
          <Text style={[styles.hypothesis, { color: c.secondary }]}>
            {sig.hypothesis}
          </Text>
          <View style={[styles.recRow, { borderTopColor: c.border }]}>
            <Text style={[styles.recLabel, { color: c.tertiary }]}>
              EMPFEHLUNG
            </Text>
            <Text style={[styles.recText, { color: c.ink }]}>
              {sig.recommendation}
            </Text>
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
  },
  count: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 14,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 8,
  },
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  chipText: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    letterSpacing: 0.3,
  },
  observation: {
    fontFamily: "Inter_500Medium",
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 4,
  },
  hypothesis: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 19,
  },
  recRow: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  recLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 1,
    marginBottom: 3,
  },
  recText: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    lineHeight: 20,
  },
});
