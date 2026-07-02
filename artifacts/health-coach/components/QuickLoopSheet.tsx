import { Feather } from "@expo/vector-icons";
import React, { useEffect, useRef } from "react";
import {
  Dimensions,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurView } from "expo-blur";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";

const AnimatedBlurView = Animated.createAnimatedComponent(BlurView);

type ActionRow = {
  id: string;
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  route: string;
};

const ACTIONS: { group: string; rows: ActionRow[] }[] = [
  {
    group: "Top",
    rows: [
      { id: "coach", icon: "message-circle", label: "Mit Coach sprechen", route: "/(tabs)/coach" },
      { id: "checkin", icon: "edit-3", label: "Täglicher Check-in", route: "/checkin" },
    ],
  },
  {
    group: "Gesundheit",
    rows: [
      { id: "food", icon: "plus-circle", label: "Mahlzeit loggen", route: "/pillar/fuel?tab=track" },
      { id: "photo", icon: "camera", label: "Foto-Analyse", route: "/pillar/fuel?tab=track" },
      { id: "barcode", icon: "maximize", label: "Barcode scannen", route: "/pillar/fuel?tab=track" },
      { id: "water", icon: "droplet", label: "Wasser loggen", route: "/pillar/fuel?tab=track" },
      { id: "supplement", icon: "package", label: "Supplement loggen", route: "/pillar/fuel?tab=track" },
      { id: "workout", icon: "activity", label: "Training starten", route: "/pillar/move?tab=plan" },
      { id: "breathwork", icon: "wind", label: "Atemübung", route: "/breathwork" },
    ],
  },
  {
    group: "Lifestyle",
    rows: [
      { id: "weight", icon: "trending-up", label: "Gewicht eintragen", route: "/pillar/fuel?tab=track" },
      { id: "symptom", icon: "thermometer", label: "Symptome & Vorsorge", route: "/prevention" },
      { id: "sleep", icon: "moon", label: "Schlaf-Routine", route: "/pillar/recover?tab=plan" },
      { id: "digital", icon: "smartphone", label: "Digital Recovery Mode", route: "/recovery" },
      { id: "book", icon: "calendar", label: "Session buchen", route: "/(tabs)/discover" },
    ],
  },
];

interface Props {
  visible: boolean;
  onClose: () => void;
  onNavigate: (route: string) => void;
}

const WINDOW_HEIGHT = Dimensions.get("window").height;
// Cap sheet at 78 % of screen height so content is always reachable
const SHEET_MAX_CONTENT_HEIGHT = WINDOW_HEIGHT * 0.78;

