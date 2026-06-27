import { Feather } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import { withAlpha } from "./ui";

const AnimatedPath = Animated.createAnimatedComponent(Path);

const ROW_H = 66;
const NODE_X = 26;

type Node = {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  sub: string;
};

/**
 * Cinematic "Health Graph" pipeline: Quellen → Health Graph → Score → Coach →
 * Aktion → Feedback, with a flowing data stream along the spine and a feedback
 * loop arcing back to the top. Strictly monochrome, reduced-motion aware.
 */
export function HealthGraphConstellation({ scoreText }: { scoreText: string }) {
  const c = useColors();
  const reduce = useReducedMotion();

  const nodes: Node[] = [
    { icon: "watch", label: "Quellen", sub: "Wearables & Check-in" },
    { icon: "git-merge", label: "Health Graph", sub: "90-Tage-Verlauf" },
    { icon: "target", label: "Biological Score", sub: scoreText },
    { icon: "message-circle", label: "AI Coach", sub: "erklärt den Score" },
    { icon: "zap", label: "Aktion", sub: "Plan · Mobility · Fuel" },
    { icon: "refresh-cw", label: "Feedback", sub: "Graph lernt weiter" },
  ];

  const total = nodes.length;
  const svgHeight = ROW_H * total;
  const yFirst = ROW_H / 2;
  const yLast = ROW_H * (total - 1) + ROW_H / 2;

  const spinePath = `M ${NODE_X} ${yFirst} L ${NODE_X} ${yLast}`;
  const loopPath = `M ${NODE_X} ${yLast} C ${-18} ${yLast}, ${-18} ${yFirst}, ${NODE_X} ${yFirst}`;

  // Flowing dashes: offset animates one dash period for a continuous stream.
  const flow = useSharedValue(0);
  React.useEffect(() => {
    if (reduce) {
      cancelAnimation(flow);
      flow.value = 0;
      return;
    }
    flow.value = withRepeat(
      withTiming(1, { duration: 1600, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(flow);
  }, [reduce, flow]);

  const spineProps = useAnimatedProps(() => ({
    strokeDashoffset: 14 - flow.value * 14, // moves downward
  }));
  const loopProps = useAnimatedProps(() => ({
    strokeDashoffset: flow.value * 16, // moves upward along the loop
  }));

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink, marginBottom: 2 }}>
        Dein Health Graph
      </Text>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginBottom: 14 }}>
        So entsteht aus Daten eine tägliche Handlung — und der Kreis schließt sich.
      </Text>

      <View style={{ position: "relative" }}>
        <Svg
          width={60}
          height={svgHeight}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          {/* static base spine */}
          <Path d={spinePath} stroke={c.border} strokeWidth={2} fill="none" />
          {/* static base loop */}
          <Path d={loopPath} stroke={c.border} strokeWidth={1.5} fill="none" />
          {/* flowing stream */}
          <AnimatedPath
            d={spinePath}
            stroke={c.ink}
            strokeWidth={2}
            strokeLinecap="round"
            strokeDasharray="2 12"
            fill="none"
            animatedProps={spineProps}
          />
          <AnimatedPath
            d={loopPath}
            stroke={withAlpha(c.ink, 0.5)}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeDasharray="2 14"
            fill="none"
            animatedProps={loopProps}
          />
        </Svg>

        {nodes.map((n, i) => (
          <View key={n.label} style={[styles.row, { height: ROW_H }]}>
            <View style={styles.nodeCol}>
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor: i === 2 ? c.ink : c.surface,
                    borderColor: i === 2 ? c.ink : c.borderStrong,
                  },
                ]}
              >
                <Feather name={n.icon} size={16} color={i === 2 ? "#fff" : c.ink} />
              </View>
            </View>
            <View style={{ flex: 1, justifyContent: "center" }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
                {n.label}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 1 }}>
                {n.sub}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 16,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  nodeCol: {
    width: 52,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
  },
});
