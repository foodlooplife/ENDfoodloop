import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { Card, tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import {
  addEventToCalendar,
  calendarOutcomeMessage,
  isScheduleCalendarable,
  parseScheduleWindow,
} from "@/lib/calendar";

type Row = { id: string; time?: string; icon: string; label: string; route: string };

export function TimelineWidget({
  rows,
  onNavigate,
}: {
  rows: Row[];
  onNavigate: (r: string) => void;
}) {
  const c = useColors();
  const [calStatus, setCalStatus] = useState<Record<string, "working" | "done" | "error">>({});

  const addRowToCalendar = async (row: { id: string; time?: string; label: string }) => {
    if (calStatus[row.id] === "working" || calStatus[row.id] === "done") return;
    const win = parseScheduleWindow(row.time);
    if (!win) return;
    tapFeedback();
    setCalStatus((s) => ({ ...s, [row.id]: "working" }));
    const ev = { title: row.label, start: win.start, durationMin: win.durationMin, notes: "FoodLoop Tagesablauf" };
    const outcome = await addEventToCalendar(ev);
    setCalStatus((s) => ({ ...s, [row.id]: outcome.ok ? "done" : "error" }));
    const m = calendarOutcomeMessage(outcome, ev.title);
    if (Platform.OS !== "web" || !outcome.ok) Alert.alert(m.title, m.body);
  };

  return (
    <Card style={{ padding: 0, overflow: "hidden" }}>
      <Text style={[s.title, { color: c.ink }]}>Tagesablauf</Text>
      {rows.map((row, i) => {
        const calendarable = isScheduleCalendarable(row.time);
        const done = calStatus[row.id] === "done";
        return (
          <Pressable
            key={row.id}
            onPress={() => onNavigate(row.route)}
            onPressIn={tapFeedback}
            style={({ pressed }) => [
              s.row,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
              pressed && { backgroundColor: c.backgroundAlt },
            ]}
          >
            <Text style={[s.time, { color: c.g5 }]} numberOfLines={1}>{row.time ?? "—"}</Text>
            <View style={[s.icon, { backgroundColor: "rgba(0,0,0,0.05)" }]}>
              <Feather name={row.icon as React.ComponentProps<typeof Feather>["name"]} size={14} color={c.ink} />
            </View>
            <Text style={[s.label, { color: c.ink }]} numberOfLines={1}>{row.label}</Text>
            {calendarable ? (
              <Pressable
                onPress={() => addRowToCalendar(row)}
                hitSlop={10}
                style={[s.calBtn, { borderColor: done ? c.ink : c.border }]}
              >
                <Feather name={done ? "check" : "calendar"} size={13} color={c.ink} />
              </Pressable>
            ) : null}
            <Feather name="chevron-right" size={14} color={c.g6} />
          </Pressable>
        );
      })}
    </Card>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: "Inter_700Bold", fontSize: 16, letterSpacing: -0.2, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  time: { fontFamily: "Inter_600SemiBold", fontSize: 12, width: 68, letterSpacing: -0.1 },
  icon: { width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  label: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 14, letterSpacing: -0.1 },
  calBtn: { width: 30, height: 30, borderRadius: 9, borderWidth: StyleSheet.hairlineWidth, alignItems: "center", justifyContent: "center" },
});
