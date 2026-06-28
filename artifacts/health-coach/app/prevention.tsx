import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge, Card, PrimaryButton, withAlpha } from "@/components/ui";
import { tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { demoPreventionOffers } from "@/lib/demoData";
import {
  buildPreventionMatches,
  canSharePreventionData,
  formatSubsidy,
  PREVENTION_CONSENT_ID,
  preventionCategoryLabel,
  preventionPillarLabel,
} from "@/lib/preventionHub";
import { PreventionCategory, PREVENTION_CATEGORIES } from "@/lib/types";

const CATEGORY_FILTERS: { key: PreventionCategory | "alle"; label: string }[] = [
  { key: "alle", label: "Alle" },
  ...PREVENTION_CATEGORIES.map((k) => ({
    key: k,
    label: preventionCategoryLabel(k),
  })),
];

export default function PreventionScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { score, profile, consents, preventionRequests, requestPrevention, toggleConsent } =
    useFoodLoop();

  const [filter, setFilter] = useState<PreventionCategory | "alle">("alle");

  const canShare = canSharePreventionData(consents);
  const matches = useMemo(
    () => buildPreventionMatches(score, profile, demoPreventionOffers),
    [score, profile],
  );
  const filtered = useMemo(
    () => (filter === "alle" ? matches : matches.filter((m) => m.offer.category === filter)),
    [matches, filter],
  );

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad + 60,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <Pressable
          onPress={() => router.back()}
          onPressIn={tapFeedback}
          hitSlop={10}
          style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 14 }}
        >
          <Feather name="chevron-left" size={20} color={c.secondary} />
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 15, color: c.secondary }}>
            Zurück
          </Text>
        </Pressable>

        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
          Prävention & Versicherung
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 6, lineHeight: 20 }}>
          Passende Präventionskurse, Kassenleistungen und Vorsorge — ausgewählt nach deinem schwächsten Bereich. Nichts wird ohne deine ausdrückliche Freigabe geteilt.
        </Text>

        {/* Privacy / consent state */}
        <Card style={{ marginTop: 18, gap: 12, borderColor: c.border, borderWidth: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 12,
                backgroundColor: c.surfaceSunken,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Feather name={canShare ? "shield" : "lock"} size={18} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink }}>
                Datenfreigabe für Prävention
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 2, lineHeight: 17 }}>
                {canShare
                  ? "Aktiv — du kannst Angebote anfragen. Geteilt werden nur die für das jeweilige Angebot nötigen Nachweise."
                  : "Aus — du kannst alles ansehen. Zum Anfragen aktivierst du die Freigabe (Einwilligung H)."}
              </Text>
            </View>
          </View>
          <Pressable
            onPress={() => {
              tapFeedback();
              toggleConsent(PREVENTION_CONSENT_ID);
            }}
            style={({ pressed }) => [
              styles.toggle,
              {
                backgroundColor: canShare ? c.ink : c.surface,
                borderColor: canShare ? c.ink : c.borderStrong,
              },
              pressed && { opacity: 0.9 },
            ]}
          >
            <Feather
              name={canShare ? "check" : "plus"}
              size={16}
              color={canShare ? "#fff" : c.ink}
            />
            <Text
              style={{
                fontFamily: "Inter_600SemiBold",
                fontSize: 14,
                color: canShare ? "#fff" : c.ink,
              }}
            >
              {canShare ? "Freigabe aktiv" : "Freigabe aktivieren"}
            </Text>
          </Pressable>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
            <Feather name="info" size={13} color={c.tertiary} style={{ marginTop: 2 }} />
            <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, lineHeight: 16 }}>
              Aggregierte Auswertungen für Arbeitgeber werden erst ab mindestens 10 Personen je Gruppe angezeigt (n≥10). Einzeldaten bleiben immer bei dir.
            </Text>
          </View>
        </Card>

        {/* Category filter */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
          style={{ marginTop: 18 }}
        >
          {CATEGORY_FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => {
                  tapFeedback();
                  setFilter(f.key);
                }}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 999,
                  backgroundColor: active ? c.ink : c.surface,
                  borderWidth: 1,
                  borderColor: active ? c.ink : c.border,
                }}
              >
                <Text
                  style={{
                    fontFamily: "Inter_600SemiBold",
                    fontSize: 13,
                    color: active ? "#fff" : c.secondary,
                  }}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Offers */}
        <View style={{ gap: 12, marginTop: 8 }}>
          {filtered.map((m) => {
            const requested = preventionRequests.includes(m.offer.id);
            const locked = m.offer.requiresConsent && !canShare;
            return (
              <Card key={m.offer.id} style={{ gap: 12 }}>
                {/* Top row */}
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                      <Badge label={preventionCategoryLabel(m.offer.category)} color={c.ink} />
                      {m.isLimiting ? (
                        <Badge label={`${preventionPillarLabel(m.pillar)} · limitierend`} color={c.ink} tone="solid" />
                      ) : (
                        <Badge label={preventionPillarLabel(m.pillar)} color={c.secondary} />
                      )}
                    </View>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink, lineHeight: 22 }}>
                      {m.offer.title}
                    </Text>
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
                      {m.offer.provider}
                    </Text>
                  </View>
                  {m.offer.subsidyCents > 0 ? (
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, fontVariant: ["tabular-nums"] }}>
                        {formatSubsidy(m.offer.subsidyCents)}
                      </Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 10, color: c.tertiary }}>
                        Zuschuss (Demo)
                      </Text>
                    </View>
                  ) : null}
                </View>

                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, lineHeight: 20 }}>
                  {m.offer.summary}
                </Text>

                {/* Why it fits */}
                <View style={[styles.note, { backgroundColor: c.surfaceSunken }]}>
                  <Feather name="target" size={13} color={c.ink} style={{ marginTop: 2 }} />
                  <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary, lineHeight: 17 }}>
                    {m.reason}
                  </Text>
                </View>

                {/* Subsidy label */}
                {m.offer.subsidyLabel ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Feather name="gift" size={13} color={c.secondary} />
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
                      {m.offer.subsidyLabel}
                    </Text>
                  </View>
                ) : null}

                {/* Reminder cadence */}
                {m.offer.reminderCadence ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Feather name="clock" size={13} color={c.secondary} />
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
                      Vorsorge-Reminder: {m.offer.reminderCadence}
                    </Text>
                  </View>
                ) : null}

                {/* Evidence / claim-free note */}
                <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
                  <Feather name="info" size={12} color={c.tertiary} style={{ marginTop: 2 }} />
                  <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, lineHeight: 16 }}>
                    {m.offer.evidenceNote}
                  </Text>
                </View>

                {/* Action */}
                {requested ? (
                  <View style={[styles.requested, { borderColor: c.borderStrong }]}>
                    <Feather name="check-circle" size={16} color={c.ink} />
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
                      Angefragt
                    </Text>
                  </View>
                ) : locked ? (
                  <Pressable
                    onPress={() => {
                      tapFeedback();
                      toggleConsent(PREVENTION_CONSENT_ID);
                    }}
                    style={({ pressed }) => [
                      styles.lockedBtn,
                      { borderColor: c.borderStrong },
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <Feather name="lock" size={15} color={c.secondary} />
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.secondary }}>
                      Freigabe nötig — aktivieren
                    </Text>
                  </Pressable>
                ) : (
                  <PrimaryButton
                    label={m.offer.actionLabel}
                    icon="arrow-right"
                    onPress={() => {
                      const ok = requestPrevention(m.offer.id);
                      if (!ok) toggleConsent(PREVENTION_CONSENT_ID);
                    }}
                  />
                )}
              </Card>
            );
          })}
        </View>

        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, lineHeight: 16, marginTop: 18, textAlign: "center" }}>
          Demo-Angebote. Zuschüsse und Konditionen sind beispielhaft und ersetzen keine ärztliche oder versicherungsrechtliche Beratung.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  note: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    borderRadius: 12,
  },
  requested: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  lockedBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
});
