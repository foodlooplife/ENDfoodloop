/**
 * WidgetBoard — configurable, ordered grid of Today-screen widgets.
 *
 * Normal mode: widgets render in persisted order, with staggered FadeInUp entry.
 * Edit mode (activated via `editMode` prop + the "Bearbeiten" header button):
 *   - Each slot shows a drag-handle (≡) and a ×-close button.
 *   - Tap ↑ / ↓ arrows to reorder (reliable in a ScrollView context).
 *   - Hidden widget library appears at the bottom with + buttons to re-add.
 * Changes are propagated up via `onReorder` / `onToggle` → persisted in context.
 */
import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, FadeInUp, useReducedMotion } from "react-native-reanimated";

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

  const moveUp = (id: WidgetId) => {
    tapFeedback();
    const idx = allIds.indexOf(id);
    if (idx <= 0) return;
    const next = [...allIds];
    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
    onReorder(next);
  };

  const moveDown = (id: WidgetId) => {
    tapFeedback();
    const idx = allIds.indexOf(id);
    if (idx < 0 || idx >= allIds.length - 1) return;
    const next = [...allIds];
    [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
    onReorder(next);
  };

  if (editMode) {
    return (
      <Animated.View entering={reduce ? undefined : FadeInDown.duration(280)}>
        <View style={{ gap: 12 }}>
          {allIds.map((id) => {
            const isHidden = hiddenIds.includes(id);
            return (
              <Animated.View
                key={id}
                entering={reduce ? undefined : FadeInDown.duration(240)}
                style={[
                  s.editSlot,
                  {
                    backgroundColor: isHidden ? c.backgroundAlt : c.surface,
                    borderColor: isHidden ? c.border : c.borderStrong,
                  },
                ]}
              >
                {/* Drag handle icon */}
                <View style={[s.handle, { backgroundColor: withAlpha(c.ink, 0.05) }]}>
                  <Feather name="menu" size={16} color={c.secondary} />
                </View>

                {/* Widget label + icon */}
                <View style={[s.editIconWrap, { backgroundColor: withAlpha(c.ink, 0.05) }]}>
                  <Feather name={WIDGET_ICON[id]} size={15} color={isHidden ? c.tertiary : c.ink} />
                </View>
                <Text
                  style={[
                    s.editLabel,
                    { color: isHidden ? c.tertiary : c.ink },
                  ]}
                >
                  {WIDGET_LABEL[id]}
                </Text>

                {/* Up / down arrows */}
                <View style={s.arrowCol}>
                  <Pressable
                    onPress={() => moveUp(id)}
                    hitSlop={6}
                    style={({ pressed }) => [s.arrowBtn, pressed && { opacity: 0.5 }]}
                  >
                    <Feather name="chevron-up" size={16} color={c.secondary} />
                  </Pressable>
                  <Pressable
                    onPress={() => moveDown(id)}
                    hitSlop={6}
                    style={({ pressed }) => [s.arrowBtn, pressed && { opacity: 0.5 }]}
                  >
                    <Feather name="chevron-down" size={16} color={c.secondary} />
                  </Pressable>
                </View>

                {/* Show / hide toggle */}
                <Pressable
                  onPress={() => { tapFeedback(); onToggle(id); }}
                  hitSlop={8}
                  style={({ pressed }) => [
                    s.toggleBtn,
                    {
                      backgroundColor: isHidden
                        ? withAlpha(c.ink, 0.06)
                        : withAlpha(c.ink, 0.06),
                    },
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
            );
          })}
        </View>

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
  arrowCol: {
    flexDirection: "column",
    alignItems: "center",
    gap: 0,
  },
  arrowBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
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
