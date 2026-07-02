import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Card, PrimaryButton, tapFeedback, withAlpha } from "@/components/ui";
import { ScoreConnectionBadge } from "@/components/ScoreConnectionBadge";
import { CoreNavBar } from "@/components/CoreNavBar";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { buildTravelPlan, TravelPlan } from "@/lib/pillarEngines";
import { Trip } from "@/lib/types";

const CITY_PRESETS: { name: string; offset: number }[] = [
  { name: "London", offset: -1 },
  { name: "New York", offset: -6 },
  { name: "Los Angeles", offset: -9 },
  { name: "Dubai", offset: 3 },
  { name: "Singapur", offset: 7 },
  { name: "Tokio", offset: 8 },
];

function addDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

export default function TravelScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { trip, travelActive, today, history, score, setTrip, clearTrip, toggleTravelActive } =
    useFoodLoop();

  const [destination, setDestination] = useState(trip?.destination ?? "");
  const [offset, setOffset] = useState<number>(trip?.tzOffsetHours ?? 0);
  const [departureDate, setDepartureDate] = useState<string>(trip?.departureDate ?? today.date);

  const dateChips: { label: string; date: string }[] = useMemo(
    () => [
      { label: "Heute", date: today.date },
      { label: "Morgen", date: addDays(today.date, 1) },
      { label: "In 2 Tagen", date: addDays(today.date, 2) },
      { label: "In 3 Tagen", date: addDays(today.date, 3) },
      { label: "In 1 Woche", date: addDays(today.date, 7) },
    ],
    [today.date],
  );

  const recoverScore = score.pillars.recover.score;

  // Live deterministic preview of the plan for the current draft.
  const previewPlan: TravelPlan = useMemo(() => {
    const draft: Trip = {
      id: trip?.id ?? "draft",
      destination: destination.trim() || "Zielort",
      tzOffsetHours: offset,
      departureDate,
      createdAt: trip?.createdAt ?? Date.now(),
    };
    return buildTravelPlan(draft, today, history, recoverScore);
  }, [destination, offset, departureDate, today, history, recoverScore, trip]);

  const dirty =
    !trip ||
    trip.destination !== destination.trim() ||
    trip.tzOffsetHours !== offset ||
    trip.departureDate !== departureDate;

  const onSave = () => {
    setTrip({
      destination: destination.trim() || "Zielort",
      tzOffsetHours: offset,
      departureDate,
    });
    tapFeedback();
  };

  const onRemove = () => {
    clearTrip();
    setDestination("");
    setOffset(0);
    setDepartureDate(today.date);
    tapFeedback();
  };

  const stepOffset = (delta: number) => {
    setOffset((o) => Math.max(-12, Math.min(14, o + delta)));
    tapFeedback();
  };

  const offsetLabel = offset === 0 ? "±0 h" : `${offset > 0 ? "+" : "−"}${Math.abs(offset)} h`;

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 140, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={[styles.headerIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
            <Feather name="navigation" size={20} color={c.ink} />
          </View>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
            Travel Mode
          </Text>
        </View>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 8, lineHeight: 20 }}>
          Plane eine Reise und FoodLoop passt deinen Tagesplan deterministisch an Zeitverschiebung und Jetlag an — Schlaf,
          Licht, Koffein, Mahlzeiten, Hydration, Erholung und Bewegung.
        </Text>

        <View style={{ marginTop: 14 }}>
          <ScoreConnectionBadge pillar="recover" text="Jetlag-Anpassung wirkt auf deine Recover-Säule" />
        </View>

        {/* Destination */}
        <Text style={styles.sectionLabel(c)}>Zielort</Text>
        <Card style={{ padding: 0 }}>
          <TextInput
            value={destination}
            onChangeText={setDestination}
            placeholder="z. B. New York"
            placeholderTextColor={c.tertiary}
            style={{
              fontFamily: "Inter_500Medium",
              fontSize: 16,
              color: c.ink,
              paddingHorizontal: 16,
              paddingVertical: 16,
            }}
          />
        </Card>

        {/* City presets */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
          {CITY_PRESETS.map((city) => {
            const active = destination.trim() === city.name && offset === city.offset;
            return (
              <Pressable
                key={city.name}
                onPress={() => {
                  setDestination(city.name);
                  setOffset(city.offset);
                  tapFeedback();
                }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? c.ink : c.surface,
                    borderColor: active ? c.ink : c.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontFamily: "Inter_500Medium",
                    fontSize: 13,
                    color: active ? "#fff" : c.secondary,
                  }}
                >
                  {city.name} {city.offset > 0 ? `+${city.offset}` : city.offset}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Offset stepper */}
        <Text style={styles.sectionLabel(c)}>Zeitverschiebung zum Heimatort</Text>
        <Card style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable
            onPress={() => stepOffset(-1)}
            style={[styles.stepBtn, { borderColor: c.border }]}
            accessibilityRole="button"
            accessibilityLabel="Zeitverschiebung verringern"
          >
            <Feather name="minus" size={20} color={c.ink} />
          </Pressable>
          <View style={{ alignItems: "center" }}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 30, color: c.ink, fontVariant: ["tabular-nums"] }}>
              {offsetLabel}
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
              {offset > 0 ? "ostwärts (Uhr vor)" : offset < 0 ? "westwärts (Uhr zurück)" : "gleiche Zeitzone"}
            </Text>
          </View>
          <Pressable
            onPress={() => stepOffset(1)}
            style={[styles.stepBtn, { borderColor: c.border }]}
            accessibilityRole="button"
            accessibilityLabel="Zeitverschiebung erhöhen"
          >
            <Feather name="plus" size={20} color={c.ink} />
          </Pressable>
        </Card>

        {/* Departure date */}
        <Text style={styles.sectionLabel(c)}>Abreise</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {dateChips.map((chip) => {
            const active = departureDate === chip.date;
            return (
              <Pressable
                key={chip.label}
                onPress={() => {
                  setDepartureDate(chip.date);
                  tapFeedback();
                }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? c.ink : c.surface,
                    borderColor: active ? c.ink : c.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontFamily: "Inter_500Medium",
                    fontSize: 13,
                    color: active ? "#fff" : c.secondary,
                  }}
                >
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Plan preview */}
        <Text style={styles.sectionLabel(c)}>Dein angepasster Plan</Text>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <View style={{ backgroundColor: c.ink, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: "#fff" }}>
                {previewPlan.directionLabel}
              </Text>
            </View>
            <View style={{ backgroundColor: withAlpha(c.ink, 0.06), borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: c.secondary }}>
                Jetlag {previewPlan.severity}
              </Text>
            </View>
            <View style={{ backgroundColor: withAlpha(c.ink, 0.06), borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: c.secondary }}>
                ~{previewPlan.adjustDays} Tag{previewPlan.adjustDays === 1 ? "" : "e"} Anpassung
              </Text>
            </View>
          </View>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.ink, marginTop: 12, lineHeight: 20 }}>
            {previewPlan.summary}
          </Text>

          <View style={{ marginTop: 14, gap: 12 }}>
            {previewPlan.adjustments.map((a, i) => (
              <View
                key={a.id}
                style={{
                  flexDirection: "row",
                  gap: 12,
                  paddingTop: i === 0 ? 0 : 12,
                  borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth,
                  borderTopColor: c.border,
                }}
              >
                <View style={[styles.adjIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
                  <Feather name={a.icon as React.ComponentProps<typeof Feather>["name"]} size={16} color={c.ink} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>{a.title}</Text>
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 2, lineHeight: 19 }}>
                    {a.detail}
                  </Text>
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 4, lineHeight: 17, fontStyle: "italic" }}>
                    {a.why}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </Card>

        {/* Safety note */}
        <Card style={{ marginTop: 12, flexDirection: "row", gap: 10, backgroundColor: c.surfaceSunken }}>
          <Feather name="info" size={16} color={c.secondary} />
          <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, lineHeight: 18 }}>
            {previewPlan.safetyNote}
          </Text>
        </Card>

        {/* Day-by-day adaptation timeline */}
        {previewPlan.adjustDays > 0 ? (
          <>
            <Text style={[styles.sectionLabel(c), { marginTop: 28 }]}>
              Tag-für-Tag-Plan ({previewPlan.adjustDays + 1} Tage)
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginBottom: 12, lineHeight: 18 }}>
              Wie sich deine Anpassung von Abreisetag bis zur vollständigen Adaptation entwickelt.
            </Text>
            {Array.from({ length: previewPlan.adjustDays + 1 }, (_, i) => i).map((dayIdx) => {
              const draft: import("@/lib/types").Trip = {
                id: trip?.id ?? "draft",
                destination: destination.trim() || "Zielort",
                tzOffsetHours: offset,
                departureDate,
                createdAt: trip?.createdAt ?? Date.now(),
              };
              const dayPlan = buildTravelPlan(draft, today, history, recoverScore, dayIdx);
              const label = dayPlan.dayLabel ?? `Tag ${dayIdx}`;
              const isLast = dayIdx === previewPlan.adjustDays;
              return (
                <View key={dayIdx} style={{ flexDirection: "row", gap: 12, marginBottom: 12 }}>
                  {/* Timeline spine */}
                  <View style={{ alignItems: "center", width: 28 }}>
                    <View style={[
                      styles.timelineDot,
                      {
                        backgroundColor: isLast ? c.ink : c.surface,
                        borderColor: c.ink,
                      },
                    ]}>
                      <Text style={{
                        fontFamily: "Inter_700Bold",
                        fontSize: 10,
                        color: isLast ? "#fff" : c.ink,
                      }}>
                        {dayIdx}
                      </Text>
                    </View>
                    {!isLast ? (
                      <View style={{ flex: 1, width: 1, backgroundColor: withAlpha(c.ink, 0.12), marginTop: 4 }} />
                    ) : null}
                  </View>
                  {/* Card */}
                  <View style={[styles.dayCard, { backgroundColor: c.surface, borderColor: c.border, flex: 1 }]}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
                      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink }}>
                        {label}
                      </Text>
                      {isLast ? (
                        <View style={{ backgroundColor: c.ink, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 10, color: "#fff" }}>
                            Angepasst
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary, lineHeight: 18, marginBottom: 10 }}>
                      {dayPlan.summary}
                    </Text>
                    {dayPlan.adjustments.slice(0, 3).map((a, ai) => (
                      <View
                        key={a.id}
                        style={{
                          flexDirection: "row",
                          alignItems: "flex-start",
                          gap: 8,
                          paddingTop: ai === 0 ? 0 : 8,
                          borderTopWidth: ai === 0 ? 0 : StyleSheet.hairlineWidth,
                          borderTopColor: c.border,
                        }}
                      >
                        <Feather name={a.icon as React.ComponentProps<typeof Feather>["name"]} size={13} color={c.secondary} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>
                            {a.title}
                          </Text>
                          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, lineHeight: 17, marginTop: 1 }}>
                            {a.detail}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                </View>
              );
            })}
          </>
        ) : null}

        {/* Active toggle (only when a trip is saved) */}
        {trip ? (
          <Card style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>Travel Mode aktiv</Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 2, lineHeight: 18 }}>
                Zeigt die Reise-Anpassungen auf deinem Today-Screen.
              </Text>
            </View>
            <Switch
              value={travelActive}
              onValueChange={(v) => {
                toggleTravelActive(v);
                tapFeedback();
              }}
              trackColor={{ false: c.border, true: c.ink }}
              thumbColor="#fff"
            />
          </Card>
        ) : null}

        {/* Actions */}
        <View style={{ marginTop: 18, gap: 12 }}>
          <PrimaryButton
            label={trip ? (dirty ? "Reise aktualisieren" : "Reise gespeichert") : "Reise speichern & aktivieren"}
            icon="check"
            onPress={onSave}
          />
          {trip ? (
            <Pressable onPress={onRemove} style={({ pressed }) => [styles.removeBtn, { borderColor: c.border }, pressed && { opacity: 0.7 }]}>
              <Feather name="trash-2" size={16} color={c.secondary} />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.secondary }}>Reise entfernen</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={{ marginTop: 22 }}>
          <CoreNavBar />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = {
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  sectionLabel: (c: ReturnType<typeof useColors>) => ({
    fontFamily: "Inter_600SemiBold" as const,
    fontSize: 13,
    color: c.secondary,
    marginTop: 22,
    marginBottom: 10,
    letterSpacing: 0.2,
  }),
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stepBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  adjIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  timelineDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    flexShrink: 0 as const,
  },
  dayCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    marginBottom: 0,
  },
  removeBtn: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
};
