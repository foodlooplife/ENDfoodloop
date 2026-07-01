import { Feather } from "@expo/vector-icons";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import { router } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  Alert,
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

import { Badge, Card, SectionHeader, tapFeedback, withAlpha } from "@/components/ui";
import { ShareCardView } from "@/components/ShareCardView";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { useWeeklyPulse } from "@/hooks/useWeeklyPulse";
import type { ChallengeShareData, ScoreShareData } from "@/lib/shareCard";
import { challengeShareText, scoreShareText } from "@/lib/shareCard";
import {
  buildLeaderboard,
  challengeStatus,
  challengeTargetDays,
  COMMUNITY_GUIDELINES,
  realBuddyFlame,
  REPORT_REASONS,
  sharedFlame,
  type RpiBand,
} from "@/lib/community";
import { formatCode } from "@/lib/buddyInvite";
import { demoBuddies, demoChallenges, demoFeed } from "@/lib/demoData";
import { rankBuddies } from "@/lib/loopMatch";
import type { PillarKey } from "@/lib/types";

const PILLAR_ICON: Record<PillarKey, React.ComponentProps<typeof Feather>["name"]> = {
  recover: "moon",
  move: "activity",
  fuel: "coffee",
  mind: "wind",
};

const BAND_LABEL: Record<RpiBand, string> = {
  elite: "Spitzenform",
  strong: "Stark",
  rising: "Im Aufwind",
  steady: "Konstant",
};

function TrendIcon({ trend, color }: { trend: "up" | "flat" | "down"; color: string }) {
  const name = trend === "up" ? "trending-up" : trend === "down" ? "trending-down" : "minus";
  return <Feather name={name} size={13} color={color} />;
}

const PILLAR_LABEL_DE: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

