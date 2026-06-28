import { Feather } from "@expo/vector-icons";
import React, { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";

const STAGES: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
}[] = [
  { icon: "activity", label: "Score-Trigger" },
  { icon: "shopping-bag", label: "Empfehlung" },
  { icon: "check-circle", label: "Nutzung" },
  { icon: "message-square", label: "Feedback" },
  { icon: "trending-up", label: "Score-Impact" },
];

function Pulse({ index, color }: { index: number; color: string }) {
  const reduce = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      v.value = 1;
      return;
    }
    v.value = withDelay(
      index * 420,
      withRepeat(
        withTiming(1, { duration: 2100, easing: Easing.inOut(Easing.ease) }),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(v);
  }, [index, v, reduce]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.35 + 0.65 * v.value,
    transform: [{ scale: 0.92 + 0.08 * v.value }],
  }));
  return (
    <Animated.View
      style={[
        styles.node,
        { backgroundColor: withAlpha(color, 0.1), borderColor: color },
        style,
      ]}
    >
      <Feather name={STAGES[index].icon} size={15} color={color} />
    </Animated.View>
  );
}

/** Subtle, reduced-motion-friendly viz of the Score-to-Cart feedback loop. */
export function LoopViz() {
  const c = useColors();
  return (
    <View>
      <View style={styles.flow}>
        {STAGES.map((s, i) => (
          <React.Fragment key={s.label}>
            <View style={styles.stage}>
              <Pulse index={i} color={c.ink} />
            </View>
            {i < STAGES.length - 1 ? (
              <View style={[styles.connector, { backgroundColor: c.border }]} />
            ) : null}
          </React.Fragment>
        ))}
      </View>
      <View style={styles.labels}>
        {STAGES.map((s) => (
          <Text
            key={s.label}
            style={[styles.label, { color: c.tertiary }]}
            numberOfLines={1}
          >
            {s.label}
          </Text>
        ))}
      </View>
      <View style={[styles.loopBack, { borderColor: c.border }]}>
        <Feather name="repeat" size={11} color={c.tertiary} />
        <Text style={[styles.loopTxt, { color: c.tertiary }]}>
          Impact fließt zurück in den Health Graph
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flow: { flexDirection: "row", alignItems: "center" },
  stage: { alignItems: "center" },
  node: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  connector: { flex: 1, height: StyleSheet.hairlineWidth, marginHorizontal: 2 },
  labels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  label: {
    fontFamily: "Inter_500Medium",
    fontSize: 9.5,
    flex: 1,
    textAlign: "center",
  },
  loopBack: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  loopTxt: { fontFamily: "Inter_500Medium", fontSize: 11 },
});