export function QuickLoopSheet({ visible, onClose, onNavigate }: Props) {
  const c = useColors();
  const reduce = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { userSupplements, fuelIntakes, addFuelIntake, removeFuelIntake, today } = useFoodLoop();

  // Personal supplement quick chips (only when the user defined an own stack):
  // one tap logs the full daily dose without leaving the sheet; tapping again
  // removes today's entry. Date-gated via today.date = automatic daily reset.
  const todaysSupps = fuelIntakes.filter(
    (i) => i.date === today.date && i.kind === "supplement",
  );
  const suppAmount = userSupplements.length
    ? Math.round((1 / userSupplements.length) * 100) / 100
    : 1;

  const translateY = useSharedValue(600);
  const backdropOpacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      backdropOpacity.value = withTiming(1, { duration: reduce ? 140 : 240 });
      // Reduced motion: snap into place (no spring travel), backdrop just fades.
      translateY.value = reduce
        ? 0
        : withSpring(0, { damping: 22, stiffness: 260, mass: 1 });
    } else {
      backdropOpacity.value = withTiming(0, { duration: reduce ? 120 : 200 });
      translateY.value = reduce
        ? 600
        : withSpring(600, { damping: 28, stiffness: 320 });
    }
  }, [visible, translateY, backdropOpacity, reduce]);

  const close = () => {
    tapFeedback();
    backdropOpacity.value = withTiming(0, { duration: reduce ? 120 : 180 });
    if (reduce) {
      translateY.value = 500;
      setTimeout(onClose, 130);
      return;
    }
    translateY.value = withTiming(500, { duration: 220, easing: Easing.in(Easing.cubic) });
    setTimeout(onClose, 220);
  };

  // PanResponder is attached ONLY to the drag-handle area so it never
  // interferes with the ScrollView gesture inside the sheet.
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gs) => gs.dy > 4,
      onPanResponderMove: (_, gs) => {
        if (gs.dy > 0) {
          translateY.value = gs.dy;
          backdropOpacity.value = Math.max(0, 1 - gs.dy / 300);
        }
      },
      onPanResponderRelease: (_, gs) => {
        if (gs.dy > 100 || gs.vy > 0.5) {
          close();
        } else {
          translateY.value = withSpring(0, { damping: 22, stiffness: 260 });
          backdropOpacity.value = withTiming(1, { duration: 140 });
        }
      },
    }),
  ).current;

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={close}
    >
      <View style={StyleSheet.absoluteFill}>
        {/* Backdrop — blurred depth + subtle dark tint */}
        <AnimatedBlurView
          intensity={Platform.OS === "web" ? 0 : 28}
          tint="dark"
          style={[StyleSheet.absoluteFill, backdropStyle]}
        >
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.30)" }]}>
            <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityRole="button" accessibilityLabel="Quick Loop schließen" />
          </View>
        </AnimatedBlurView>

        {/* Sheet */}
        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: c.surface,
              maxHeight: SHEET_MAX_CONTENT_HEIGHT,
            },
            sheetStyle,
          ]}
        >
          {/* Drag handle — PanResponder lives here only */}
          <View {...panResponder.panHandlers} style={styles.handleArea}>
            <View style={[styles.handle, { backgroundColor: c.g6 }]} />
          </View>

          {/* Title row */}
          <View style={styles.titleRow}>
            <Text style={[styles.titleText, { color: c.ink }]}>Quick Loop</Text>
            <Pressable onPress={close} hitSlop={8} accessibilityRole="button" accessibilityLabel="Quick Loop schließen">
              <Feather name="x" size={22} color={c.tertiary} />
            </Pressable>
          </View>

          {/* Scrollable action list — all 12 actions always reachable */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            bounces={false}
            contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) }}
          >
            {ACTIONS.map((group) => (
              <View key={group.group}>
                <Text style={[styles.groupLabel, { color: c.tertiary }]}>
                  {group.group.toUpperCase()}
                </Text>
                {group.rows.map((item, idx) => (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      tapFeedback();
                      close();
                      setTimeout(() => onNavigate(item.route), 240);
                    }}
                    style={({ pressed }) => [
                      styles.actionRow,
                      {
                        borderTopWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
                        borderTopColor: c.border,
                      },
                      pressed && { backgroundColor: c.backgroundAlt },
                    ]}
                  >
                    <View style={[styles.actionIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
                      <Feather name={item.icon} size={18} color={c.ink} />
                    </View>
                    <Text style={[styles.actionLabel, { color: c.ink }]}>{item.label}</Text>
                    <Feather name="chevron-right" size={16} color={c.g6} />
                  </Pressable>
                ))}
                {group.group === "Gesundheit" && userSupplements.length ? (
                  <View style={styles.suppChipWrap}>
                    {userSupplements.map((s) => {
                      const entry = todaysSupps.find((i) => i.label === s.name);
                      const taken = Boolean(entry);
                      return (
                        <Pressable
                          key={s.id}
                          onPress={() => {
                            tapFeedback();
                            if (entry) removeFuelIntake(entry.id);
                            else addFuelIntake({ kind: "supplement", label: s.name, amount: suppAmount });
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`${s.name} ${taken ? "als nicht genommen markieren" : "als genommen loggen"}`}
                          style={({ pressed }) => [
                            styles.suppChip,
                            {
                              borderColor: taken ? c.ink : c.border,
                              backgroundColor: taken ? c.ink : withAlpha(c.ink, 0.04),
                            },
                            pressed && { opacity: 0.75 },
                          ]}
                        >
                          {taken ? <Feather name="check" size={13} color={c.primaryForeground} /> : null}
                          <Text
                            style={[styles.suppChipLabel, { color: taken ? c.primaryForeground : c.ink }]}
                            numberOfLines={1}
                          >
                            {s.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            ))}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

export function QuickLoopButton({ onPress }: { onPress: () => void }) {
  const c = useColors();
  const scale = useSharedValue(1);

  const pressIn = () => {
    tapFeedback();
    scale.value = withSpring(0.93, { damping: 15, stiffness: 300 });
  };
  const pressOut = () => {
    scale.value = withSpring(1, { damping: 12, stiffness: 260 });
  };

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[styles.fab, animStyle]}>
      <Pressable
        onPress={onPress}
        onPressIn={pressIn}
        onPressOut={pressOut}
        style={[styles.fabInner, { backgroundColor: c.ink }]}
      >
        <Feather name="plus" size={18} color={c.primaryForeground} />
        <Text style={[styles.fabLabel, { color: c.primaryForeground }]}>Quick Loop</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: -10 },
    elevation: 20,
    overflow: "hidden",
  },
  handleArea: {
    alignItems: "center",
    paddingTop: 12,
    paddingBottom: 4,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  titleText: {
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    letterSpacing: -0.3,
  },
  groupLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 6,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: 13,
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  actionLabel: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 15,
    letterSpacing: -0.1,
  },
  suppChipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 10,
  },
  suppChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: "100%",
  },
  suppChipLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    letterSpacing: -0.1,
  },
  fab: {
    position: "absolute",
    alignSelf: "center",
    left: 0,
    right: 0,
    alignItems: "center",
    bottom: Platform.OS === "ios" ? 102 : 82,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  fabInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 15,
    borderRadius: 999,
  },
  fabLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    letterSpacing: -0.1,
  },
});
