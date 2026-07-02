import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LoopFactorList, StatusChip } from "@/components/connect/parts";
import { tapFeedback } from "@/components/ui";
import { ScoreConnectionBadge } from "@/components/ScoreConnectionBadge";
import { CoreNavBar } from "@/components/CoreNavBar";
import {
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
import type { PartnerLocation, PartnerSession } from "@/lib/types";

function connectApiBase(): string {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  return domain ? `https://${domain}/api/connect` : "/api/connect";
}

const MISMATCH_REASONS = [
  "Zu weit weg",
  "Falscher Zeitpunkt",
  "Zu intensiv",
  "Nicht mein Stil",
  "Zu teuer",
  "Anderer Grund",
];

export default function PartnerScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { score, sendMatchFeedback } = useFoodLoop();

  const demoPartner = useMemo(() => demoPartners.find((p) => p.id === id), [id]);
  const [livePartner, setLivePartner] = useState<PartnerLocation | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);

  useEffect(() => {
    if (!id || demoPartner) return;
    // Fetch live partner data from the API for real (non-demo) IDs
    setLiveLoading(true);
    fetch(`${connectApiBase()}/partners/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { partner?: PartnerLocation } | null) => {
        if (data?.partner) setLivePartner(data.partner as PartnerLocation);
      })
      .catch(() => {})
      .finally(() => setLiveLoading(false));
  }, [id, demoPartner]);

  const partner = demoPartner ?? livePartner;
  const factors = useMemo(() => loopFactors(score), [score]);
  const matches = partner ? partnerMatches(partner, score) : false;

  const [warumOpen, setWarumOpen] = useState(false);
  const [openSession, setOpenSession] = useState<string | null>(null);
  const [feedbackSent, setFeedbackSent] = useState(false);

  // Bottom-sheet modal state
  const [sheetVisible, setSheetVisible] = useState(false);
  const [selReasons, setSelReasons] = useState<string[]>([]);
  const [freeText, setFreeText] = useState("");

  const topPad = Platform.OS === "web" ? 20 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  if (liveLoading && !partner) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={c.ink} />
      </View>
    );
  }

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

  const openSheet = () => {
    tapFeedback();
    setSelReasons([]);
    setFreeText("");
    setSheetVisible(true);
  };

  const submitFeedback = () => {
    if (selReasons.length === 0) return;
    tapFeedback();
    sendMatchFeedback({ partnerId: partner.id, reasons: selReasons });
    setSheetVisible(false);
    setFeedbackSent(true);
  };

  const openMaps = () => {
    const query = encodeURIComponent(`${partner.name} ${partner.address}`);
    const url =
      Platform.OS === "ios"
        ? `maps:?q=${query}`
        : `https://maps.google.com/?q=${query}`;
    Linking.openURL(url).catch(() => {});
  };

  const onShare = () => {
    Share.share({ message: `${partner.name} – ${partner.address}` }).catch(() => {});
  };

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
        {/* Nav bar: back (left) + name (center) + share (right) */}
        <View style={styles.nav}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            style={styles.navBtn}
            accessibilityRole="button"
            accessibilityLabel="Zurück"
          >
            <Feather name="chevron-left" size={22} color={c.ink} />
          </Pressable>
          <Text style={[styles.navTitle, { color: c.ink }]} numberOfLines={1}>
            {partner.name}
          </Text>
          <Pressable
            onPress={onShare}
            hitSlop={10}
            style={styles.navBtn}
            accessibilityRole="button"
            accessibilityLabel="Partner teilen"
          >
            <Feather name="share" size={19} color={c.ink} />
          </Pressable>
        </View>

        {/* Partner header block */}
        <View style={styles.headerBlock}>
          <View style={[styles.bigIcon, { backgroundColor: c.surfaceSunken }]}>
            <Feather name={partner.icon as any} size={28} color={c.ink} />
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.partnerName, { color: c.ink }]}>{partner.name}</Text>
            <View style={[styles.catBadge, { backgroundColor: c.ink }]}>
              <Text style={styles.catBadgeTxt}>{partner.category}</Text>
            </View>
            <Pressable onPress={openMaps} style={styles.addrRow}>
              <Feather name="map-pin" size={13} color={c.secondary} />
              <Text style={[styles.addrTxt, { color: c.secondary }]} numberOfLines={1}>
                {partner.address}
              </Text>
              <Feather name="arrow-up-right" size={12} color={c.tertiary} />
            </Pressable>
          </View>
        </View>

        <View style={{ marginTop: 12 }}>
          <ScoreConnectionBadge pillar={partner.pillar} text="Sessions bei diesem Partner wirken auf diese Säule" />
        </View>

        {/* Price row */}
        <View style={[styles.priceRow, { borderColor: c.border }]}>
          <Text style={[styles.priceLabel, { color: c.tertiary }]}>Ab</Text>
          <Text style={[styles.price, { color: c.ink }]}>
            {partner.priceEuro === 0 ? "Gratis" : `€${partner.priceEuro}`}
          </Text>
          <Text style={[styles.priceLabel, { color: c.tertiary }]}>pro Session</Text>
          <View style={{ flex: 1 }} />
          <Feather name="star" size={13} color={c.tertiary} />
          <Text style={[styles.priceLabel, { color: c.tertiary }]}>
            {partner.quality.toFixed(1)}
          </Text>
          <Text style={[styles.priceLabel, { color: c.tertiary }]}>
            · {partner.distanceKm.toFixed(1)} km
          </Text>
        </View>

        {/* Italic bio */}
        <Text style={[styles.bio, { color: c.secondary }]}>{partner.bio}</Text>

        {/* Loop-Match block (collapsible, dark) */}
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

          {/* "Coach fragen" — deep-links to Chat with tailored explanation */}
          <Pressable
            onPress={() => {
              tapFeedback();
              router.push(`/(tabs)/coach?partnerId=${partner.id}` as never);
            }}
            style={styles.coachAskBtn}
            accessibilityRole="button"
            accessibilityLabel="Coach nach dieser Empfehlung fragen"
          >
            <Feather name="message-circle" size={14} color="rgba(255,255,255,0.8)" />
            <Text style={styles.coachAskTxt}>Coach fragen</Text>
            <Feather name="arrow-right" size={13} color="rgba(255,255,255,0.5)" />
          </Pressable>
          <Text style={styles.loopReason}>{loopReasonShort(partner, score)}</Text>

          <Pressable
            onPress={() => { tapFeedback(); setWarumOpen((v) => !v); }}
            style={styles.warumRow}
            hitSlop={6}
          >
            <Text style={styles.warumTxt}>Warum diese Empfehlung?</Text>
            <Feather
              name={warumOpen ? "chevron-up" : "chevron-down"}
              size={16}
              color="rgba(255,255,255,0.8)"
            />
          </Pressable>

          {warumOpen ? (
            <View style={styles.loopExpanded}>
              <LoopFactorList factors={factors} dark />
              <View style={styles.mismatchDivider} />
              {feedbackSent ? (
                <Text style={styles.feedbackThanks}>
                  Danke – wir berücksichtigen dein Feedback.
                </Text>
              ) : (
                <Pressable onPress={openSheet} style={styles.mismatchToggle}>
                  <Text style={styles.mismatchToggleTxt}>Diese Empfehlung passt nicht</Text>
                  <Feather name="chevron-right" size={14} color="rgba(255,255,255,0.6)" />
                </Pressable>
              )}
            </View>
          ) : null}
        </View>

        {/* Sessions */}
        <View style={styles.sessionsHead}>
          <Text style={[styles.sectionLabel, { color: c.tertiary }]}>VERFÜGBARE SESSIONS</Text>
          <Pressable
            onPress={() => setOpenSession(partner.sessions[0]?.id ?? null)}
            hitSlop={8}
          >
            <Text style={[styles.sessionsFindTxt, { color: c.ink }]}>Termin finden →</Text>
          </Pressable>
        </View>

        <View style={{ gap: 12 }}>
          {partner.sessions.map((s: PartnerSession) => {
            const open = openSession === s.id;
            return (
              <View
                key={s.id}
                style={[
                  styles.sessionCard,
                  {
                    backgroundColor: c.surface,
                    borderColor: c.border,
                    borderRadius: c.radiusLg,
                  },
                ]}
              >
                <Pressable
                  onPress={() => { tapFeedback(); setOpenSession(open ? null : s.id); }}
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
                  <Feather
                    name={open ? "chevron-up" : "chevron-down"}
                    size={18}
                    color={c.tertiary}
                  />
                </Pressable>

                {open ? (
                  <View style={[styles.sessionBody, { borderTopColor: c.border }]}>
                    <Text style={[styles.sessionDesc, { color: c.secondary }]}>
                      {s.description}
                    </Text>
                    <Pressable
                      onPress={() => {
                        tapFeedback();
                        router.push(
                          `/book?partnerId=${partner.id}&sessionId=${s.id}` as never,
                        );
                      }}
                      style={[styles.bookBtn, { backgroundColor: c.ink }]}
                    >
                      <Text style={styles.bookBtnTxt}>
                        Jetzt buchen ·{" "}
                        {partner.priceEuro === 0 ? "Gratis" : `€${partner.priceEuro}`}
                      </Text>
                      <Feather name="arrow-right" size={16} color="#fff" />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>

        <View style={{ marginTop: 22 }}>
          <CoreNavBar />
        </View>
      </ScrollView>

      {/* Feedback bottom-sheet Modal */}
      <Modal
        visible={sheetVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSheetVisible(false)}
      >
        <Pressable
          style={styles.sheetOverlay}
          onPress={() => setSheetVisible(false)}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.sheetKav}
        >
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: c.background,
                paddingBottom: Math.max(insets.bottom, 24),
              },
            ]}
          >
            <View style={[styles.sheetHandle, { backgroundColor: c.border }]} />
            <Text style={[styles.sheetTitle, { color: c.ink }]}>Was passt nicht?</Text>
            <Text style={[styles.sheetSub, { color: c.secondary }]}>
              Wähle einen oder mehrere Gründe aus.
            </Text>

            <View style={styles.chipWrap}>
              {MISMATCH_REASONS.map((r) => {
                const on = selReasons.includes(r);
                return (
                  <Pressable
                    key={r}
                    onPress={() => toggleReason(r)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: on ? c.ink : c.surfaceSunken,
                        borderColor: on ? c.ink : c.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontFamily: "Inter_500Medium",
                        fontSize: 13,
                        color: on ? "#fff" : c.secondary,
                      }}
                    >
                      {r}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={freeText}
              onChangeText={setFreeText}
              placeholder="Optionaler Kommentar …"
              placeholderTextColor={c.tertiary}
              multiline
              style={[
                styles.textInput,
                {
                  backgroundColor: c.surfaceSunken,
                  color: c.ink,
                  borderColor: c.border,
                },
              ]}
            />

            <Pressable
              onPress={submitFeedback}
              disabled={selReasons.length === 0}
              style={[
                styles.sendBtn,
                {
                  backgroundColor: c.ink,
                  opacity: selReasons.length === 0 ? 0.35 : 1,
                },
              ]}
            >
              <Text style={styles.sendBtnTxt}>Feedback senden</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },

  nav: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 20,
  },
  navBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  navTitle: {
    flex: 1,
    fontFamily: "Inter_600SemiBold",
    fontSize: 17,
    textAlign: "center",
    letterSpacing: -0.2,
  },

  headerBlock: { flexDirection: "row", gap: 16, alignItems: "flex-start" },
  bigIcon: {
    width: 72,
    height: 72,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  partnerName: { fontFamily: "Inter_700Bold", fontSize: 20, letterSpacing: -0.3 },
  catBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  catBadgeTxt: { fontFamily: "Inter_600SemiBold", fontSize: 11.5, color: "#fff" },
  addrRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  addrTxt: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    flex: 1,
    textDecorationLine: "underline",
  },

  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  priceLabel: { fontFamily: "Inter_400Regular", fontSize: 13 },
  price: { fontFamily: "Inter_700Bold", fontSize: 20 },

  bio: {
    fontFamily: "Inter_400Regular",
    fontStyle: "italic",
    fontSize: 14.5,
    lineHeight: 22,
    marginTop: 16,
  },

  loopBlock: { padding: 18, marginTop: 22 },
  loopHead: { flexDirection: "row", alignItems: "center", gap: 7 },
  loopHeadTxt: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.1,
    color: "rgba(255,255,255,0.85)",
  },
  loopReason: {
    fontFamily: "Inter_500Medium",
    fontSize: 15,
    lineHeight: 22,
    color: "#fff",
    marginTop: 12,
  },
  warumRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
  },
  warumTxt: { fontFamily: "Inter_500Medium", fontSize: 13.5, color: "rgba(255,255,255,0.85)" },
  loopExpanded: { marginTop: 8 },
  mismatchDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.14)",
    marginTop: 14,
  },
  mismatchToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
  },
  mismatchToggleTxt: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: "rgba(255,255,255,0.6)",
  },
  feedbackThanks: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    lineHeight: 18,
    color: "rgba(255,255,255,0.7)",
    marginTop: 12,
  },

  coachAskBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.1)",
    alignSelf: "flex-start",
  },
  coachAskTxt: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: "rgba(255,255,255,0.85)",
  },

  sessionsHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 28,
    marginBottom: 12,
  },
  sectionLabel: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.2 },
  sessionsFindTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13 },

  sessionCard: { borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  sessionTop: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16 },
  sessionDate: { fontFamily: "Inter_600SemiBold", fontSize: 11.5, letterSpacing: 0.5 },
  sessionTitle: { fontFamily: "Inter_700Bold", fontSize: 16, marginTop: 4 },
  sessionSub: { fontFamily: "Inter_400Regular", fontSize: 13, marginTop: 3 },
  sessionBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
  },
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

  // Bottom-sheet modal
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  sheetKav: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 14,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 20,
  },
  sheetTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 19,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  sheetSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13.5,
    marginBottom: 18,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  textInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    minHeight: 72,
    textAlignVertical: "top",
    marginBottom: 16,
  },
  sendBtn: {
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
  },
  sendBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" },
});
