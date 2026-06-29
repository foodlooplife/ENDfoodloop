/**
 * WidgetBoard — configurable, ordered grid of Today-screen widgets.
 *
 * Normal mode: widgets render in persisted order, with staggered FadeInUp entry.
 * Edit mode (activated via `editMode` prop + the "Anpassen" header button):
 *   - Each slot shows a drag-handle (≡) and an eye toggle.
 *   - Long-press (≥200 ms) the drag handle then drag to reorder.
 *   - Release snaps to the nearest slot; order persists via onReorder.
 *   - Hidden widget library appears at the bottom with + buttons to re-add.
 */
import { Feather } from "@expo/vector-icons";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import React, { useCallback, useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  FadeInDown,
  FadeInUp,
  runOnJS,
  SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import type { WidgetId } from "@/lib/types";

const WIDGET_LABEL: Record<WidgetId, string> = {
  nba:         "Die eine Aktion",
  pillars:     "Pillars",
  coach:       "AI Coach",
  timeline:    "Tagesablauf",
  trend:       "Score-Verlauf",
  dailyplan:   "Tagesplan",
  rewards:     "Rewards",
  healthgraph: "Gesundheitsgraph",
};

const WIDGET_ICON: Record<WidgetId, React.ComponentProps<typeof Feather>["name"]> = {
  nba:         "zap",
  pillars:     "grid",
  coach:       "message-circle",
  timeline:    "clock",
  trend:       "trending-up",
  dailyplan:   "list",
  rewards:     "star",
  healthgraph: "git-merge",
};

const GAP = 12;

interface WidgetBoardProps {
  /** Ordered list of visible widget ids (already filtered from config). */
  visibleIds: WidgetId[];
  /** Full ordered list including hidden. */
  allIds: WidgetId[];
  /** Which ids are hidden. */
  hiddenIds: WidgetId[];
  editMode: boolean;
  /** Render a widget by id — provided by the parent screen. */
  renderWidget: (id: WidgetId, index: number) => React.ReactNode;
  onReorder: (ids: WidgetId[]) => void;
  onToggle: (id: WidgetId) => void;
}

export function WidgetBoard({
  visibleIds,
  allIds,
  hiddenIds,
  editMode,
  renderWidget,
  onReorder,
  onToggle,
}: WidgetBoardProps) {
  const c = useColors();
  const reduce = useReducedMotion();

  if (editMode) {
    return (
      <Animated.View entering={reduce ? undefined : FadeInDown.duration(280)}>
        <DraggableList
          allIds={allIds}
          hiddenIds={hiddenIds}
          onReorder={onReorder}
          onToggle={onToggle}
          reduce={!!reduce}
        />

        {/* Hidden library at the bottom (quick-add) */}
        {hiddenIds.length > 0 ? (
          <View style={[s.libraryBox, { borderColor: c.border }]}>
            <Text style={[s.libraryTitle, { color: c.tertiary }]}>AUSGEBLENDETE WIDGETS</Text>
            {hiddenIds.map((id) => (
              <Pressable
                key={id}
                onPress={() => { tapFeedback(); onToggle(id); }}
                style={({ pressed }) => [
                  s.libraryRow,
                  { borderColor: c.border },
                  pressed && { backgroundColor: c.backgroundAlt },
                ]}
              >
                <View style={[s.editIconWrap, { backgroundColor: withAlpha(c.ink, 0.05) }]}>
                  <Feather name={WIDGET_ICON[id]} size={15} color={c.secondary} />
                </View>
                <Text style={[s.libraryLabel, { color: c.secondary }]}>{WIDGET_LABEL[id]}</Text>
                <Feather name="plus-circle" size={18} color={c.ink} />
              </Pressable>
            ))}
          </View>
        ) : null}
      </Animated.View>
    );
  }

  // Normal mode: render visible widgets with staggered FadeInUp
  return (
    <View style={{ gap: 22 }}>
      {visibleIds.map((id, i) => (
        <Animated.View
          key={id}
          entering={reduce ? undefined : FadeInUp.delay(i * 12).duration(460)}
        >
          {renderWidget(id, i)}
        </Animated.View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Worklet helper — compute top-of-each-slot positions then find nearest slot
//
// fromIdx  : original index of the dragged item
// dy       : translationY from the Pan gesture (relative to gesture start)
// hs       : array of measured item heights (one per slot)
// gap      : the vertical gap between slots
//
// Returns the target index (clamped to [0, n-1]) of the slot whose center is
// closest to the current center of the dragged item.
// ---------------------------------------------------------------------------
function getTargetIndex(fromIdx: number, dy: number, hs: number[], gap: number): number {
  "worklet";
  // 1. Build the absolute top Y of every slot (from the list top).
  const tops: number[] = [];
  let acc = 0;
  for (let i = 0; i < hs.length; i++) {
    tops.push(acc);
    acc += (hs[i] ?? 58) + gap;
  }

  // 2. Absolute center of the dragged item at its current visual position.
  //    tops[fromIdx] = where the item starts; dy = how far it has moved.
  const fromH = hs[fromIdx] ?? 58;
  const draggedCenter = (tops[fromIdx] ?? 0) + dy + fromH / 2;

  // 3. Find the slot whose center is closest.
  let best = fromIdx;
  let bestDist = Infinity;
  for (let i = 0; i < hs.length; i++) {
    const slotCenter = (tops[i] ?? 0) + (hs[i] ?? 58) / 2;
    const dist = Math.abs(draggedCenter - slotCenter);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return Math.max(0, Math.min(hs.length - 1, best));
}

// ---------------------------------------------------------------------------
// DraggableList — self-contained drag-to-reorder list for edit mode
// ---------------------------------------------------------------------------

interface DraggableListProps {
  allIds: WidgetId[];
  hiddenIds: WidgetId[];
  onReorder: (ids: WidgetId[]) => void;
  onToggle: (id: WidgetId) => void;
  reduce: boolean;
}

function DraggableList({ allIds, hiddenIds, onReorder, onToggle, reduce }: DraggableListProps) {
  const c = useColors();

  // Shared values written on the UI thread and read in worklets
  const activeIndex = useSharedValue(-1);  // index being dragged, -1 = none
  const dragY       = useSharedValue(0);   // pan translationY while dragging

  // Item heights measured via onLayout — kept in a ref AND a shared value so
  // both JS and worklets can read the latest values.
  const heightsRef = useRef<number[]>(allIds.map(() => 58));
  const heights    = useSharedValue<number[]>(allIds.map(() => 58));

  // Sync length when allIds changes (hide/show changes item count)
  React.useEffect(() => {
    const next = allIds.map((_, i) => heightsRef.current[i] ?? 58);
    heightsRef.current = next;
    heights.value = next;
  }, [allIds.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleLayout = useCallback((index: number, h: number) => {
    heightsRef.current[index] = h;
    heights.value = [...heightsRef.current];
  }, [heights]);

  // Called from worklet via runOnJS when the gesture ends
  const commitReorder = useCallback((fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    const next = [...allIds];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    tapFeedback();
    onReorder(next);
  }, [allIds, onReorder]);

  return (
    <View style={{ gap: GAP }}>
      {allIds.map((id, index) => {
        const isHidden = hiddenIds.includes(id);
        return (
          <DraggableRow
            key={id}
            id={id}
            index={index}
            total={allIds.length}
            isHidden={isHidden}
            activeIndex={activeIndex}
            dragY={dragY}
            heights={heights}
            reduce={reduce}
            onLayout={(h) => handleLayout(index, h)}
            onToggle={onToggle}
            commitReorder={commitReorder}
          />
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// DraggableRow — a single draggable edit-mode slot
// ---------------------------------------------------------------------------

interface DraggableRowProps {
  id: WidgetId;
  index: number;
  total: number;
  isHidden: boolean;
  activeIndex: SharedValue<number>;
  dragY: SharedValue<number>;
  heights: SharedValue<number[]>;
  reduce: boolean;
  onLayout: (h: number) => void;
  onToggle: (id: WidgetId) => void;
  commitReorder: (from: number, to: number) => void;
}

function DraggableRow({
  id,
  index,
  total,
  isHidden,
  activeIndex,
  dragY,
  heights,
  reduce,
  onLayout,
  onToggle,
  commitReorder,
}: DraggableRowProps) {
  const c = useColors();

  // Long-press activates the drag; pan moves the item.
  // We deliberately do NOT set activeIndex in pan.onStart so that small
  // accidental finger movement before the long-press fires does nothing.
  const longPress = Gesture.LongPress()
    .minDuration(200)
    .onStart(() => {
      "worklet";
      activeIndex.value = index;
      dragY.value = 0;
    });

  const pan = Gesture.Pan()
    .minDistance(4)
    .onUpdate((e) => {
      "worklet";
      // Only move the item if this row's long-press has already fired
      if (activeIndex.value !== index) return;
      dragY.value = e.translationY;
    })
    .onEnd(() => {
      "worklet";
      if (activeIndex.value !== index) return;
      const target = getTargetIndex(index, dragY.value, heights.value, GAP);
      const from = activeIndex.value;
      activeIndex.value = -1;
      dragY.value = withTiming(0, { duration: 120 });
      runOnJS(commitReorder)(from, target);
    })
    .onFinalize(() => {
      "worklet";
      // Reset on cancel / interrupted gesture
      if (activeIndex.value === index) {
        activeIndex.value = -1;
        dragY.value = withTiming(0, { duration: 80 });
      }
    });

  // Long-press and pan run simultaneously so the pan can track from the first
  // touch point without needing a second finger-down event.
  const composed = Gesture.Simultaneous(longPress, pan);

  // --- Animated styles ---

  // The dragged row lifts and follows the finger
  const rowAnimStyle = useAnimatedStyle(() => {
    if (activeIndex.value !== index) return {};
    const ty = reduce ? 0 : dragY.value;
    return {
      zIndex: 99,
      transform: [
        { translateY: ty },
        { scale: withSpring(1.03, { damping: 14, stiffness: 200 }) },
      ],
      opacity: 0.92,
      shadowColor: "#000",
      shadowOpacity: 0.18,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 8,
    };
  });

  // Neighbour rows shift to show where the dragged item will land
  const neighborAnimStyle = useAnimatedStyle(() => {
    const ai = activeIndex.value;
    if (ai < 0 || ai === index) return { transform: [{ translateY: 0 }] };

    const target = getTargetIndex(ai, dragY.value, heights.value, GAP);
    const movedH = (heights.value[ai] ?? 58) + GAP;

    let shift = 0;
    if (ai < target && index > ai && index <= target) {
      // Dragged item moving down — rows in the gap slide up
      shift = -movedH;
    } else if (ai > target && index < ai && index >= target) {
      // Dragged item moving up — rows in the gap slide down
      shift = movedH;
    }

    return {
      transform: [
        {
          translateY: reduce
            ? shift
            : withSpring(shift, { damping: 20, stiffness: 220 }),
        },
      ],
    };
  });

  // Handle dims when inactive, brightens + scales on activation
  const handleAnimStyle = useAnimatedStyle(() => {
    const isActive = activeIndex.value === index;
    return {
      opacity: withTiming(isActive ? 1 : 0.55, { duration: 150 }),
      transform: [{ scale: withTiming(isActive ? 1.15 : 1, { duration: 150 }) }],
    };
  });

  return (
    <Animated.View
      style={[rowAnimStyle, neighborAnimStyle]}
      onLayout={(e) => onLayout(e.nativeEvent.layout.height)}
    >
      <Animated.View
        entering={reduce ? undefined : FadeInDown.duration(240)}
        style={[
          s.editSlot,
          {
            backgroundColor: isHidden ? c.backgroundAlt : c.surface,
            borderColor: isHidden ? c.border : c.borderStrong,
          },
        ]}
      >
        {/* Drag handle — gesture target */}
        <GestureDetector gesture={composed}>
          <Animated.View
            style={[
              s.handle,
              handleAnimStyle,
              { backgroundColor: withAlpha(c.ink, 0.05) },
            ]}
          >
            <Feather name="menu" size={16} color={c.secondary} />
          </Animated.View>
        </GestureDetector>

        {/* Widget label + icon */}
        <View style={[s.editIconWrap, { backgroundColor: withAlpha(c.ink, 0.05) }]}>
          <Feather name={WIDGET_ICON[id]} size={15} color={isHidden ? c.tertiary : c.ink} />
        </View>
        <Text style={[s.editLabel, { color: isHidden ? c.tertiary : c.ink }]}>
          {WIDGET_LABEL[id]}
        </Text>

        {/* Show / hide toggle */}
        <Pressable
          onPress={() => { tapFeedback(); onToggle(id); }}
          hitSlop={8}
          style={({ pressed }) => [
            s.toggleBtn,
            { backgroundColor: withAlpha(c.ink, 0.06) },
            pressed && { opacity: 0.6 },
          ]}
        >
          <Feather
            name={isHidden ? "eye-off" : "eye"}
            size={15}
            color={isHidden ? c.tertiary : c.ink}
          />
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  editSlot: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  handle: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  editIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  editLabel: {
    flex: 1,
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    letterSpacing: -0.1,
  },
  toggleBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  libraryBox: {
    marginTop: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 18,
    gap: 10,
  },
  libraryTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 1.3,
    marginBottom: 4,
  },
  libraryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  libraryLabel: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 14,
  },
});