export default function CommunityScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const weeklyPulse = useWeeklyPulse();
  const {
    profile,
    rpi,
    score,
    leaderboardOptIn,
    setLeaderboardOptIn,
    joinedChallenges,
    toggleChallenge,
    challengeCheckins,
    reportedPosts,
    reportPost,
    today,
    myInviteCode,
    realBuddies,
    connectBuddy,
    disconnectBuddy,
    confirmBuddyCheckin,
  } = useFoodLoop();

  const [reportFor, setReportFor] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Compute top pillar for streak share card
  const streakTopPillar = useMemo<PillarKey>(() => {
    const keys: PillarKey[] = ["recover", "move", "fuel", "mind"];
    return keys.reduce((best, pk) =>
      score.pillars[pk].score > score.pillars[best].score ? pk : best,
      keys[0],
    );
  }, [score.pillars]);

  // Whether streak is exactly at a milestone boundary (show once per milestone)
  const STREAK_MILESTONES = [7, 14, 30] as const;
  const atStreakMilestone = STREAK_MILESTONES.includes(rpi.streak as (typeof STREAK_MILESTONES)[number])
    || (rpi.streak > 30 && rpi.streak % 30 === 0);

  // ── Share state ────────────────────────────────────────────────────────────
  const challengeShareCardRef = useRef<View>(null);
  const streakShareCardRef = useRef<View>(null);
  const [showChallengeShare, setShowChallengeShare] = useState(false);
  const [challengeShareData, setChallengeShareData] = useState<ChallengeShareData | null>(null);
  const [showStreakShare, setShowStreakShare] = useState(false);

  // Invite flow state
  const [showInvite, setShowInvite] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [connectError, setConnectError] = useState<string | null>(null);

  const leaderboard = useMemo(
    () => buildLeaderboard(rpi, profile.displayName),
    [rpi, profile.displayName],
  );
  const demoBuddiesSorted = useMemo(() => rankBuddies(demoBuddies, profile).slice(0, 3), [profile]);

  const visibleFeed = demoFeed.filter((p) => !reportedPosts.includes(p.id));

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const handleReport = (postId: string, reason: string) => {
    tapFeedback();
    reportPost(postId);
    setReportFor(null);
    setToast(`Danke — Beitrag gemeldet (${reason}). Er wird ausgeblendet und geprüft.`);
  };

  const handleShareCode = async () => {
    tapFeedback();
    const msg = `Verbinde dich mit mir als Tandem-Buddy in FoodLoop!\nMein Einladungscode: ${myInviteCode}\n\nGib ihn in der App unter Community → Tandem ein.`;
    if (Platform.OS === "web") {
      try {
        await navigator.clipboard.writeText(myInviteCode);
        setToast("Code kopiert — schick ihn deinem Buddy!");
      } catch {
        setToast(`Dein Code: ${myInviteCode}`);
      }
    } else {
      try {
        await Share.share({ message: msg, title: "FoodLoop Tandem-Einladung" });
      } catch {
        // user cancelled or share failed — silently ignore
      }
    }
  };

  const handleConnect = () => {
    tapFeedback();
    setConnectError(null);
    const result = connectBuddy(codeInput, nameInput);
    if (result === "invalid_code") {
      setConnectError("Kein gültiger Code — bitte prüfe ob er 8 Zeichen hat.");
      return;
    }
    if (result === "already_connected") {
      setConnectError("Ihr seid schon verbunden.");
      return;
    }
    const name = nameInput.trim() || "Buddy";
    setToast(`Verbunden mit ${name}! 🎉 Eure geteilte Flamme startet heute.`);
    setShowInvite(false);
    setCodeInput("");
    setNameInput("");
  };

  const handleConfirmCheckin = (buddyId: string, buddyName: string) => {
    tapFeedback();
    const ok = confirmBuddyCheckin(buddyId);
    if (ok) {
      setToast(`${buddyName} heute bestätigt — eure Flamme brennt weiter!`);
    } else {
      setToast("Heute schon bestätigt.");
    }
  };

  const handleDisconnect = (buddyId: string, buddyName: string) => {
    if (Platform.OS === "web") {
      if (!window.confirm(`Verbindung mit ${buddyName} trennen?`)) return;
      tapFeedback();
      disconnectBuddy(buddyId);
    } else {
      Alert.alert(
        "Verbindung trennen?",
        `Die geteilte Flamme mit ${buddyName} erlischt.`,
        [
          { text: "Abbrechen", style: "cancel" },
          {
            text: "Trennen",
            style: "destructive",
            onPress: () => {
              tapFeedback();
              disconnectBuddy(buddyId);
            },
          },
        ],
      );
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 60, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
          Community
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 6, lineHeight: 20 }}>
          Vergleiche deinen Fortschritt fair — über deine eigene Verbesserung, nie über absolute Gesundheitswerte.
        </Text>

        {/* RPI hero */}
        <Card style={{ marginTop: 18, backgroundColor: c.ink }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: withAlpha("#FFFFFF", 0.7) }}>
              Dein Relative Performance Index
            </Text>
            <Badge label={BAND_LABEL[rpi.band]} color="#fff" />
          </View>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10, marginTop: 4 }}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 44, color: "#fff", letterSpacing: -1, fontVariant: ["tabular-nums"] }}>
              {rpi.rpi}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 10 }}>
              <Feather
                name={rpi.improvementPct >= 0 ? "trending-up" : "trending-down"}
                size={14}
                color={withAlpha("#FFFFFF", 0.8)}
              />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: withAlpha("#FFFFFF", 0.8), fontVariant: ["tabular-nums"] }}>
                {rpi.improvementPct > 0 ? "+" : ""}{rpi.improvementPct} %
              </Text>
            </View>
          </View>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: withAlpha("#FFFFFF", 0.75), lineHeight: 19, marginTop: 2 }}>
            {rpi.summary}
          </Text>
          <View style={{ flexDirection: "row", gap: 18, marginTop: 14 }}>
            <View>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: "#fff", fontVariant: ["tabular-nums"] }}>
                {rpi.streak}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: withAlpha("#FFFFFF", 0.6) }}>
                Tage Serie
              </Text>
            </View>
            <View>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: "#fff", fontVariant: ["tabular-nums"] }}>
                ×{rpi.consistencyMult.toFixed(2)}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: withAlpha("#FFFFFF", 0.6) }}>
                Konsistenz
              </Text>
            </View>
            <View>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: "#fff", fontVariant: ["tabular-nums"] }}>
                {rpi.recoveryAdj > 0 ? "+" : ""}{rpi.recoveryAdj}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: withAlpha("#FFFFFF", 0.6) }}>
                Recovery
              </Text>
            </View>
          </View>
        </Card>

        {toast ? (
          <View style={{ marginTop: 12, backgroundColor: withAlpha(c.ink, 0.06), borderRadius: c.radius, padding: 14, flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
            <Feather name="info" size={16} color={c.ink} style={{ marginTop: 1 }} />
            <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink, lineHeight: 18 }}>
              {toast}
            </Text>
            <Pressable onPress={() => setToast(null)} hitSlop={8}>
              <Feather name="x" size={15} color={c.tertiary} />
            </Pressable>
          </View>
        ) : null}

        {/* Streak milestone share prompt — only on exact milestone days */}
        {atStreakMilestone ? (
          <Pressable
            onPress={() => { tapFeedback(); setShowStreakShare(true); }}
            style={({ pressed }) => [{
              marginTop: 10,
              flexDirection: "row" as const,
              alignItems: "center" as const,
              gap: 10,
              backgroundColor: withAlpha(c.ink, 0.04),
              borderRadius: 14,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: c.border,
              paddingHorizontal: 14,
              paddingVertical: 11,
              opacity: pressed ? 0.8 : 1,
            }]}
          >
            <Feather name="zap" size={15} color={c.ink} />
            <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink }}>
              {rpi.streak} Tage Serie — teile deinen Meilenstein
            </Text>
            <Feather name="share-2" size={14} color={c.tertiary} />
          </Pressable>
        ) : null}

        {/* Wrapped CTA */}
        <Pressable
          onPress={() => { tapFeedback(); router.push("/wrapped"); }}
          style={({ pressed }) => [{ marginTop: 14, opacity: pressed ? 0.85 : 1 }]}
        >
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
            <View style={[styles.icon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
              <Feather name="gift" size={20} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                FoodLoop Wrapped
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 2, lineHeight: 17 }}>
                Dein Jahr in Zahlen — teilbar, deterministisch berechnet.
              </Text>
            </View>
            <Feather name="chevron-right" size={20} color={c.tertiary} />
          </Card>
        </Pressable>

        {/* Leaderboard */}
        <View style={{ height: 26 }} />
        <SectionHeader title="RPI-Bestenliste" />
        {!leaderboardOptIn ? (
          <Card>
            <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
              <Feather name="lock" size={18} color={c.ink} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                  Privatsphäre zuerst
                </Text>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 4, lineHeight: 19 }}>
                  Die Bestenliste vergleicht nur deinen relativen Fortschritt (RPI) — niemals absolute Gesundheitswerte. Du entscheidest, ob du teilnimmst.
                </Text>
                <Pressable
                  onPress={() => { tapFeedback(); setLeaderboardOptIn(true); }}
                  style={{ marginTop: 12, backgroundColor: c.ink, paddingVertical: 11, borderRadius: 999, alignItems: "center" }}
                >
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>
                    Anonym teilnehmen
                  </Text>
                </Pressable>
              </View>
            </View>
          </Card>
        ) : (
          <>
            <Card style={{ paddingVertical: 4 }}>
              {leaderboard.slice(0, 10).map((e, i) => (
                <View
                  key={e.id}
                  style={[
                    styles.lbRow,
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
                    e.isYou && { backgroundColor: withAlpha(c.ink, 0.05) },
                  ]}
                >
                  <Text style={{ width: 26, fontFamily: "Inter_700Bold", fontSize: 14, color: e.rank <= 3 ? c.ink : c.tertiary, fontVariant: ["tabular-nums"] }}>
                    {e.rank}
                  </Text>
                  <View style={[styles.avatar, { backgroundColor: e.isYou ? c.ink : withAlpha(c.ink, 0.08) }]}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: e.isYou ? "#fff" : c.ink }}>
                      {e.initial}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: e.isYou ? "Inter_700Bold" : "Inter_600SemiBold", fontSize: 14, color: c.ink }} numberOfLines={1}>
                      {e.isYou ? "Du" : e.name}
                    </Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 1 }}>
                      <Feather name="zap" size={10} color={c.tertiary} />
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
                        {e.streak} Tage Serie
                      </Text>
                    </View>
                  </View>
                  <TrendIcon trend={e.trend} color={c.tertiary} />
                  <Text style={{ width: 38, textAlign: "right", fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink, fontVariant: ["tabular-nums"] }}>
                    {e.rpi}
                  </Text>
                </View>
              ))}
            </Card>
            <Pressable onPress={() => { tapFeedback(); setLeaderboardOptIn(false); }} style={{ marginTop: 10, alignSelf: "flex-start" }}>
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary }}>
                Aus der Bestenliste austreten
              </Text>
            </Pressable>
          </>
        )}

        {/* Community Weekly Pulse */}
        <View style={{ height: 26 }} />
        <SectionHeader title="Aktiv diese Woche" />
        <Card>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginBottom: 12, lineHeight: 17 }}>
            Welche Bereiche die Community gerade pusht — anonym, aggregiert.
          </Text>
          {weeklyPulse.pillars.map((entry) => (
            <View key={entry.pillar} style={{ marginBottom: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 5 }}>
                <Feather
                  name={PILLAR_ICON[entry.pillar]}
                  size={13}
                  color={c.secondary}
                />
                <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink }}>
                  {PILLAR_LABEL_DE[entry.pillar]}
                </Text>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, fontVariant: ["tabular-nums"] }}>
                  {entry.count}
                </Text>
              </View>
              <View style={{ height: 5, borderRadius: 3, backgroundColor: withAlpha(c.ink, 0.08), overflow: "hidden" }}>
                <View style={{ width: `${entry.pct}%`, height: "100%", backgroundColor: c.ink }} />
              </View>
            </View>
          ))}
        </Card>

        {/* Challenges */}
        <View style={{ height: 26 }} />
        <SectionHeader title="Challenges" />
        <View style={{ gap: 12 }}>
          {demoChallenges.map((ch) => {
            const joined = joinedChallenges.includes(ch.id);
            const dates = challengeCheckins.filter((x) => x.challengeId === ch.id).map((x) => x.date);
            const st = challengeStatus(ch, dates, joined, today.date);
            const pct = joined ? st.progress : ch.progress;
            return (
              <Pressable
                key={ch.id}
                onPress={() => { tapFeedback(); router.push(`/challenge/${ch.id}`); }}
                style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1 }]}
              >
                <Card>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <View style={[styles.icon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
                      <Feather name={PILLAR_ICON[ch.pillar]} size={18} color={c.ink} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                        {ch.title}
                      </Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
                        {ch.participants.toLocaleString("de-DE")} dabei · {challengeTargetDays(ch)} Tage
                      </Text>
                    </View>
                    {joined ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Badge label="Dabei" color={c.ink} />
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            tapFeedback();
                            const cDates = challengeCheckins.filter((x) => x.challengeId === ch.id).map((x) => x.date);
                            const cSt = challengeStatus(ch, cDates, true, today.date);
                            const tDays = challengeTargetDays(ch);
                            const data: ChallengeShareData = {
                              kind: "challenge",
                              title: ch.title,
                              pillar: ch.pillar,
                              progress: Math.round((cSt.daysLogged / Math.max(1, cSt.targetDays)) * 100),
                              daysLogged: cSt.daysLogged,
                              targetDays: tDays,
                              remainingDays: cSt.remainingDays,
                            };
                            setChallengeShareData(data);
                            setShowChallengeShare(true);
                          }}
                          hitSlop={8}
                        >
                          <Feather name="share-2" size={16} color={c.tertiary} />
                        </Pressable>
                      </View>
                    ) : (
                      <Feather name="chevron-right" size={20} color={c.tertiary} />
                    )}
                  </View>
                  <View style={{ marginTop: 12, height: 6, borderRadius: 3, backgroundColor: withAlpha(c.ink, 0.08), overflow: "hidden" }}>
                    <View style={{ width: `${pct}%`, height: "100%", backgroundColor: c.ink }} />
                  </View>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.tertiary, marginTop: 6 }}>
                    {joined ? `Dein Fortschritt: ${st.daysLogged}/${st.targetDays} Tage` : `Community: ${ch.progress} %`}
                  </Text>
                </Card>
              </Pressable>
            );
          })}
        </View>

        {/* Tandem / Shared flame */}
        <View style={{ height: 26 }} />
        <SectionHeader title="Tandem — geteilte Flamme" />

        {/* My invite code + connect CTA */}
        <Card style={{ marginBottom: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={[styles.icon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
              <Feather name="user-plus" size={18} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                Freund einladen
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 2, lineHeight: 17 }}>
                Teile deinen Code oder gib den Code deines Buddys ein.
              </Text>
            </View>
          </View>

          {/* My code row */}
          <View style={{ marginTop: 14, flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1, backgroundColor: withAlpha(c.ink, 0.05), borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14 }}>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, marginBottom: 3 }}>
                Dein Einladungscode
              </Text>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink, letterSpacing: 2 }}>
                {formatCode(myInviteCode)}
              </Text>
            </View>
            <Pressable
              onPress={handleShareCode}
              style={({ pressed }) => [{
                backgroundColor: c.ink,
                borderRadius: 10,
                paddingVertical: 10,
                paddingHorizontal: 16,
                opacity: pressed ? 0.8 : 1,
              }]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Feather name={Platform.OS === "web" ? "copy" : "share-2"} size={15} color="#fff" />
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>
                  {Platform.OS === "web" ? "Kopieren" : "Teilen"}
                </Text>
              </View>
            </Pressable>
          </View>

          {/* Toggle connect form */}
          <Pressable
            onPress={() => { tapFeedback(); setShowInvite((v) => !v); setConnectError(null); }}
            style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 6 }}
          >
            <Feather name={showInvite ? "chevron-up" : "chevron-down"} size={15} color={c.tertiary} />
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>
              {showInvite ? "Abbrechen" : "Code eines Freunds eingeben"}
            </Text>
          </Pressable>

          {showInvite ? (
            <View style={{ marginTop: 12, gap: 10 }}>
              <TextInput
                value={codeInput}
                onChangeText={(t) => { setCodeInput(t); setConnectError(null); }}
                placeholder="XXXX-XXXX"
                placeholderTextColor={c.tertiary}
                autoCapitalize="characters"
                autoCorrect={false}
                style={{
                  fontFamily: "Inter_600SemiBold",
                  fontSize: 18,
                  color: c.ink,
                  letterSpacing: 2,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: connectError ? "#888" : c.border,
                  borderRadius: 10,
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                  backgroundColor: withAlpha(c.ink, 0.03),
                }}
              />
              <TextInput
                value={nameInput}
                onChangeText={setNameInput}
                placeholder="Name deines Buddys"
                placeholderTextColor={c.tertiary}
                autoCorrect={false}
                style={{
                  fontFamily: "Inter_400Regular",
                  fontSize: 15,
                  color: c.ink,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: c.border,
                  borderRadius: 10,
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                  backgroundColor: withAlpha(c.ink, 0.03),
                }}
              />
              {connectError ? (
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary }}>
                  {connectError}
                </Text>
              ) : null}
              <Pressable
                onPress={handleConnect}
                style={({ pressed }) => [{
                  backgroundColor: c.ink,
                  borderRadius: 10,
                  paddingVertical: 12,
                  alignItems: "center",
                  opacity: pressed ? 0.8 : 1,
                }]}
              >
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>
                  Verbinden
                </Text>
              </Pressable>
            </View>
          ) : null}
        </Card>

        {/* Real buddies */}
        {realBuddies.length > 0 ? (
          <View style={{ gap: 12, marginBottom: 12 }}>
            {realBuddies.map((b) => {
              const flame = realBuddyFlame(b, rpi.streak, today.date);
              const checkedToday = b.checkinDates.includes(today.date);
              return (
                <Card key={b.id}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                    <View style={[styles.avatar, { width: 44, height: 44, borderRadius: 14, backgroundColor: c.ink }]}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: "#fff" }}>
                        {b.initial}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                          {b.name}
                        </Text>
                        <Badge label="Echt" color={c.ink} />
                      </View>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 2 }}>
                        Verbunden seit {b.connectedAt}
                      </Text>
                    </View>
                    <View style={{ alignItems: "center", minWidth: 56 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                        <Feather name="zap" size={15} color={c.ink} />
                        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, fontVariant: ["tabular-nums"] }}>
                          {flame.sharedStreak}
                        </Text>
                      </View>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 10, color: c.tertiary, marginTop: 1 }}>
                        {flame.label}
                      </Text>
                    </View>
                  </View>

                  {/* Buddy streak details */}
                  <View style={{ marginTop: 12, flexDirection: "row", gap: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.tertiary }}>
                        Deine Serie
                      </Text>
                      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink, marginTop: 2, fontVariant: ["tabular-nums"] }}>
                        {rpi.streak} Tage
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.tertiary }}>
                        Buddy bestätigt
                      </Text>
                      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink, marginTop: 2, fontVariant: ["tabular-nums"] }}>
                        {flame.buddyStreak} Tage
                      </Text>
                    </View>
                  </View>

                  {/* Confirm buddy check-in */}
                  <View style={{ marginTop: 10, flexDirection: "row", gap: 8 }}>
                    <Pressable
                      onPress={() => handleConfirmCheckin(b.id, b.name)}
                      style={({ pressed }) => [{
                        flex: 1,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                        backgroundColor: checkedToday ? withAlpha(c.ink, 0.07) : c.ink,
                        borderRadius: 10,
                        paddingVertical: 10,
                        opacity: pressed ? 0.8 : 1,
                      }]}
                    >
                      <Feather
                        name={checkedToday ? "check-circle" : "zap"}
                        size={14}
                        color={checkedToday ? c.ink : "#fff"}
                      />
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: checkedToday ? c.ink : "#fff" }}>
                        {checkedToday ? "Heute bestätigt" : "Buddy hat eingecheckt"}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleDisconnect(b.id, b.name)}
                      style={({ pressed }) => [{
                        width: 42,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: withAlpha(c.ink, 0.06),
                        borderRadius: 10,
                        opacity: pressed ? 0.7 : 1,
                      }]}
                    >
                      <Feather name="user-x" size={16} color={c.secondary} />
                    </Pressable>
                  </View>
                </Card>
              );
            })}
          </View>
        ) : null}

        {/* Demo buddies */}
        <View style={{ gap: 12 }}>
          {realBuddies.length === 0 ? (
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginBottom: 6, lineHeight: 18 }}>
              Noch keine echten Buddys — lade einen Freund ein oder gib seinen Code ein. Hier sind Vorschläge basierend auf deinem Profil:
            </Text>
          ) : (
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary, marginBottom: 6 }}>
              Weitere Vorschläge
            </Text>
          )}
          {demoBuddiesSorted.map((b) => {
            const flame = sharedFlame(b, rpi.streak);
            return (
              <Card key={b.id} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                <View style={[styles.avatar, { width: 44, height: 44, borderRadius: 14, backgroundColor: withAlpha(c.ink, 0.08) }]}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>
                    {b.initial}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                    {b.name}
                  </Text>
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 2 }} numberOfLines={1}>
                    {b.sharedActivity} · {b.goal}
                  </Text>
                </View>
                <View style={{ alignItems: "center", minWidth: 56 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                    <Feather name="zap" size={15} color={c.ink} />
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, fontVariant: ["tabular-nums"] }}>
                      {flame.sharedStreak}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 10, color: c.tertiary, marginTop: 1 }}>
                    {flame.label}
                  </Text>
                </View>
              </Card>
            );
          })}
        </View>

        {/* Community feed with moderation */}
        <View style={{ height: 26 }} />
        <SectionHeader title="Aus der Community" />
        <View style={{ gap: 12 }}>
          {visibleFeed.map((p) => (
            <Card key={p.id}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={[styles.avatar, { backgroundColor: withAlpha(c.ink, 0.08) }]}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                    {p.initial}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
                    {p.author}
                  </Text>
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
                    {p.timeAgo}
                  </Text>
                </View>
                <Pressable
                  onPress={() => { tapFeedback(); setReportFor(reportFor === p.id ? null : p.id); }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Beitrag melden"
                >
                  <Feather name="flag" size={16} color={c.tertiary} />
                </Pressable>
              </View>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.ink, lineHeight: 20, marginTop: 10 }}>
                {p.text}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}>
                <Badge label={p.metric} color={c.ink} />
              </View>
              {reportFor === p.id ? (
                <View style={{ marginTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, paddingTop: 12 }}>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary, marginBottom: 8 }}>
                    Warum meldest du diesen Beitrag?
                  </Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {REPORT_REASONS.map((r) => (
                      <Pressable
                        key={r.id}
                        onPress={() => handleReport(p.id, r.label)}
                        style={{ borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 }}
                      >
                        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.ink }}>
                          {r.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}
            </Card>
          ))}
        </View>

        {/* Guidelines */}
        <View style={{ height: 26 }} />
        <SectionHeader title="Community-Richtlinien" />
        <Card style={{ gap: 10 }}>
          {COMMUNITY_GUIDELINES.map((g, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
              <Feather name="check" size={15} color={c.ink} style={{ marginTop: 2 }} />
              <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 19 }}>
                {g}
              </Text>
            </View>
          ))}
        </Card>

        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 16, lineHeight: 16 }}>
          Einladungscodes sind lokal — ohne Server-Synchronisation. Echte Buddys werden auf diesem Gerät gespeichert und bleiben nach einem Demo-Reset erhalten.
        </Text>
      </ScrollView>

      {/* Challenge Share Modal */}
      {challengeShareData ? (
        <CommunityShareModal
          visible={showChallengeShare}
          onClose={() => setShowChallengeShare(false)}
          cardRef={challengeShareCardRef}
          data={challengeShareData}
          title="Challenge teilen"
          c={c}
          insets={insets}
        />
      ) : null}

      {/* Streak Share Modal */}
      <CommunityShareModal
        visible={showStreakShare}
        onClose={() => setShowStreakShare(false)}
        cardRef={streakShareCardRef}
        data={{
          kind: "score",
          total: Math.round(score.total),
          topPillar: streakTopPillar,
          topPillarScore: Math.round(score.pillars[streakTopPillar].score),
          streakDays: rpi.streak,
          name: profile.displayName ?? "Ich",
        } as ScoreShareData}
        title={`${rpi.streak} Tage Serie teilen`}
        c={c}
        insets={insets}
      />
    </View>
  );
}

