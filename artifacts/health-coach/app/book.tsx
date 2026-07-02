import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@clerk/expo";

import { tapFeedback } from "@/components/ui";
import { ScoreConnectionBadge } from "@/components/ScoreConnectionBadge";
import { CoreNavBar } from "@/components/CoreNavBar";
import { PartnerProfileSheet } from "@/components/connect/PartnerProfileSheet";
import { demoPartners, useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { usePartners } from "@/hooks/usePartners";
import { buildBookingLoopSuggestion, pillarLabel } from "@/lib/loopEngine";
import {
  addEventToCalendar,
  calendarOutcomeMessage,
  dateFromBookingISO,
} from "@/lib/calendar";
import { sessionDateISO, sessionDateLabel } from "@/lib/loopMatch";
import { createBooking, type ServerBooking } from "@/lib/connectClient";
import type { PartnerCategory } from "@/lib/types";

type PartnerType = "physiotherapy" | "outdoor" | "class-based" | null;

function partnerType(category: PartnerCategory): PartnerType {
  switch (category) {
    case "Recovery":
      return "physiotherapy";
    case "Laufen":
    case "Calisthenics":
      return "outdoor";
    case "Fitness":
    case "Pilates":
    case "Yoga":
      return "class-based";
    default:
      return null;
  }
}

interface ExtraField {
  label: string;
  placeholder: string;
  multiline?: boolean;
  keyboard?: "phone-pad" | "default";
}

function extraFieldsForType(type: PartnerType): ExtraField[] {
  switch (type) {
    case "physiotherapy":
      return [{ label: "Gesundheitliche Hinweise (freiwillig)", placeholder: "z. B. Knieprobleme, Rückenschmerzen …", multiline: true }];
    case "outdoor":
      return [{ label: "Telefonnummer (optional)", placeholder: "+49 …", keyboard: "phone-pad" }];
    case "class-based":
      return [{ label: "Erfahrungslevel (optional)", placeholder: "Einsteiger / Fortgeschritten / Profi" }];
    default:
      return [];
  }
}

export default function BookScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { partnerId, sessionId } = useLocalSearchParams<{ partnerId: string; sessionId: string }>();
  const { addBooking, addLoopSuggestion, loopSuggestions } = useFoodLoop();
  const { getToken } = useAuth();

  const [confirmed, setConfirmed] = useState(false);
  const [serverBooking, setServerBooking] = useState<ServerBooking | null>(null);
  const [loading, setLoading] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [extraValues, setExtraValues] = useState<string[]>([]);
  const [calState, setCalState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [partnerSheetId, setPartnerSheetId] = useState<string | null>(null);
  const [calMsg, setCalMsg] = useState("");
  const { partners: livePartners } = usePartners();

  const allKnownPartners = useMemo(
    () => [...demoPartners, ...livePartners.filter((lp) => !demoPartners.some((d) => d.id === lp.id))],
    [livePartners],
  );
  const partner = useMemo(
    () => allKnownPartners.find((p) => p.id === partnerId),
    [allKnownPartners, partnerId],
  );
  const session = useMemo(() => partner?.sessions.find((s) => s.id === sessionId), [partner, sessionId]);

  const topPad = Platform.OS === "web" ? 20 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  if (!partner || !session) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <Text style={{ fontFamily: "Inter_500Medium", color: c.secondary }}>Session nicht gefunden.</Text>
        <Pressable onPress={() => router.back()} style={{ marginTop: 12 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", color: c.ink }}>Zurück</Text>
        </Pressable>
      </View>
    );
  }

  const isRemote = partner.distanceKm === 0 || partner.address.startsWith("Online");
  const type = partnerType(partner.category);
  const extraFields = extraFieldsForType(type);
  const bookingPillar = demoPartners.find((p) => p.id === partner.id)?.pillar ?? "move";

  const setExtra = (i: number, v: string) =>
    setExtraValues((prev) => { const next = [...prev]; next[i] = v; return next; });

  /** Auto-create a loop suggestion on booking confirmation (idempotent). */
  const autoAddLoopSuggestion = (dateISO: string) => {
    const pillar = partner.pillar ?? "move";
    const suggestion = buildBookingLoopSuggestion({
      bookingId: `${partner.id}_${session.id}`,
      sessionTitle: session.title,
      partner: partner.name,
      pillar,
      dateISO,
    });
    addLoopSuggestion(suggestion);
  };

  const confirm = async () => {
    tapFeedback();
    setLoading(true);
    setBookingError(null);

    const sessionDate = sessionDateISO(session.dayOffset);
    const notesVal = extraValues[0] ?? undefined;

    const token = await getToken();

    if (token) {
      // Authenticated path: server is authoritative.
      // Only show success if the server actually persisted the booking.
      const booked = await createBooking(token, {
        partnerId: partner.id,
        partnerName: partner.name,
        sessionDate,
        sessionTime: session.time,
        sessionType: session.title,
        notes: notesVal || null,
      });

      if (!booked) {
        setBookingError(
          "Die Buchung konnte nicht gespeichert werden. Bitte prüfe deine Verbindung und versuche es erneut.",
        );
        setLoading(false);
        return;
      }

      // Mirror into local store so offline-views stay consistent
      addBooking({
        partnerId: partner.id,
        partner: partner.name,
        category: partner.category,
        sessionId: session.id,
        sessionTitle: session.title,
        time: session.time,
        dateISO: sessionDate,
      });

      autoAddLoopSuggestion(sessionDate);
      setServerBooking(booked);
      setLoading(false);
      setConfirmed(true);
    } else {
      // Demo / unauthenticated path: local only — clearly no real confirmation code.
      addBooking({
        partnerId: partner.id,
        partner: partner.name,
        category: partner.category,
        sessionId: session.id,
        sessionTitle: session.title,
        time: session.time,
        dateISO: sessionDate,
      });
      autoAddLoopSuggestion(sessionDate);
      setServerBooking(null);
      setLoading(false);
      setConfirmed(true);
    }
  };

  const addToCalendar = async () => {
    if (!partner || !session || calState === "working") return;
    tapFeedback();
    setCalState("working");
    const ev = {
      title: `${session.title} · ${partner.name}`,
      start: dateFromBookingISO(sessionDateISO(session.dayOffset), session.time),
      durationMin: session.durationMin,
      location: partner.address,
      notes: `${partner.category} bei ${partner.name}`,
    };
    const outcome = await addEventToCalendar(ev);
    setCalMsg(calendarOutcomeMessage(outcome, ev.title).body);
    setCalState(outcome.ok ? "done" : "error");
  };

  if (confirmed) {
    const isReal = serverBooking !== null;
    const confirmCode = serverBooking?.confirmationCode ?? null;
    return (
      <View style={[styles.center, { backgroundColor: c.background, paddingHorizontal: 30 }]}>
        <View style={[styles.confirmIcon, { backgroundColor: c.ink }]}>
          <Feather name="check" size={30} color="#fff" />
        </View>
        <Text style={[styles.confirmTitle, { color: c.ink }]}>
          {isReal ? "Session gebucht" : "Demo-Buchung gespeichert"}
        </Text>

        {/* Partner-Kontext-Karte */}
        <View style={[styles.partnerCtxCard, { backgroundColor: c.surface, borderColor: c.border }]}>
          <View style={styles.partnerCtxRow}>
            <View style={[styles.partnerCtxIcon, { backgroundColor: c.surfaceSunken }]}>
              <Feather name={partner.icon as never} size={16} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.partnerCtxName, { color: c.ink }]}>{partner.name}</Text>
              <Text style={[styles.partnerCtxPillar, { color: c.tertiary }]}>
                {partner.category} · {partner.pillar.charAt(0).toUpperCase() + partner.pillar.slice(1)}
              </Text>
            </View>
            <Pressable
              onPress={() => { tapFeedback(); setPartnerSheetId(partner.id); }}
              hitSlop={8}
              style={[styles.partnerCtxLink, { backgroundColor: c.surfaceSunken }]}
            >
              <Feather name="chevron-right" size={16} color={c.ink} />
            </Pressable>
          </View>
          {partner.bio ? (
            <Text style={[styles.partnerCtxBio, { color: c.secondary }]} numberOfLines={2}>
              {partner.bio}
            </Text>
          ) : null}
        </View>
        <PartnerProfileSheet
          visible={partnerSheetId !== null}
          partnerId={partnerSheetId}
          onClose={() => setPartnerSheetId(null)}
          extraPartners={livePartners}
        />

        {confirmCode ? (
          <View style={[styles.codeBox, { backgroundColor: c.surfaceSunken }]}>
            <Text style={[styles.codeLabel, { color: c.secondary }]}>Buchungscode</Text>
            <Text style={[styles.codeValue, { color: c.ink }]}>{confirmCode}</Text>
          </View>
        ) : (
          <View style={[styles.codeBox, { backgroundColor: c.surfaceSunken }]}>
            <Text style={[styles.codeLabel, { color: c.secondary }]}>Demo-Modus</Text>
            <Text style={[styles.codeDemoNote, { color: c.tertiary }]}>
              Kein Server-Buchungscode — nur lokal gespeichert.
            </Text>
          </View>
        )}

        <Text style={[styles.confirmBody, { color: c.tertiary }]}>
          {isReal
            ? isRemote
              ? `Deine Session „${session.title}" mit ${partner.name} am ${sessionDateLabel(session.dayOffset, true)} um ${session.time} Uhr ist beim Partner eingegangen.`
              : `${session.title} bei ${partner.name} – ${sessionDateLabel(session.dayOffset, true)} um ${session.time}. Die Buchung ist eingegangen.`
            : `„${session.title}" bei ${partner.name} wurde lokal gespeichert. Melde dich an, um echte Buchungen zu erstellen.`}
        </Text>

        {/* Primary CTA: server-backed bookings history */}
        <Pressable
          onPress={() => router.push("/bookings" as never)}
          style={[styles.confirmCta, { backgroundColor: c.ink }]}
        >
          <Text style={styles.confirmCtaTxt}>Meine Buchungen</Text>
        </Pressable>

        <Pressable
          onPress={addToCalendar}
          disabled={calState === "working" || calState === "done"}
          style={[
            styles.calBtn,
            { borderColor: c.border },
            calState === "done" && { borderColor: c.ink },
          ]}
        >
          <Feather
            name={calState === "done" ? "check" : "calendar"}
            size={16}
            color={c.ink}
          />
          <Text style={[styles.calBtnTxt, { color: c.ink }]}>
            {calState === "done"
              ? "Im Kalender"
              : calState === "working"
                ? "Wird hinzugefügt …"
                : "Zum Kalender hinzufügen"}
          </Text>
        </Pressable>
        {calMsg ? (
          <Text style={[styles.calMsg, { color: c.tertiary }]}>{calMsg}</Text>
        ) : null}

        {/* Loop-Vorschlag: Buchung im Pillar verfolgen */}
        {(() => {
          if (!partner || !session) return null;
          const partnerData = demoPartners.find((p) => p.id === partner.id);
          const pillar = partnerData?.pillar ?? "move";
          const suggestion = buildBookingLoopSuggestion({
            bookingId: `${partner.id}_${session.id}`,
            sessionTitle: session.title,
            partner: partner.name,
            pillar,
            dateISO: sessionDateISO(session.dayOffset),
          });
          const alreadyAdded = loopSuggestions.some((s) => s.id === suggestion.id);
          if (alreadyAdded) return null;
          return (
            <Pressable
              onPress={() => {
                tapFeedback();
                addLoopSuggestion(suggestion);
                router.push(`/pillar/${pillar}?tab=track` as never);
              }}
              style={[styles.loopCta, { borderColor: c.border, backgroundColor: c.surface }]}
            >
              <Feather name="activity" size={15} color={c.secondary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.loopCtaTxt, { color: c.ink }]}>Im {pillarLabel(pillar)} verfolgen</Text>
                <Text style={[styles.loopCtaSub, { color: c.tertiary }]}>
                  Session im Pillar erfassen — Coach erkennt aktive Loops
                </Text>
              </View>
              <Feather name="chevron-right" size={16} color={c.tertiary} />
            </Pressable>
          );
        })()}

        <Pressable onPress={() => router.dismissTo("/(tabs)/discover" as never)} style={{ marginTop: 14 }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.secondary }}>Fertig</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 60, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.back}>
          <Feather name="chevron-left" size={22} color={c.ink} />
          <Text style={[styles.backTxt, { color: c.ink }]}>Zurück</Text>
        </Pressable>

        <Text style={[styles.title, { color: c.ink }]}>Buchung prüfen</Text>

        <View style={{ marginBottom: 14 }}>
          <ScoreConnectionBadge pillar={bookingPillar} text="Diese Session lässt sich danach im Tracking verfolgen" />
        </View>

        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <Text style={[styles.sessionTitle, { color: c.ink }]}>{session.title}</Text>
          <Text style={[styles.partnerLine, { color: c.secondary }]}>{partner.name} · {partner.category}</Text>
          <View style={[styles.divider, { backgroundColor: c.border }]} />
          <Row icon="calendar" label="Datum" value={sessionDateLabel(session.dayOffset, true)} c={c} />
          <Row icon="clock" label="Uhrzeit" value={`${session.time} · ${session.durationMin} Min`} c={c} />
          <Row icon="activity" label="Intensität" value={session.intensity} c={c} />
          <Row icon={isRemote ? "video" : "map-pin"} label="Ort" value={isRemote ? "Online · Flexibel" : partner.address} c={c} />
          <Row icon="credit-card" label="Preis" value={partner.priceEuro === 0 ? "Gratis" : `€${partner.priceEuro}`} c={c} last />
        </View>

        <View style={[styles.hint, { backgroundColor: c.surfaceSunken }]}>
          <Feather name="info" size={15} color={c.secondary} />
          <Text style={[styles.hintTxt, { color: c.secondary }]}>
            Kostenlose Stornierung bis 24 Stunden vor Beginn.
          </Text>
        </View>

        {extraFields.length > 0 ? (
          <View style={{ marginTop: 18, gap: 14 }}>
            {extraFields.map((f, i) => (
              <View key={f.label}>
                <Text style={[styles.extraLabel, { color: c.secondary }]}>{f.label}</Text>
                <TextInput
                  value={extraValues[i] ?? ""}
                  onChangeText={(v) => setExtra(i, v)}
                  placeholder={f.placeholder}
                  placeholderTextColor={c.tertiary}
                  multiline={f.multiline}
                  keyboardType={f.keyboard ?? "default"}
                  style={[styles.extraInput, { backgroundColor: c.surface, borderColor: c.border, color: c.ink, minHeight: f.multiline ? 72 : undefined }]}
                />
              </View>
            ))}
          </View>
        ) : null}

        {bookingError ? (
          <View style={[styles.errorBox, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
            <Feather name="alert-circle" size={15} color={c.secondary} />
            <Text style={[styles.errorTxt, { color: c.secondary }]}>{bookingError}</Text>
          </View>
        ) : null}

        <Pressable
          onPress={confirm}
          disabled={loading}
          style={[styles.cta, { backgroundColor: c.ink, opacity: loading ? 0.7 : 1 }]}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Text style={styles.ctaTxt}>
                {bookingError ? "Erneut versuchen" : "Verbindlich buchen"}
              </Text>
              <Feather name="arrow-right" size={17} color="#fff" />
            </>
          )}
        </Pressable>
        <Text style={[styles.demoNote, { color: c.tertiary }]}>Demo-Buchung – es entstehen keine Kosten.</Text>

        <View style={{ marginTop: 22 }}>
          <CoreNavBar />
        </View>
      </ScrollView>
    </View>
  );
}

