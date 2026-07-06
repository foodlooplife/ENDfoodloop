import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useMemo, useRef, useState, useEffect } from "react";
import { donateSiriActivity } from "@/lib/siriIntents";
import { findNodeHandle, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Card, PrimaryButton, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { computeScore } from "@/lib/scoreEngine";

type ScaleKey =
  | "recovery"
  | "soreness"
  | "stress"
  | "mood"
  | "focus"
  | "energy"
  | "anxiety"
  | "sleepQuality";

type ScaleField = {
  key: ScaleKey;
  label: string;
  low: string;
  high: string;
  invert: boolean; // higher value = worse
  color: string;
};

export default function CheckinScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { focus: focusParam } = useLocalSearchParams<{ focus?: string }>();
  const { checkin, today, history, score, submitCheckin } = useFoodLoop();

  // Donate to Siri so it can proactively suggest this shortcut.
  useEffect(() => { void donateSiriActivity("StartCheckin"); }, []);

  // Deep-link focus (`focus=sleepQuality` from the Today quick actions): scroll
  // straight to that question and briefly highlight it, without touching order.
  const scrollRef = useRef<ScrollView>(null);
  const fieldRefs = useRef<Partial<Record<ScaleKey, View | null>>>({});
  const [highlighted, setHighlighted] = useState<ScaleKey | null>(null);
  useEffect(() => {
    const key = focusParam as ScaleKey | undefined;
    if (!key) return;
    const timer = setTimeout(() => {
      const node = fieldRefs.current[key];
      const scrollNode = scrollRef.current;
      if (!node || !scrollNode) return;
      node.measureLayout(
        findNodeHandle(scrollNode) as number,
        (_x, y) => scrollNode.scrollTo({ y: Math.max(0, y - 24), animated: true }),
        () => {},
      );
      setHighlighted(key);
    }, 260);
    return () => clearTimeout(timer);
  }, [focusParam]);

  // An "update" is in progress when a check-in already exists for today. The
  // previously-saved values are surfaced as a subtle "Vorher: N" diff per chip.
  const isUpdate = checkin != null && checkin.date === today.date;
  const prev = isUpdate ? checkin : null;

  const fields: ScaleField[] = useMemo(
    () => [
      { key: "recovery", label: "Wie erholt fühlst du dich?", low: "Erschöpft", high: "Top fit", invert: false, color: c.recover },
      { key: "sleepQuality", label: "Schlafqualität", low: "Schlecht", high: "Erholsam", invert: false, color: c.recover },
      { key: "energy", label: "Energielevel", low: "Leer", high: "Voller Energie", invert: false, color: c.fuel },
      { key: "stress", label: "Stresslevel", low: "Ruhig", high: "Sehr hoch", invert: true, color: c.mind },
      { key: "anxiety", label: "Angst & Unruhe", low: "Gelassen", high: "Sehr unruhig", invert: true, color: c.mind },
      { key: "mood", label: "Stimmung", low: "Gedrückt", high: "Sehr gut", invert: false, color: c.fuel },
      { key: "focus", label: "Fokus", low: "Zerstreut", high: "Glasklar", invert: false, color: c.blue },
      { key: "soreness", label: "Muskelkater", low: "Keiner", high: "Stark", invert: true, color: c.orange },
    ],
    [c],
  );

  // Seeded wearable metrics are continuous; snap them to the discrete 1–5 scale
  // so a chip is always pre-selected and only integer values are submitted.
  const toScale = (n: number) => Math.min(5, Math.max(1, Math.round(n)));
  const [values, setValues] = useState<Record<ScaleKey, number>>({
    recovery: toScale(checkin?.recovery ?? today.subjectiveRecovery),
    soreness: toScale(checkin?.soreness ?? today.soreness),
    stress: toScale(checkin?.stress ?? today.stress),
    mood: toScale(checkin?.mood ?? today.mood),
    focus: toScale(checkin?.focus ?? today.focus),
    // New dimensions have no wearable proxy — default to the neutral midpoint so
    // they leave the score untouched until the user actually picks a chip.
    energy: toScale(checkin?.energy ?? 3),
    anxiety: toScale(checkin?.anxiety ?? 3),
    sleepQuality: toScale(checkin?.sleepQuality ?? 3),
  });
  const [breathwork, setBreathwork] = useState(checkin?.breathwork ?? today.breathworkDone);
  const [breathInfoOpen, setBreathInfoOpen] = useState(false);

  // Live preview: what the deterministic score becomes with these inputs.
  const preview = useMemo(() => {
    const day = {
      ...today,
      subjectiveRecovery: values.recovery,
      soreness: values.soreness,
      stress: values.stress,
      mood: values.mood,
      focus: values.focus,
      energy: values.energy,
      anxiety: values.anxiety,
      sleepQuality: values.sleepQuality,
      breathworkDone: today.breathworkDone || breathwork,
    };
    return computeScore(day, history.slice(0, -1));
  }, [today, history, values, breathwork]);

  const delta = preview.total - score.total;

  const onSubmit = () => {
    submitCheckin({ ...values, breathwork });
    router.back();
  };

  const checkedInAt = prev
    ? new Date(prev.at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })
    : null;

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 120, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
          15-Sekunden-Check-in
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 6, lineHeight: 20 }}>
          Dein subjektives Empfinden fließt direkt in den Biological Score ein — er wird neu berechnet, nicht geschätzt.
        </Text>

        {/* Already-checked-in banner: one entry per day, this overwrites it. */}
        {isUpdate && checkedInAt ? (
          <View
            style={[
              styles.banner,
              { backgroundColor: c.surfaceSunken, borderColor: c.border },
            ]}
          >
            <Feather name="info" size={15} color={c.secondary} />
            <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 12.5, color: c.secondary, lineHeight: 18 }}>
              Bereits eingecheckt um {checkedInAt} Uhr – deine Änderungen überschreiben den heutigen Eintrag.
            </Text>
          </View>
        ) : null}

        {/* Live preview */}
        <Card style={{ marginTop: 18, flexDirection: "row", alignItems: "center", gap: 16 }}>
          <View style={[styles.previewRing, { borderColor: withAlpha(c.indigo, 0.18) }]}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 30, color: c.ink, fontVariant: ["tabular-nums"] }}>
              {preview.total}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
              Vorschau Score
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
              <Feather
                name={delta > 0 ? "arrow-up-right" : delta < 0 ? "arrow-down-right" : "minus"}
                size={15}
                color={delta > 0 ? c.green : delta < 0 ? c.red : c.tertiary}
              />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
                {delta === 0 ? "unverändert" : `${delta > 0 ? "+" : ""}${delta} ggü. aktuell (${score.total})`}
              </Text>
            </View>
          </View>
        </Card>

        {fields.map((f) => {
          const prevVal = prev ? prev[f.key] : undefined;
          const isHighlighted = highlighted === f.key;
          return (
            <View
              key={f.key}
              ref={(node) => { fieldRefs.current[f.key] = node; }}
              collapsable={false}
              style={[
                { marginTop: 22, borderRadius: 16 },
                isHighlighted
                  ? { backgroundColor: withAlpha(c.ink, 0.05), padding: 10, margin: -10, marginTop: 12 }
                  : null,
              ]}
              onTouchStart={() => isHighlighted && setHighlighted(null)}
            >
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>{f.label}</Text>
              <View style={styles.scaleRow}>
                {[1, 2, 3, 4, 5].map((n) => {
                  const active = values[f.key] === n;
                  const showPrev = prevVal != null && prevVal === n && prevVal !== values[f.key];
                  return (
                    <Pressable
                      key={n}
                      onPress={() => setValues((v) => ({ ...v, [f.key]: n }))}
                      style={[
                        styles.scaleChip,
                        {
                          backgroundColor: active ? f.color : c.surface,
                          borderColor: showPrev ? c.borderStrong : active ? f.color : c.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: "Inter_700Bold",
                          fontSize: 17,
                          color: active ? "#fff" : c.secondary,
                          fontVariant: ["tabular-nums"],
                        }}
                      >
                        {n}
                      </Text>
                      {showPrev ? (
                        <Text
                          style={{
                            fontFamily: "Inter_500Medium",
                            fontSize: 9,
                            color: c.tertiary,
                            marginTop: 2,
                          }}
                        >
                          Vorher
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.scaleLabels}>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>{f.low}</Text>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>{f.high}</Text>
              </View>
            </View>
          );
        })}

        {/* Breathwork toggle + info accordion (separate touch targets) */}
        <Card style={{ marginTop: 24 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Pressable
              onPress={() => setBreathwork((b) => !b)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: breathwork }}
              accessibilityLabel="Atemübung gemacht"
              style={{ flexDirection: "row", alignItems: "center", gap: 14, flex: 1 }}
            >
              <View style={[styles.statIcon, { backgroundColor: withAlpha(c.mind, 0.12) }]}>
                <Feather name="wind" size={18} color={c.mind} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                  Atemübung gemacht?
                </Text>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 2 }}>
                  Box-Breathing oder NSDR heute Morgen
                </Text>
              </View>
              <View
                style={[
                  styles.check,
                  { backgroundColor: breathwork ? c.green : "transparent", borderColor: breathwork ? c.green : c.borderStrong },
                ]}
              >
                {breathwork ? <Feather name="check" size={16} color="#fff" /> : null}
              </View>
            </Pressable>
            <Pressable
              onPress={() => setBreathInfoOpen((o) => !o)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={breathInfoOpen ? "Erklärung schließen" : "Erklärung anzeigen"}
              style={({ pressed }) => [styles.chevronBtn, pressed && { opacity: 0.6 }]}
            >
              <Feather name={breathInfoOpen ? "chevron-up" : "chevron-down"} size={20} color={c.tertiary} />
            </Pressable>
          </View>

          {breathInfoOpen ? (
            <View style={[styles.infoBody, { borderTopColor: c.border }]}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
                Box-Breathing (4-4-4-4)
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 4, lineHeight: 19 }}>
                4 Sekunden einatmen, 4 Sekunden halten, 4 Sekunden ausatmen, 4 Sekunden halten — über 4 bis 8 Runden.
                Die gleichmäßige Atmung senkt deine Herzfrequenz und aktiviert den Parasympathikus. Ideal bei akutem Stress.
              </Text>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink, marginTop: 14 }}>
                NSDR (Non-Sleep Deep Rest)
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 4, lineHeight: 19 }}>
                Geführte Tiefenentspannung im Liegen (10–20 Min), bei der du wach bleibst. Sie senkt Cortisol,
                füllt deine Dopaminspeicher auf und kann verpassten Schlaf teils ausgleichen — perfekt als Mittags-Reset.
              </Text>
            </View>
          ) : null}
        </Card>

        <View style={{ height: 28 }} />
        <PrimaryButton
          label={isUpdate ? "Check-in aktualisieren" : "Check-in speichern"}
          icon="check-circle"
          onPress={onSubmit}
          color={c.ink}
        />

        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 14, lineHeight: 16 }}>
          Wearable-Daten (HRV, Schlaf, Aktivität) kommen automatisch. Der Check-in ergänzt nur dein subjektives Empfinden.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  previewRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 16,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  scaleRow: { flexDirection: "row", gap: 10, marginTop: 12 },
  scaleChip: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  scaleLabels: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  statIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  check: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  chevronBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  infoBody: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