// ── Shared share-sheet modal ───────────────────────────────────────────────
type CommunityShareModalProps = {
  visible: boolean;
  onClose: () => void;
  cardRef: React.RefObject<View | null>;
  data: import("@/lib/shareCard").ShareData;
  title: string;
  c: ReturnType<typeof import("@/hooks/useColors").useColors>;
  insets: { bottom: number };
};

function CommunityShareModal({ visible, onClose, cardRef, data, title, c, insets }: CommunityShareModalProps) {
  const doShare = useCallback(async () => {
    try {
      if (Platform.OS !== "web" && cardRef.current) {
        const uri = await captureRef(cardRef, { format: "png", quality: 1 });
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: title, UTI: "public.png" });
          onClose();
          return;
        }
      }
      const text = data.kind === "challenge"
        ? (import("@/lib/shareCard").then(({ challengeShareText }) => challengeShareText(data as import("@/lib/shareCard").ChallengeShareData)))
        : (import("@/lib/shareCard").then(({ scoreShareText }) => scoreShareText(data as import("@/lib/shareCard").ScoreShareData)));
      const msg = await text;
      await Share.share({ message: msg, title });
      onClose();
    } catch {
      onClose();
    }
  }, [cardRef, data, title, onClose]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" }}
        onPress={onClose}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={{
            backgroundColor: c.background,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            padding: 24,
            paddingBottom: insets.bottom + 24,
            alignItems: "center",
            gap: 20,
          }}
        >
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.border }} />
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3 }}>
            {title}
          </Text>
          <ShareCardView ref={cardRef} data={data} />
          <Pressable
            onPress={doShare}
            style={({ pressed }) => ({
              backgroundColor: c.ink,
              borderRadius: 999,
              paddingVertical: 14,
              paddingHorizontal: 48,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>
              Teilen
            </Text>
          </Pressable>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>
              Abbrechen
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  icon: { width: 44, height: 44, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  avatar: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  lbRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 12 },
});
