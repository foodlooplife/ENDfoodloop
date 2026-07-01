import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback } from "@/components/ui";
import { PartnerProfileSheet } from "@/components/connect/PartnerProfileSheet";
import { demoPartners, useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { usePartners } from "@/hooks/usePartners";
import {
  addEventToCalendar,
  calendarOutcomeMessage,
  dateFromBookingISO,
} from "@/lib/calendar";
import { bookingGroup, isUpcoming } from "@/lib/loopMatch";
import { PILLAR_META } from "@/lib/scoreEngine";
import type { Booking, PillarKey } from "@/lib/types";

import { SectionLabel } from "./parts";

function fmtDate(dateISO: string) {
  return new Date(dateISO + "T00:00:00").toLocaleDateString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
}

export function Gebucht() {
  const c = useColors();
  const { bookings, cancelBooking } = useFoodLoop();
  const [calStatus, setCalStatus] = useState<Record<string, "working" | "done" | "error">>({});
  const [partnerSheetId, setPartnerSheetId] = useState<string | null>(null);
  const { partners: livePartners } = usePartners();

  const addBookingToCalendar = async (b: Booking) => {
    if (calStatus[b.id] === "working" || calStatus[b.id] === "done") return;
    tapFeedback();
    setCalStatus((s) => ({ ...s, [b.id]: "working" }));
    const partner = demoPartners.find((p) => p.id === b.partnerId);
    const session = partner?.sessions.find((s) => s.id === b.sessionId);
    const ev = {
      title: `${b.sessionTitle} · ${b.partner}`,
      start: dateFromBookingISO(b.dateISO, b.time),
      durationMin: session?.durationMin ?? 60,
      location: partner?.address,
      notes: `${b.category} bei ${b.partner}`,
    };
    const outcome = await addEventToCalendar(ev);
    setCalStatus((s) => ({ ...s, [b.id]: outcome.ok ? "done" : "error" }));
    const m = calendarOutcomeMessage(outcome, ev.title);
    if (Platform.OS !== "web" || !outcome.ok) {
      Alert.alert(m.title, m.body);
    }
  };

  const { active, past } = useMemo(() => {
    const a: Booking[] = [];
    const p: Booking[] = [];
    for (const b of bookings) {
      (isUpcoming(b.dateISO, b.time) ? a : p).push(b);
    }
    a.sort((x, y) => (x.dateISO + x.time).localeCompare(y.dateISO + y.time));
    p.sort((x, y) => (y.dateISO + y.time).localeCompare(x.dateISO + x.time));
    return { active: a, past: p };
  }, [bookings]);

  const grouped = useMemo(() => {
    const map = new Map<string, Booking[]>();
    for (const b of past) {
      const g = bookingGroup(b.dateISO);
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(b);
    }
    return Array.from(map.entries());
  }, [past]);

  if (bookings.length === 0) {
    return (
      <View style={styles.empty}>
        <View style={[styles.emptyIcon, { backgroundColor: c.surfaceSunken }]}>
          <Feather name="calendar" size={22} color={c.tertiary} />
        </View>
        <Text style={[styles.emptyTitle, { color: c.ink }]}>Noch keine Buchungen</Text>
        <Text style={[styles.emptyBody, { color: c.tertiary }]}>
          Deine gebuchten und vergangenen Sessions erscheinen hier – inklusive
          deinem persönlichen Verlauf.
        </Text>
        <Pressable
          onPress={() => {
            tapFeedback();
            router.push("/(tabs)/discover" as never);
          }}
          style={[styles.emptyCta, { backgroundColor: c.ink }]}
        >
          <Text style={styles.emptyCtaTxt}>Partner entdecken</Text>
        </Pressable>
      </View>
    );
  }

  const onCancel = (b: Booking) => {
    if (Platform.OS === "web") {
      cancelBooking(b.id);
      return;
    }
    Alert.alert(
      "Session stornieren?",
      `${b.sessionTitle} bei ${b.partner} – kostenlos bis 24 h vorher.`,
      [
        { text: "Behalten", style: "cancel" },
        { text: "Stornieren", onPress: () => cancelBooking(b.id) },
      ],
    );
  };

  return (
    <View style={{ gap: 22 }}>
      <PartnerProfileSheet
        visible={partnerSheetId !== null}
        partnerId={partnerSheetId}
        onClose={() => setPartnerSheetId(null)}
        extraPartners={livePartners}
      />
      {active.length > 0 ? (
        <View>
          <SectionLabel label="AKTIV · ANSTEHEND" />
          <View style={{ gap: 12 }}>
            {active.map((b) => (
              <View
                key={b.id}
                style={[styles.card, { backgroundColor: c.ink, borderRadius: c.radiusLg }]}
              >
                {(() => {
                  const partnerData = demoPartners.find((p) => p.id === b.partnerId);
                  const pillar = (partnerData?.pillar ?? "move") as PillarKey;
                  return (
                    <Pressable
                      onPress={() => { tapFeedback(); setPartnerSheetId(b.partnerId); }}
                      style={styles.cardTop}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={styles.pillarRow}>
                          <Feather
                            name={PILLAR_META[pillar].icon as never}
                            size={11}
                            color="rgba(255,255,255,0.6)"
                          />
                          <Text style={styles.pillarLabelLight}>
                            {PILLAR_META[pillar].label}
                          </Text>
                        </View>
                        <Text style={styles.cardEyebrowLight}>
                          {fmtDate(b.dateISO).toUpperCase()} · {b.time}
                        </Text>
                        <Text style={styles.cardTitleLight}>{b.sessionTitle}</Text>
                        <Text style={styles.cardMetaLight}>
                          {b.partner} · {b.category}
                        </Text>
                      </View>
                      <View style={styles.statusPillLight}>
                        <Text style={styles.statusPillLightTxt}>Gebucht</Text>
                      </View>
                    </Pressable>
                  );
                })()}
                <View style={styles.actionRow}>
                  <Pressable
                    onPress={() => addBookingToCalendar(b)}
                    style={styles.calBtn}
                    hitSlop={6}
                  >
                    <Feather
                      name={calStatus[b.id] === "done" ? "check" : "calendar"}
                      size={13}
                      color="rgba(255,255,255,0.85)"
                    />
                    <Text style={styles.calTxt}>
                      {calStatus[b.id] === "done"
                        ? "Im Kalender"
                        : calStatus[b.id] === "working"
                          ? "Wird hinzugefügt …"
                          : "Kalender"}
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => onCancel(b)} style={styles.cancelBtn} hitSlop={6}>
                    <Feather name="x" size={13} color="rgba(255,255,255,0.7)" />
                    <Text style={styles.cancelTxt}>Stornieren</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {grouped.map(([group, items]) => (
        <View key={group}>
          <SectionLabel label={group} />
          <View style={{ gap: 12 }}>
            {items.map((b) => (
              <View
                key={b.id}
                style={[
                  styles.card,
                  { backgroundColor: c.surface, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: c.radiusLg },
                ]}
              >
                {(() => {
                  const partnerData = demoPartners.find((p) => p.id === b.partnerId);
                  const pillar = (partnerData?.pillar ?? "move") as PillarKey;
                  return (
                    <Pressable
                      onPress={() => { tapFeedback(); setPartnerSheetId(b.partnerId); }}
                      style={styles.cardTop}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={styles.pillarRow}>
                          <Feather
                            name={PILLAR_META[pillar].icon as never}
                            size={11}
                            color={c.tertiary}
                          />
                          <Text style={[styles.pillarLabel, { color: c.tertiary }]}>
                            {PILLAR_META[pillar].label}
                          </Text>
                        </View>
                        <Text style={[styles.cardEyebrow, { color: c.tertiary }]}>
                          {fmtDate(b.dateISO).toUpperCase()} · {b.time}
                        </Text>
                        <Text style={[styles.cardTitle, { color: c.ink }]}>{b.sessionTitle}</Text>
                        <Text style={[styles.cardMeta, { color: c.secondary }]}>
                          {b.partner} · {b.category}
                        </Text>
                        {partnerData?.bio ? (
                          <Text style={[styles.cardBio, { color: c.tertiary }]} numberOfLines={1}>
                            {partnerData.bio}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })()}
                {b.rated ? (
                  <View style={[styles.ratedRow, { borderTopColor: c.border }]}>
                    <Feather name="check" size={14} color={c.ink} />
                    <Text style={[styles.ratedTxt, { color: c.secondary }]}>Bewertet</Text>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => {
                      tapFeedback();
                      router.push(`/rate?bookingId=${b.id}` as never);
                    }}
                    style={[styles.rateBtn, { borderTopColor: c.border }]}
                  >
                    <Text style={[styles.rateTxt, { color: c.ink }]}>Bewerten</Text>
                    <Feather name="arrow-right" size={15} color={c.ink} />
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18 },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  pillarRow: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 4 },
  pillarLabelLight: { fontFamily: "Inter_600SemiBold", fontSize: 10, letterSpacing: 0.6, color: "rgba(255,255,255,0.6)", textTransform: "uppercase" },
  pillarLabel: { fontFamily: "Inter_600SemiBold", fontSize: 10, letterSpacing: 0.6, textTransform: "uppercase" },
  cardBio: { fontFamily: "Inter_400Regular", fontSize: 11.5, marginTop: 4, lineHeight: 16 },
  cardEyebrow: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 0.8 },
  cardEyebrowLight: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 0.8,
    color: "rgba(255,255,255,0.6)",
  },
  cardTitle: { fontFamily: "Inter_700Bold", fontSize: 17, marginTop: 5 },
  cardTitleLight: { fontFamily: "Inter_700Bold", fontSize: 17, marginTop: 5, color: "#fff" },
  cardMeta: { fontFamily: "Inter_400Regular", fontSize: 13, marginTop: 3 },
  cardMetaLight: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    marginTop: 3,
    color: "rgba(255,255,255,0.7)",
  },
  statusPillLight: {
    backgroundColor: "rgba(255,255,255,0.16)",
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusPillLightTxt: { fontFamily: "Inter_600SemiBold", fontSize: 11, color: "#fff" },
  actionRow: { flexDirection: "row", alignItems: "center", gap: 18, marginTop: 14 },
  calBtn: { flexDirection: "row", alignItems: "center", gap: 5 },
  calTxt: { fontFamily: "Inter_500Medium", fontSize: 13, color: "rgba(255,255,255,0.85)" },
  cancelBtn: { flexDirection: "row", alignItems: "center", gap: 5 },
  cancelTxt: { fontFamily: "Inter_500Medium", fontSize: 13, color: "rgba(255,255,255,0.7)" },
  rateBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    paddingTop: 13,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rateTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  ratedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 14,
    paddingTop: 13,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  ratedTxt: { fontFamily: "Inter_500Medium", fontSize: 13 },
  empty: { alignItems: "center", paddingVertical: 60, paddingHorizontal: 20 },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: { fontFamily: "Inter_700Bold", fontSize: 18 },
  emptyBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 8,
  },
  emptyCta: { marginTop: 20, paddingHorizontal: 22, paddingVertical: 13, borderRadius: 14 },
  emptyCtaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" },
});
