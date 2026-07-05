import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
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
import { CONNECT_ACCENT } from "@/constants/connectAccent";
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
import { partnerImage } from "@/lib/partnerImages";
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

  const nextSession = partner.sessions[0];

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

  const bookSession = (sessionId: string) => {
    tapFeedback();
    router.push(`/book?partnerId=${partner.id}&sessionId=${sessionId}` as never);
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

  const heroTopInset = Platform.OS === "web" ? 20 : insets.top;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottomPad + 60 }}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Hero image with overlaid nav + title ─────────────────── */}
        <View style={styles.hero}>
          <Image source={partnerImage(partner)} style={styles.heroImg} />
          <LinearGradient
            colors={["rgba(0,0,0,0.28)", "rgba(0,0,0,0)", "rgba(0,0,0,0.66)"]}
            locations={[0, 0.4, 1]}
            style={StyleSheet.absoluteFill}
          />

          {/* Nav overlay */}
          <View style={[styles.heroNav, { top: heroTopInset + 8 }]}>
            <Pressable
              onPress={() => router.back()}
              hitSlop={10}
              style={styles.heroNavBtn}
              accessibilityRole="button"
              accessibilityLabel="Zurück"
            >
              <Feather name="chevron-left" size={22} color="#1D1D1F" />
            </Pressable>
            <Pressable
              onPress={onShare}
              hitSlop={10}
              style={styles.heroNavBtn}
              accessibilityRole="button"
              accessibilityLabel="Partner teilen"
            >
              <Feather name="share" size={18} color="#1D1D1F" />
            </Pressable>
          </View>

          {/* Category pill */}
          <View style={[styles.heroCatPill, { top: heroTopInset + 8 }]}>
            <Text style={styles.heroCatTxt}>{partner.category}</Text>
          </View>

          {/* Title overlay */}
          <View style={styles.heroBottom}>
            <Pressable onPress={openMaps} style={styles.heroLocRow}>
              <Feather name="map-pin" size={13} color="rgba(255,255,255,0.9)" />
              <Text style={styles.heroLocTxt} numberOfLines={1}>
                {partner.city}
              </Text>
            </Pressable>
            <View style={styles.heroTitleRow}>
              <Text style={styles.heroTitle} numberOfLines={2}>
                {partner.name}
              </Text>
              <View style={styles.heroPricePill}>
                <Text style={styles.heroPriceTxt}>
                  {partner.priceEuro === 0 ? "Gratis" : `€${partner.priceEuro}`}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.body}>
          {/* ── Description heading + price ────────────────────────── */}
          <View style={styles.descHead}>
            <Text style={[styles.descTitle, { color: c.ink }]}>Beschreibung</Text>
            <Text style={[styles.descPrice, { color: c.ink }]}>
              {partner.priceEuro === 0 ? "Gratis" : `€${partner.priceEuro}`}
            </Text>
          </View>

          {/* ── Info chips ─────────────────────────────────────────── */}
          <View style={styles.infoChips}>
            <View style={[styles.infoChip, { backgroundColor: CONNECT_ACCENT.chipBg }]}>
              <Feather name="map-pin" size={12} color={CONNECT_ACCENT.chipInk} />
              <Text style={[styles.infoChipTxt, { color: CONNECT_ACCENT.chipInk }]}>
                Distanz
              </Text>
              <Text style={[styles.infoChipVal, { color: CONNECT_ACCENT.sageDeep }]}>
                {partner.distanceKm.toFixed(1)} km
              </Text>
            </View>
            {nextSession ? (
              <View style={[styles.infoChip, { backgroundColor: CONNECT_ACCENT.chipBg }]}>
                <Feather name="clock" size={12} color={CONNECT_ACCENT.chipInk} />
                <Text style={[styles.infoChipTxt, { color: CONNECT_ACCENT.chipInk }]}>
                  Dauer
                </Text>
                <Text style={[styles.infoChipVal, { color: CONNECT_ACCENT.sageDeep }]}>
                  {nextSession.durationMin} Min
                </Text>
              </View>
            ) : null}
            <View style={[styles.infoChip, { backgroundColor: CONNECT_ACCENT.chipBg }]}>
              <Feather name="star" size={12} color={CONNECT_ACCENT.chipInk} />
              <Text style={[styles.infoChipTxt, { color: CONNECT_ACCENT.chipInk }]}>
                Rating
              </Text>
              <Text style={[styles.infoChipVal, { color: CONNECT_ACCENT.sageDeep }]}>
                {partner.quality.toFixed(1)}
              </Text>
            </View>
          </View>

          {/* ── Description text ───────────────────────────────────── */}
          <Text style={[styles.bio, { color: c.secondary }]}>{partner.bio}</Text>

          {/* ── Primary CTA ────────────────────────────────────────── */}
          {nextSession ? (
            <Pressable
              onPress={() => bookSession(nextSession.id)}
              style={styles.bookNow}
              accessibilityRole="button"
              accessibilityLabel="Jetzt buchen"
            >
              <Text style={styles.bookNowTxt}>
                Jetzt buchen · {sessionDateLabel(nextSession.dayOffset)} {nextSession.time}
              </Text>
              <Feather name="arrow-right" size={18} color="#fff" />
            </Pressable>
          ) : null}

          <View style={{ marginTop: 18 }}>
            <ScoreConnectionBadge
              pillar={partner.pillar}
              text="Sessions bei diesem Partner wirken auf diese Säule"
            />
          </View>

          {/* ── Loop-Match block (collapsible, dark) ───────────────── */}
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

          {/* ── Sessions ───────────────────────────────────────────── */}
          <View style={styles.sessionsHead}>
            <Text style={[styles.sectionLabel, { color: c.tertiary }]}>VERFÜGBARE SESSIONS</Text>
            <Pressable
              onPress={() => setOpenSession(partner.sessions[0]?.id ?? null)}
              hitSlop={8}
            >
              <Text style={[styles.sessionsFindTxt, { color: CONNECT_ACCENT.sageDeep }]}>
                Termin finden →
              </Text>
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
                        onPress={() => bookSession(s.id)}
                        style={styles.bookBtn}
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

  hero: {
    height: 380,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: "hidden",
    backgroundColor: "#ECECEE",
  },
  heroImg: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%" },
  heroNav: {
    position: "absolute",
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroNavBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroCatPill: {
    position: "absolute",
    alignSelf: "center",
    backgroundColor: "rgba(255,255,255,0.92)",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  heroCatTxt: { fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#1D1D1F" },
  heroBottom: { position: "absolute", left: 20, right: 20, bottom: 22 },
  heroLocRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  heroLocTxt: { fontFamily: "Inter_500Medium", fontSize: 13, color: "rgba(255,255,255,0.9)" },
  heroTitleRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 6,
  },
  heroTitle: {
    flex: 1,
    fontFamily: "Inter_700Bold",
    fontSize: 28,
    color: "#fff",
    letterSpacing: -0.6,
  },
  heroPricePill: {
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.45)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  heroPriceTxt: { fontFamily: "Inter_700Bold", fontSize: 15, color: "#fff" },

  body: { paddingHorizontal: 20, paddingTop: 22 },

  descHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  descTitle: { fontFamily: "Inter_700Bold", fontSize: 20, letterSpacing: -0.3 },
  descPrice: { fontFamily: "Inter_700Bold", fontSize: 20, letterSpacing: -0.3 },

  infoChips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 },
  infoChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
  },
  infoChipTxt: { fontFamily: "Inter_500Medium", fontSize: 12.5 },
  infoChipVal: { fontFamily: "Inter_700Bold", fontSize: 12.5 },

  bio: {
    fontFamily: "Inter_400Regular",
    fontSize: 14.5,
    lineHeight: 22,
    marginTop: 18,
  },

  bookNow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: CONNECT_ACCENT.sage,
    paddingVertical: 17,
    borderRadius: 18,
    marginTop: 22,
  },
  bookNowTxt: { fontFamily: "Inter_600SemiBold", fontSize: 15.5, color: "#fff" },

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
    backgroundColor: CONNECT_ACCENT.sage,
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
