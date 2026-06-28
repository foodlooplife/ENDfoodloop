import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LoopFactorList, StatusChip } from "@/components/connect/parts";
import { tapFeedback } from "@/components/ui";
import {
  demoEvents,
  demoGroups,
  demoPartners,
  useFoodLoop,
} from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  loopFactors,
  loopReasonShort,
  partnerMatches,
  sessionDateLabel,
} from "@/lib/loopMatch";
import { PILLAR_META } from "@/lib/scoreEngine";

const MISMATCH_REASONS = [
  "Zu weit entfernt",
  "Falsche Uhrzeit",
  "Nicht meine Sportart",
  "Zu teuer",
  "Schon erledigt",
  "Anderer Grund",
];

export default function PartnerScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    score,
    sendMatchFeedback,
    joinedGroups,
    toggleGroup,
    eventRSVPs,
    toggleEventRSVP,
  } = useFoodLoop();

  const partner = useMemo(() => demoPartners.find((p) => p.id === id), [id]);
  const factors = useMemo(() => loopFactors(score), [score]);
  const matches = partner ? partnerMatches(partner, score) : false;
  const linkedGroups = useMemo(
    () => (partner ? demoGroups.filter((g) => g.partnerId === partner.id) : []),
    [partner],
  );
  const linkedEvents = useMemo(
    () => (partner ? demoEvents.filter((e) => e.partnerId === partner.id) : []),
    [partner],
  );

  const [warumOpen, setWarumOpen] = useState(false);
  const [openSession, setOpenSession] = useState<string | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [selReasons, setSelReasons] = useState<string[]>([]);
  const [feedbackSent, setFeedbackSent] = useState(false);

  const topPad = Platform.OS === "web" ? 20 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  if (!partner) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <Text style={{ fontFamily: "Inter_500Medium", color: c.secondary }}>
          Partner nicht gefunden.
        </Text>
        <Pressable onPress={() => router.back()} style={{ marginTop: 12 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", color: c.ink }}>Zurück</Text>
        </Pressable>
      </View>
    );
  }

  const toggleReason = (r: string) =>
    setSelReasons((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));

  const submitFeedback = () => {
    if (selReasons.length === 0) return;
    tapFeedback();
    sendMatchFeedback({ partnerId: partner.id, reasons: selReasons });
    setFeedbackOpen(false);
    setFeedbackSent(true);
    setSelReasons([]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 60, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.back}>
          <Feather name="chevron-left" size={22} color={c.ink} />
          <Text style={[styles.backTxt, { color: c.ink }]}>Connect</Text>
        </Pressable>

        {/* Header */}
        <View style={styles.headerRow}>
          <View style={[styles.bigIcon, { backgroundColor: c.surfaceSunken }]}>
            <Feather name={partner.icon as any} size={26} color={c.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, { color: c.ink }]}>{partner.name}</Text>
            <Text style={[styles.meta, { color: c.tertiary }]}>
              {partner.category} · {partner.distanceKm.toFixed(1)} km · ★ {partner.quality.toFixed(1)}
            </Text>
          </View>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Feather name="map-pin" size={14} color={c.secondary} />
            <Text style={[styles.metaItemTxt, { color: c.secondary }]}>{partner.address}</Text>
          </View>
        </View>
        <View style={[styles.priceRow, { borderColor: c.border }]}>
          <Text style={[styles.priceLabel, { color: c.tertiary }]}>Ab</Text>
          <Text style={[styles.price, { color: c.ink }]}>
            {partner.priceEuro === 0 ? "Gratis" : `€${partner.priceEuro}`}
          </Text>
          <Text style={[styles.priceLabel, { color: c.tertiary }]}>pro Session</Text>
        </View>

        <Text style={[styles.bio, { color: c.secondary }]}>{partner.bio}</Text>

        {/* Loop-Match block */}
        <View style={[styles.loopBlock, { backgroundColor: c.ink, borderRadius: c.radiusLg }]}>
          <View style={styles.loopHead}>
            <Feather name="zap" size={14} color="#fff" />
            <Text style={styles.loopHeadTxt}>LOOP-MATCH</Text>
            <View style={{ flex: 1 }} />
            <StatusChip
              label={matches ? "Passt zu heute" : "Allgemein"}
              status={matches ? "positive" : "neutral"}
              dark
            />
          </View>
          <Text style={styles.loopReason}>{loopReasonShort(partner, score)}</Text>

          <Pressable
            onPress={() => {
              tapFeedback();
              setWarumOpen((v) => !v);
            }}
            style={styles.warumRow}
            hitSlop={6}
          >
            <Text style={styles.warumTxt}>Warum diese Empfehlung?</Text>
            <Feather name={warumOpen ? "chevron-up" : "chevron-down"} size={16} color="rgba(255,255,255,0.8)" />
          </Pressable>

          {warumOpen ? (
            <View style={styles.loopExpanded}>
              <LoopFactorList factors={factors} dark />
              {feedbackSent ? (
                <Text style={styles.feedbackThanks}>
                  Danke – wir berücksichtigen dein Feedback bei künftigen Empfehlungen.
                </Text>
              ) : (
                <Pressable onPress={() => setFeedbackOpen((v) => !v)} style={styles.mismatchToggle}>
                  <Text style={styles.mismatchToggleTxt}>Passt für mich nicht</Text>
                  <Feather name={feedbackOpen ? "chevron-up" : "chevron-down"} size={14} color="rgba(255,255,255,0.6)" />
                </Pressable>
              )}

              {feedbackOpen && !feedbackSent ? (
                <View style={styles.feedbackSheet}>
                  <Text style={styles.feedbackLabel}>Was passt nicht?</Text>
                  <View style={styles.chipWrap}>
                    {MISMATCH_REASONS.map((r) => {
                      const on = selReasons.includes(r);
                      return (
                        <Pressable
                          key={r}
                          onPress={() => toggleReason(r)}
                          style={[
                            styles.darkChip,
                            { backgroundColor: on ? "#fff" : "rgba(255,255,255,0.1)" },
                          ]}
                        >
                          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12.5, color: on ? "#000" : "#fff" }}>
                            {r}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Pressable
                    onPress={submitFeedback}
                    disabled={selReasons.length === 0}
                    style={[styles.feedbackSend, { opacity: selReasons.length === 0 ? 0.4 : 1 }]}
                  >
                    <Text style={styles.feedbackSendTxt}>Feedback senden</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Community hier */}
        {linkedGroups.length > 0 || linkedEvents.length > 0 ? (
          <>
            <Text style={[styles.sectionLabel, { color: c.tertiary }]}>
              COMMUNITY HIER
            </Text>
            <View style={{ gap: 12 }}>
              {linkedGroups.map((g) => {
                const joined = joinedGroups.includes(g.id);
                return (
                  <View
                    key={g.id}
                    style={[styles.commCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}
                  >
                    <View style={[styles.commIcon, { backgroundColor: c.surfaceSunken }]}>
                      <Feather name={PILLAR_META[g.pillar].icon as any} size={18} color={c.ink} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.commTitle, { color: c.ink }]} numberOfLines={1}>
                        {g.name}
                      </Text>
                      <Text style={[styles.commSub, { color: c.tertiary }]} numberOfLines={1}>
                        Gruppe · {g.schedule} · {g.communityMembers} dabei
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        tapFeedback();
                        toggleGroup(g.id);
                      }}
                      style={[styles.commBtn, { backgroundColor: joined ? c.surfaceSunken : c.ink }]}
                    >
                      <Feather name={joined ? "check" : "plus"} size={15} color={joined ? c.secondary : "#fff"} />
                    </Pressable>
                  </View>
                );
              })}
              {linkedEvents.map((e) => {
                const going = eventRSVPs.includes(e.id);
                return (
                  <View
                    key={e.id}
                    style={[styles.commCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}
                  >
                    <View style={[styles.commIcon, { backgroundColor: c.surfaceSunken }]}>
                      <Feather name="calendar" size={18} color={c.ink} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.commTitle, { color: c.ink }]} numberOfLines={1}>
                        {e.title}
                      </Text>
                      <Text style={[styles.commSub, { color: c.tertiary }]} numberOfLines={1}>
                        Event · {sessionDateLabel(e.dayOffset)} · {e.time} · {e.friendsAttending} dabei
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        tapFeedback();
                        toggleEventRSVP(e.id);
                      }}
                      style={[styles.commBtn, { backgroundColor: going ? c.surfaceSunken : c.ink }]}
                    >
                      <Feather name={going ? "check" : "plus"} size={15} color={going ? c.secondary : "#fff"} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
            <View style={styles.commPrivacy}>
              <Feather name="lock" size={11} color={c.tertiary} />
              <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, lineHeight: 15 }}>
                Du teilst hier nur deine Teilnahme – keine Gesundheitsdaten.
              </Text>
            </View>
          </>
        ) : null}

        {/* Sessions */}
        <Text style={[styles.sectionLabel, { color: c.tertiary }]}>VERFÜGBARE SESSIONS</Text>
        <View style={{ gap: 12 }}>
          {partner.sessions.map((s) => {
            const open = openSession === s.id;
            return (
              <View
                key={s.id}
                style={[styles.sessionCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}
              >
                <Pressable
                  onPress={() => {
                    tapFeedback();
                    setOpenSession(open ? null : s.id);
                  }}
                  style={styles.sessionTop}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.sessionDate, { color: c.tertiary }]}>
                      {sessionDateLabel(s.dayOffset)} · {s.time} · {s.durationMin} Min
                    </Text>
                    <Text style={[styles.sessionTitle, { color: c.ink }]}>{s.title}</Text>
                    <Text style={[styles.sessionSub, { color: c.secondary }]}>
                      {s.intensity} · {s.spotsLeft} Plätze frei
                    </Text>
                  </View>
                  <Feather name={open ? "chevron-up" : "chevron-down"} size={18} color={c.tertiary} />
                </Pressable>

                {open ? (
                  <View style={[styles.sessionBody, { borderTopColor: c.border }]}>
                    <Text style={[styles.sessionDesc, { color: c.secondary }]}>{s.description}</Text>
                    <Pressable
                      onPress={() => {
                        tapFeedback();
                        router.push(`/book?partnerId=${partner.id}&sessionId=${s.id}` as never);
                      }}
                      style={[styles.bookBtn, { backgroundColor: c.ink }]}
                    >
                      <Text style={styles.bookBtnTxt}>
                        Buchen · {partner.priceEuro === 0 ? "Gratis" : `€${partner.priceEuro}`}
                      </Text>
                      <Feather name="arrow-right" size={16} color="#fff" />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  back: { flexDirection: "row", alignItems: "center", gap: 2, marginBottom: 14, marginLeft: -6 },
  backTxt: { fontFamily: "Inter_500Medium", fontSize: 16 },

  headerRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  bigIcon: { width: 64, height: 64, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  name: { fontFamily: "Inter_700Bold", fontSize: 24, letterSpacing: -0.5 },
  meta: { fontFamily: "Inter_400Regular", fontSize: 13.5, marginTop: 4 },

  metaRow: { marginTop: 16 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 8 },
  metaItemTxt: { fontFamily: "Inter_400Regular", fontSize: 13.5, flex: 1 },
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  priceLabel: { fontFamily: "Inter_400Regular", fontSize: 13 },
  price: { fontFamily: "Inter_700Bold", fontSize: 22 },
  bio: { fontFamily: "Inter_400Regular", fontSize: 14.5, lineHeight: 22, marginTop: 16 },

  loopBlock: { padding: 18, marginTop: 22 },
  loopHead: { flexDirection: "row", alignItems: "center", gap: 7 },
  loopHeadTxt: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.1, color: "rgba(255,255,255,0.85)" },
  loopReason: { fontFamily: "Inter_500Medium", fontSize: 15, lineHeight: 22, color: "#fff", marginTop: 12 },
  warumRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 14 },
  warumTxt: { fontFamily: "Inter_500Medium", fontSize: 13.5, color: "rgba(255,255,255,0.85)" },
  loopExpanded: { marginTop: 8 },
  mismatchToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.14)",
  },
  mismatchToggleTxt: { fontFamily: "Inter_500Medium", fontSize: 13, color: "rgba(255,255,255,0.6)" },
  feedbackThanks: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    lineHeight: 18,
    color: "rgba(255,255,255,0.7)",
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.14)",
  },
  feedbackSheet: { marginTop: 14 },
  feedbackLabel: { fontFamily: "Inter_600SemiBold", fontSize: 12.5, color: "#fff", marginBottom: 10 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  darkChip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999 },
  feedbackSend: {
    backgroundColor: "#fff",
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 14,
  },
  feedbackSendTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#000" },

  sectionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
    marginTop: 28,
    marginBottom: 12,
  },
  commCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  commIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  commTitle: { fontFamily: "Inter_600SemiBold", fontSize: 14.5 },
  commSub: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 2 },
  commBtn: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  commPrivacy: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 12 },

  sessionCard: { borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  sessionTop: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16 },
  sessionDate: { fontFamily: "Inter_600SemiBold", fontSize: 11.5, letterSpacing: 0.5 },
  sessionTitle: { fontFamily: "Inter_700Bold", fontSize: 16, marginTop: 4 },
  sessionSub: { fontFamily: "Inter_400Regular", fontSize: 13, marginTop: 3 },
  sessionBody: { paddingHorizontal: 16, paddingBottom: 16, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14 },
  sessionDesc: { fontFamily: "Inter_400Regular", fontSize: 13.5, lineHeight: 20 },
  bookBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 14,
  },
  bookBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14.5, color: "#fff" },
});
