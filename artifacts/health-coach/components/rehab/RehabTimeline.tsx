import { Feather } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import type { CurrentPhase } from "@/lib/rehabEngine";

const SHORT_LABELS = ["Schutz", "Mobilität", "Kraft", "RtS", "Return"];

const NODE = 24;
const N = 5;

/**
 * Horizontal phase timeline: five connected nodes representing the rehab
 * protocol phases (Schutz → Mobilität → Kraft → RtS → Return).
 *
 * - Completed nodes: filled black with a check mark.
 * - Active node: filled black with a white inner dot.
 * - Future nodes: outlined, faded.
 * - The connecting line fills black up to (and including) the current node.
 */
export function RehabTimeline({ cur }: { cur: CurrentPhase }) {
  const c = useColors();

  return (
    <View>
      {/* Node row with connecting lines as background strips */}
      <View style={styles.row}>
        {/* Background line spanning all nodes */}
        <View
          style={[
            styles.lineBase,
            { backgroundColor: c.surfaceSunken, left: `${100 / N / 2}%`, right: `${100 / N / 2}%` },
          ]}
        />
        {/* Progress line up to and including the current node */}
        {cur.index > 0 && (
          <View
            style={[
              styles.lineBase,
              {
                backgroundColor: c.ink,
                left: `${100 / N / 2}%`,
                width: `${cur.index * (100 / N)}%`,
              },
            ]}
          />
        )}

        {/* Nodes */}
        {cur.phases.map((phase, i) => {
          const done = i < cur.index;
          const active = i === cur.index;
          return (
            <View key={phase.key} style={styles.slot}>
              {/* Circle */}
              <View
                style={[
                  styles.node,
                  {
                    backgroundColor: done || active ? c.ink : c.background,
                    borderColor: done || active ? c.ink : c.borderStrong,
                    opacity: i > cur.index ? 0.45 : 1,
                  },
                ]}
              >
                {done ? (
                  <Feather name="check" size={11} color="#fff" />
                ) : active ? (
                  <View style={styles.innerDot} />
                ) : null}
              </View>

              {/* Label */}
              <Text
                style={[
                  styles.label,
                  {
                    fontFamily: active ? "Inter_600SemiBold" : "Inter_400Regular",
                    color: active ? c.ink : i < cur.index ? c.secondary : c.tertiary,
                    opacity: i > cur.index ? 0.55 : 1,
                  },
                ]}
                numberOfLines={1}
              >
                {SHORT_LABELS[i]}
              </Text>

              {active ? (
                <Text style={[styles.badge, { color: c.tertiary }]}>aktuell</Text>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    position: "relative",
    paddingBottom: 4,
  },
  lineBase: {
    position: "absolute",
    top: NODE / 2 - 1,
    height: 2,
  },
  slot: {
    flex: 1,
    alignItems: "center",
    zIndex: 1,
  },
  node: {
    width: NODE,
    height: NODE,
    borderRadius: NODE / 2,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  innerDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: "#fff",
  },
  label: {
    fontSize: 10,
    textAlign: "center",
    marginTop: 6,
    paddingHorizontal: 2,
  },
  badge: {
    fontFamily: "Inter_500Medium",
    fontSize: 9,
    textAlign: "center",
    marginTop: 1,
    letterSpacing: 0.2,
  },
});
