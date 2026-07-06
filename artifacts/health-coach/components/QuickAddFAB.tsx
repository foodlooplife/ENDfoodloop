import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useRef } from "react";
import {
  Modal,
  PanResponder,
  Platform,
  Pressable,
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

import { tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";

type SheetAction = {
  id: string;
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  sublabel?: string;
  route?: string;
  onTap?: () => void;
};

function QuickAddSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const { addFuelIntake, removeFuelIntake, fuelIntakes, userSupplements, today } = useFoodLoop();

  // Personal supplement quick chips: one tap = full daily dose logged (toggle
  // off removes today's entry again). Date-gated via today.date, so the taken
  // state resets automatically on day rollover.
  const todaysSupps = fuelIntakes.filter(
    (i) => i.date === today.date && i.kind === "supplement",
  );
  const suppAmount = userSupplements.length
    ? Math.round((1 / userSupplements.length) * 100) / 100
    : 1;

  const translateY = useSharedValue(500);
  const backdropOpacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      backdropOpacity.value = withTiming(1, { duration: reduce ? 120 : 200 });
      translateY.value = reduce
        ? 0
        : withSpring(0, { damping: 22, stiffness: 260 });
    } else {
      backdropOpacity.value = withTiming(0, { duration: 150 });
      translateY.value = reduce
        ? 500
        : withTiming(500, { duration: 200, easing: Easing.in(Easing.cubic) });
    }
  }, [visible, reduce, translateY, backdropOpacity]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdropOpacity.value }));

  const close = () => {
    tapFeedback();
    backdropOpacity.value = withTiming(0, { duration: 150 });
    translateY.value = withTiming(500, { duration: 200, easing: Easing.in(Easing.cubic) });
    setTimeout(onClose, 200);
  };

  const navigate = (route: string) => {
    close();
    setTimeout(() => router.push(route as any), 220);
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gs) => gs.dy > 4,
      onPanResponderMove: (_, gs) => {
        if (gs.dy > 0) {
          translateY.value = gs.dy;
          backdropOpacity.value = Math.max(0, 1 - gs.dy / 250);
        }
      },
      onPanResponderRelease: (_, gs) => {
        if (gs.dy > 80 || gs.vy > 0.5) {
          close();
        } else {
          translateY.value = withSpring(0, { damping: 22, stiffness: 260 });
          backdropOpacity.value = withTiming(1, { duration: 120 });
        }
      },
    }),
  ).current;

  const ACTIONS: SheetAction[] = [
    {
      id: "meal",
      icon: "plus-circle",
      label: "Mahlzeit loggen",
      sublabel: "Fuel",
      route: "/pillar/fuel?tab=track",
    },
    {
      id: "workout",
      icon: "activity",
      label: "Training starten",
      sublabel: "Move",
      route: "/pillar/move?tab=plan",
    },
    {
      id: "checkin",
      icon: "edit-3",
      label: "Check-in",
      sublabel: "Score aktualisieren",
      route: "/checkin",
    },
    {
      id: "coach",
      icon: "message-circle",
      label: "Coach fragen",
      sublabel: "AI-Antwort",
      route: "/coach?intent=ask",
    },
    {
      id: "connect",
      icon: "users",
      label: "Connect öffnen",
      sublabel: "Community & Freunde",
      route: "/discover?sub=friends",
    },
    {
      id: "water",
      icon: "droplet",
      label: "Wasser trinken",
      sublabel: "+250 ml",
      onTap: () => {
        addFuelIntake({ kind: "hydration", label: "Wasser", amount: 0.25 });
        close();
      },
    },
    {
      id: "sleep",
      icon: "moon",
      label: "Schlafnotiz",
      sublabel: "Recover",
      route: "/checkin",
    },
  ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={close}
    >
      <View style={StyleSheet.absoluteFill}>
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.38)" }, backdropStyle]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={close} />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            { backgroundColor: c.surface, paddingBottom: Math.max(insets.bottom, 20) },
            sheetStyle,
          ]}
        >
          <View {...panResponder.panHandlers} style={styles.handleArea}>
            <View style={[styles.handle, { backgroundColor: c.g6 }]} />
          </View>

          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: c.ink }]}>Hinzufügen</Text>
            <Pressable onPress={close} hitSlop={10}>
              <Feather name="x" size={20} color={c.tertiary} />
            </Pressable>
          </View>

          <View style={styles.actionGrid}>
            {ACTIONS.map((action) => (
              <Pressable
                key={action.id}
                onPress={() => {
                  tapFeedback();
                  if (action.onTap) {
                    action.onTap();
                  } else if (action.route) {
                    navigate(action.route);
                  }
                }}
                style={({ pressed }) => [
                  styles.actionCell,
                  { backgroundColor: c.surfaceSunken, borderColor: c.border },
                  pressed && { opacity: 0.75 },
                ]}
              >
                <View style={[styles.actionIconWrap, { backgroundColor: c.ink }]}>
                  <Feather name={action.icon} size={18} color="#fff" />
                </View>
                <Text style={[styles.actionLabel, { color: c.ink }]} numberOfLines={1}>
                  {action.label}
                </Text>
                {action.sublabel ? (
                  <Text style={[styles.actionSub, { color: c.tertiary }]} numberOfLines={1}>
                    {action.sublabel}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </View>

          {userSupplements.length ? (
            <View style={styles.suppSection}>
              <Text style={[styles.suppTitle, { color: c.tertiary }]}>Supplemente heute</Text>
              <View style={styles.suppChipRow}>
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
                          backgroundColor: taken ? c.ink : c.surfaceSunken,
                        },
                        pressed && { opacity: 0.75 },
                      ]}
                    >
                      {taken ? <Feather name="check" size={13} color="#fff" /> : null}
                      <Text
                        style={[styles.suppChipLabel, { color: taken ? "#fff" : c.ink }]}
                        numberOfLines={1}
                      >
                        {s.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

export function QuickAddFAB() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [open, setOpen] = React.useState(false);
  const scale = useSharedValue(1);

  const fabBottom = insets.bottom + (Platform.OS === "web" ? 90 : 86);

  const pressIn = () => {
    tapFeedback();
    if (!reduce) scale.value = withSpring(0.9, { damping: 15, stiffness: 350 });
  };
  const pressOut = () => {
    if (!reduce) scale.value = withSpring(1, { damping: 12, stiffness: 260 });
  };

  const fabStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <>
      <Animated.View
        style={[
          styles.fab,
          { bottom: fabBottom, right: 20 },
          fabStyle,
        ]}
        pointerEvents="box-none"
      >
        <Pressable
          onPress={() => setOpen(true)}
          onPressIn={pressIn}
          onPressOut={pressOut}
          style={[styles.fabBtn, { backgroundColor: c.ink }]}
          accessibilityRole="button"
          accessibilityLabel="Hinzufügen"
        >
          <Feather name="plus" size={24} color="#fff" />
        </Pressable>
      </Animated.View>

      <QuickAddSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    zIndex: 100,
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 14,
  },
  fabBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  sheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: -6 },
    elevation: 18,
    overflow: "hidden",
  },
  handleArea: { alignItems: "center", paddingTop: 12, paddingBottom: 4 },
  handle: { width: 36, height: 4, borderRadius: 2 },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  sheetTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    letterSpacing: -0.3,
  },
  actionGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 16,
    gap: 10,
    paddingTop: 4,
    paddingBottom: 8,
  },
  actionCell: {
    width: "30%",
    flex: 1,
    minWidth: 90,
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 8,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  actionIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  actionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12.5,
    textAlign: "center",
    letterSpacing: -0.1,
  },
  actionSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    textAlign: "center",
  },
  suppSection: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 8,
  },
  suppTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  suppChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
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
});
