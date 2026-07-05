import DateTimePicker from "@react-native-community/datetimepicker";
import React, { useState } from "react";
import { Modal, Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";

function parseTime(time: string): Date {
  const [h, m] = time.split(":");
  const d = new Date();
  d.setHours(parseInt(h ?? "8", 10), parseInt(m ?? "0", 10), 0, 0);
  return d;
}

function formatTime(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * Native minute-precise time picker (iOS/Android spinner) presented in a
 * bottom-sheet modal. Web has no native spinner, so callers should keep a
 * separate fallback (e.g. the existing Alert list) for `Platform.OS === "web"`
 * and never render this component there.
 *
 * Optional `automaticOption` renders a leading row (e.g. "Automatisch …")
 * above the spinner for reminder settings that support a derived/auto time.
 */
export function TimePickerModal({
  visible,
  title,
  initialTime,
  onClose,
  onConfirm,
  automaticOption,
}: {
  visible: boolean;
  title: string;
  initialTime: string;
  onClose: () => void;
  onConfirm: (time: string) => void;
  automaticOption?: { label: string; selected: boolean; onSelect: () => void };
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [pending, setPending] = useState<Date>(() => parseTime(initialTime));

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" }}
        onPress={onClose}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={{
            backgroundColor: c.background,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            paddingBottom: insets.bottom + 16,
          }}
        >
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, alignSelf: "center", marginTop: 10 }} />

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: 20,
              paddingTop: 14,
              paddingBottom: 6,
            }}
          >
            <Pressable onPress={onClose} hitSlop={8}>
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 15, color: c.tertiary }}>
                Abbrechen
              </Text>
            </Pressable>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink, letterSpacing: -0.3 }}>
              {title}
            </Text>
            <Pressable
              onPress={() => {
                tapFeedback();
                onConfirm(formatTime(pending));
              }}
              hitSlop={8}
            >
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink }}>
                Fertig
              </Text>
            </Pressable>
          </View>

          {automaticOption ? (
            <Pressable
              onPress={() => {
                tapFeedback();
                automaticOption.onSelect();
              }}
              style={({ pressed }) => [
                {
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingHorizontal: 20,
                  paddingVertical: 14,
                  marginHorizontal: 20,
                  marginTop: 4,
                  borderRadius: 14,
                  backgroundColor: c.surfaceSunken,
                },
                pressed && { opacity: 0.8 },
              ]}
            >
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.ink }}>
                {automaticOption.label}
              </Text>
              {automaticOption.selected ? (
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink }}>✓</Text>
              ) : null}
            </Pressable>
          ) : null}

          <View style={{ alignItems: "center", paddingVertical: 4 }}>
            <DateTimePicker
              value={pending}
              mode="time"
              display="spinner"
              is24Hour
              locale="de-DE"
              themeVariant="light"
              textColor={Platform.OS === "ios" ? c.ink : undefined}
              onChange={(_event, date) => {
                if (date) setPending(date);
              }}
              style={{ height: 190, width: "100%" }}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
