import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";

const OVERALL = [
  { v: 1, label: "Nicht gut", icon: "frown" as const },
  { v: 2, label: "Okay", icon: "meh" as const },
  { v: 3, label: "Gut", icon: "smile" as const },
  { v: 4, label: "Fantastisch", icon: "star" as const },
];
const INTENSITY = ["Zu sanft", "Genau richtig", "Zu intensiv"];
const BODY_AFTER = ["Energiegeladen", "Entspannt", "Ausgeglichen", "Müde", "Erschöpft"];
const POSITIVES = ["Trainer:in", "Atmosphäre", "Programm", "Ausstattung", "Pünktlichkeit"];
const IMPROVE = ["Trainer:in", "Atmosphäre", "Programm", "Ausstattung", "Lautstärke", "Sauberkeit"];

export default function RateScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const { bookings, rateSession } = useFoodLoop();

  const booking = useMemo(() => bookings.find((b) => b.id === bookingId), [bookings, bookingId]);

  const [overall, setOverall] = useState<number | null>(null);
  const [intensity, setIntensity] = useState<string | null>(null);
  const [body, setBody] = useState<string | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [groupHelped, setGroupHelped] = useState<boolean | null>(null);
  const [rebook, setRebook] = useState<boolean | null>(null);
  const [comment, setComment] = useState("");

  const topPad = Platform.OS === "web" ? 16 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  if (!booking) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <Text style={{ fontFamily: "Inter_500Medium", color: c.secondary }}>Buchung nicht gefunden.</Text>
        <Pressable onPress={() => router.back()} style={{ marginTop: 12 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", color: c.ink }}>Schließen</Text>
        </Pressable>
      </View>
    );
  }

  const positive = overall !== null && overall >= 3;
  const tagPool = positive ? POSITIVES : IMPROVE;
  const tagLabel = positive ? "Was war besonders gut?" : "Was können wir verbessern?";

  const toggleTag = (t: string) =>
    setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  const submit = () => {
    if (overall === null) return;
    tapFeedback();
    rateSession({
      bookingId: booking.id,
      partnerId: booking.partnerId,
      overall,
      intensity: intensity ?? undefined,
      bodyAfter: body ?? undefined,
      improvements: tags.length ? tags : undefined,
      groupHelped: groupHelped ?? undefined,
      rebook: rebook ?? undefined,
      comment: comment.trim() || undefined,
    });
    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 40, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.eyebrow, { color: c.tertiary }]}>BEWERTUNG</Text>
            <Text style={[styles.title, { color: c.ink }]}>{booking.sessionTitle}</Text>
            <Text style={[styles.sub, { color: c.secondary }]}>{booking.partner}</Text>
          </View>
          <Pressable onPress={() => router.back()} hitSlop={10}>
            <Feather name="x" size={24} color={c.tertiary} />
          </Pressable>
        </View>

        {/* Overall */}
        <Text style={[styles.q, { color: c.ink }]}>Wie war deine Session?</Text>
        <View style={styles.overallRow}>
          {OVERALL.map((o) => {
            const on = overall === o.v;
            return (
              <Pressable
                key={o.v}
                onPress={() => {
                  tapFeedback();
                  setOverall(o.v);
                }}
                style={[
                  styles.overallItem,
                  { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.border },
                ]}
              >
                <Feather name={o.icon} size={22} color={on ? "#fff" : c.secondary} />
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11.5, color: on ? "#fff" : c.secondary, marginTop: 6, textAlign: "center" }}>
                  {o.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Adaptive sections appear once overall is chosen */}
        {overall !== null ? (
          <View style={{ marginTop: 8 }}>
            <Section label="Wie war die Intensität?" c={c}>
              <Chips options={INTENSITY} selected={intensity ? [intensity] : []} onToggle={(t) => setIntensity(intensity === t ? null : t)} c={c} />
            </Section>

            <Section label="Wie fühlst du dich danach?" c={c}>
              <Chips options={BODY_AFTER} selected={body ? [body] : []} onToggle={(t) => setBody(body === t ? null : t)} c={c} />
            </Section>

            <Section label="Hat dir das Gruppen-/Setting-Erlebnis geholfen?" c={c}>
              <YesNo value={groupHelped} onChange={setGroupHelped} c={c} />
            </Section>

            <Section label="Würdest du wieder hier buchen?" c={c}>
              <YesNo value={rebook} onChange={setRebook} c={c} />
            </Section>

            <Section label={tagLabel} c={c}>
              <Chips options={tagPool} selected={tags} onToggle={toggleTag} c={c} />
            </Section>

            <Text style={[styles.loopNote, { color: c.tertiary }]}>
              Dein Feedback verbessert deine nächsten Connect-Empfehlungen.
            </Text>

            <Section label="Kommentar (optional)" c={c}>
              <TextInput
                value={comment}
                onChangeText={setComment}
                placeholder="Erzähl uns mehr…"
                placeholderTextColor={c.tertiary}
                multiline
                style={[styles.input, { backgroundColor: c.surface, borderColor: c.border, color: c.ink }]}
              />
            </Section>
          </View>
        ) : null}

        <Pressable
          onPress={submit}
          disabled={overall === null}
          style={[styles.cta, { backgroundColor: overall === null ? c.surfaceSunken : c.ink }]}
        >
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: overall === null ? c.tertiary : "#fff" }}>
            Bewertung senden
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function Section({ label, c, children }: { label: string; c: ReturnType<typeof useColors>; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 22 }}>
      <Text style={[styles.q, { color: c.ink }]}>{label}</Text>
      {children}
    </View>
  );
}

function Chips({
  options,
  selected,
  onToggle,
  c,
}: {
  options: string[];
  selected: string[];
  onToggle: (t: string) => void;
  c: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.chipWrap}>
      {options.map((o) => {
        const on = selected.includes(o);
        return (
          <Pressable
            key={o}
            onPress={() => {
              tapFeedback();
              onToggle(o);
            }}
            style={[styles.chip, { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.border }]}
          >
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: on ? "#fff" : c.secondary }}>{o}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function YesNo({
  value,
  onChange,
  c,
}: {
  value: boolean | null;
  onChange: (v: boolean) => void;
  c: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.chipWrap}>
      {(
        [
          [true, "Ja", "check"],
          [false, "Nein", "x"],
        ] as [boolean, string, "check" | "x"][]
      ).map(([v, label, icon]) => {
        const on = value === v;
        return (
          <Pressable
            key={label}
            onPress={() => {
              tapFeedback();
              onChange(v);
            }}
            style={[
              styles.yesNo,
              { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.border },
            ]}
          >
            <Feather name={icon} size={15} color={on ? "#fff" : c.secondary} />
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13.5, color: on ? "#fff" : c.secondary }}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  loopNote: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17, marginTop: 18 },
  yesNo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  headerRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 8 },
  eyebrow: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.1 },
  title: { fontFamily: "Inter_700Bold", fontSize: 24, letterSpacing: -0.4, marginTop: 6 },
  sub: { fontFamily: "Inter_400Regular", fontSize: 14, marginTop: 3 },

  q: { fontFamily: "Inter_600SemiBold", fontSize: 16, marginBottom: 12 },
  overallRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  overallItem: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    minHeight: 90,
    textAlignVertical: "top",
  },
  cta: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 16,
    marginTop: 30,
  },
});
