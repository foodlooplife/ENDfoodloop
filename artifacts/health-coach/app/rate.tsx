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
  { v: 1, label: "Nicht gut", emoji: "😞" },
  { v: 2, label: "Okay", emoji: "😐" },
  { v: 3, label: "Gut", emoji: "😊" },
  { v: 4, label: "Fantastisch", emoji: "🤩" },
] as const;

const INTENSITY_OPTIONS = [
  "Sehr leicht",
  "Leicht",
  "Moderat",
  "Intensiv",
  "Sehr intensiv",
] as const;

const IMPROVE_CHIPS = [
  "Trainer",
  "Atmosphäre",
  "Uhrzeit",
  "Dauer",
  "Niveau",
  "Location",
  "Preis-Leistung",
] as const;

const BODY_AFTER = [
  { v: "Nicht gut", sub: "Schmerzen oder Unwohlsein", emoji: "😣" },
  { v: "Müde", sub: "Normal – gehört dazu", emoji: "😴" },
  { v: "Ausgepowert", sub: "Positiv erschöpft", emoji: "💪" },
  { v: "Energiegeladen", sub: "Hätte noch mehr geschafft", emoji: "⚡" },
] as const;

export default function RateScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const { bookings, rateSession } = useFoodLoop();

  const booking = useMemo(() => bookings.find((b) => b.id === bookingId), [bookings, bookingId]);

  const [overall, setOverall] = useState<number | null>(null);
  const [intensity, setIntensity] = useState<string | null>(null);
  const [improveChips, setImproveChips] = useState<string[]>([]);
  const [bodyAfter, setBodyAfter] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const topPad = Platform.OS === "web" ? 16 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  const showImprove = overall !== null && overall <= 2;

  const toggleImprove = (chip: string) => {
    setImproveChips((prev) => {
      if (prev.includes(chip)) return prev.filter((x) => x !== chip);
      if (prev.length >= 2) return prev;
      return [...prev, chip];
    });
  };

  const submit = () => {
    if (overall === null) return;
    tapFeedback();
    rateSession({
      bookingId: booking!.id,
      partnerId: booking!.partnerId,
      overall,
      intensity: intensity ?? undefined,
      bodyAfter: bodyAfter ?? undefined,
      improvements: improveChips.length ? improveChips : undefined,
      comment: comment.trim() || undefined,
    });
    setSubmitted(true);
    // Brief delay so the user sees "Bewertet ✓" before navigating back
    setTimeout(() => router.back(), 900);
  };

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

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 40, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.eyebrow, { color: c.tertiary }]}>BEWERTUNG</Text>
            <Text style={[styles.title, { color: c.ink }]}>{booking.sessionTitle}</Text>
            <Text style={[styles.sub, { color: c.secondary }]}>{booking.partner}</Text>
          </View>
          <Pressable onPress={() => router.back()} hitSlop={10} style={[styles.skipBtn, { borderColor: c.border }]}>
            <Text style={[styles.skipTxt, { color: c.secondary }]}>Überspringen</Text>
          </Pressable>
        </View>

        {/* Q1: Overall */}
        <Text style={[styles.q, { color: c.ink }]}>Wie war deine Session?</Text>
        <View style={styles.overallRow}>
          {OVERALL.map((o) => {
            const on = overall === o.v;
            return (
              <Pressable
                key={o.v}
                onPress={() => { tapFeedback(); setOverall(o.v); if (o.v >= 3) setImproveChips([]); }}
                style={[styles.overallTile, { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.border }]}
              >
                <Text style={styles.overallEmoji}>{o.emoji}</Text>
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11.5, color: on ? "#fff" : c.secondary, marginTop: 6, textAlign: "center" }}>
                  {o.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Q2 adaptive: Verbesserungen */}
        {showImprove ? (
          <View style={{ marginTop: 24 }}>
            <Text style={[styles.qSm, { color: c.tertiary }]}>WAS HÄTTE BESSER SEIN KÖNNEN?</Text>
            <Text style={[styles.qSubNote, { color: c.tertiary }]}>Bis zu 2 auswählen</Text>
            <View style={styles.chipWrap}>
              {IMPROVE_CHIPS.map((chip) => {
                const on = improveChips.includes(chip);
                const disabled = !on && improveChips.length >= 2;
                return (
                  <Pressable
                    key={chip}
                    onPress={() => { if (!disabled) { tapFeedback(); toggleImprove(chip); } }}
                    style={[styles.chip, { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.border, opacity: disabled ? 0.4 : 1 }]}
                  >
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: on ? "#fff" : c.secondary }}>{chip}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Q3: Intensität (single-choice) */}
        {overall !== null ? (
          <View style={{ marginTop: 24 }}>
            <Text style={[styles.q, { color: c.ink }]}>Wie intensiv war die Session?</Text>
            <View style={styles.intensityRow}>
              {INTENSITY_OPTIONS.map((opt) => {
                const on = intensity === opt;
                return (
                  <Pressable
                    key={opt}
                    onPress={() => { tapFeedback(); setIntensity(on ? null : opt); }}
                    style={[styles.intensityBtn, { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.border }]}
                  >
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: on ? "#fff" : c.secondary }}>{opt}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Q4: Wie geht's dir? */}
        {overall !== null ? (
          <View style={{ marginTop: 24 }}>
            <Text style={[styles.q, { color: c.ink }]}>Wie geht's dir nach der Session?</Text>
            <View style={{ gap: 10 }}>
              {BODY_AFTER.map((opt) => {
                const on = bodyAfter === opt.v;
                return (
                  <Pressable
                    key={opt.v}
                    onPress={() => { tapFeedback(); setBodyAfter(on ? null : opt.v); }}
                    style={[styles.bodyRow, { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.border }]}
                  >
                    <Text style={styles.bodyEmoji}>{opt.emoji}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: on ? "#fff" : c.ink }}>{opt.v}</Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12.5, color: on ? "rgba(255,255,255,0.75)" : c.tertiary, marginTop: 2 }}>{opt.sub}</Text>
                    </View>
                    {on ? <Feather name="check" size={16} color="#fff" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Optional comment */}
        {overall !== null ? (
          <View style={{ marginTop: 24 }}>
            <Text style={[styles.q, { color: c.ink }]}>Kommentar (optional)</Text>
            <TextInput
              value={comment}
              onChangeText={setComment}
              placeholder="Erzähl uns mehr…"
              placeholderTextColor={c.tertiary}
              multiline
              style={[styles.commentInput, { backgroundColor: c.surface, borderColor: c.border, color: c.ink }]}
            />
            <Text style={[styles.feedbackNote, { color: c.tertiary }]}>
              Dein Feedback verbessert deine nächsten Connect-Empfehlungen.
            </Text>
          </View>
        ) : null}

        {/* Submit */}
        <Pressable
          onPress={submit}
          disabled={overall === null || submitted}
          style={[styles.cta, { backgroundColor: overall === null || submitted ? c.surfaceSunken : c.ink, marginTop: 30 }]}
        >
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: overall === null || submitted ? c.tertiary : "#fff" }}>
            {submitted ? "Bewertet ✓" : "Bewertung absenden"}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 24 },
  eyebrow: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.1 },
  title: { fontFamily: "Inter_700Bold", fontSize: 24, letterSpacing: -0.4, marginTop: 6 },
  sub: { fontFamily: "Inter_400Regular", fontSize: 14, marginTop: 3 },
  skipBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, alignSelf: "flex-start" },
  skipTxt: { fontFamily: "Inter_500Medium", fontSize: 13 },

  q: { fontFamily: "Inter_600SemiBold", fontSize: 16, marginBottom: 14 },
  qSm: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1 },
  qSubNote: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 3, marginBottom: 12 },

  overallRow: { flexDirection: "row", gap: 8 },
  overallTile: { flex: 1, alignItems: "center", paddingVertical: 18, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  overallEmoji: { fontSize: 26 },

  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },

  intensityRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  intensityBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },

  bodyRow: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  bodyEmoji: { fontSize: 24, width: 32, textAlign: "center" },

  commentInput: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontFamily: "Inter_400Regular", fontSize: 15, minHeight: 90, textAlignVertical: "top" },
  feedbackNote: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17, marginTop: 10 },

  cta: { alignItems: "center", justifyContent: "center", paddingVertical: 16, borderRadius: 16 },
});