function Row({ icon, label, value, c, last }: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string; value: string;
  c: ReturnType<typeof useColors>; last?: boolean;
}) {
  return (
    <View style={[styles.row, !last && { marginBottom: 14 }]}>
      <Feather name={icon} size={16} color={c.tertiary} />
      <Text style={[styles.rowLabel, { color: c.tertiary }]}>{label}</Text>
      <Text style={[styles.rowValue, { color: c.ink }]} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  back: { flexDirection: "row", alignItems: "center", gap: 2, marginBottom: 14, marginLeft: -6 },
  backTxt: { fontFamily: "Inter_500Medium", fontSize: 16 },
  title: { fontFamily: "Inter_700Bold", fontSize: 28, letterSpacing: -0.5, marginBottom: 18 },
  card: { padding: 20, borderWidth: StyleSheet.hairlineWidth },
  sessionTitle: { fontFamily: "Inter_700Bold", fontSize: 20, letterSpacing: -0.3 },
  partnerLine: { fontFamily: "Inter_400Regular", fontSize: 14, marginTop: 4 },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowLabel: { fontFamily: "Inter_400Regular", fontSize: 14, width: 78 },
  rowValue: { fontFamily: "Inter_600SemiBold", fontSize: 14, flex: 1, textAlign: "right" },
  hint: { flexDirection: "row", gap: 10, padding: 14, borderRadius: 14, marginTop: 16, alignItems: "flex-start" },
  hintTxt: { fontFamily: "Inter_400Regular", fontSize: 12.5, lineHeight: 18, flex: 1 },
  extraLabel: { fontFamily: "Inter_500Medium", fontSize: 12.5, marginBottom: 8 },
  extraInput: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontFamily: "Inter_400Regular", fontSize: 14, textAlignVertical: "top" },
  cta: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 16, borderRadius: 16, marginTop: 22, minHeight: 52 },
  ctaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 16, color: "#fff" },
  demoNote: { fontFamily: "Inter_400Regular", fontSize: 11.5, textAlign: "center", marginTop: 12 },
  confirmIcon: { width: 72, height: 72, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  confirmTitle: { fontFamily: "Inter_700Bold", fontSize: 24, marginTop: 20 },
  partnerCtxCard: { width: "100%", borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 16, marginTop: 16, gap: 8 },
  partnerCtxRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  partnerCtxIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  partnerCtxName: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  partnerCtxPillar: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 1 },
  partnerCtxLink: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  partnerCtxBio: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 18 },
  codeBox: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 14, marginTop: 14, alignItems: "center" },
  codeLabel: { fontFamily: "Inter_400Regular", fontSize: 12 },
  codeValue: { fontFamily: "Inter_700Bold", fontSize: 20, letterSpacing: 3, marginTop: 2 },
  confirmBody: { fontFamily: "Inter_400Regular", fontSize: 14.5, lineHeight: 21, textAlign: "center", marginTop: 12 },
  confirmCta: { paddingHorizontal: 26, paddingVertical: 14, borderRadius: 16, marginTop: 20 },
  confirmCtaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" },
  calBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 12,
  },
  calBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14.5 },
  calMsg: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 10,
    paddingHorizontal: 10,
  },
  codeDemoNote: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    textAlign: "center",
    marginTop: 2,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 14,
  },
  errorTxt: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 18,
    flex: 1,
  },
  loopCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 12,
  },
  loopCtaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  loopCtaSub: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 2 },
});
