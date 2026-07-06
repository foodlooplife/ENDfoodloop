import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  useJoinConnectChallenge,
  useListConnectChallenges,
} from "@workspace/api-client-react";

import { Badge, Card, SectionHeader, tapFeedback, withAlpha } from "@/components/ui";
import { ShareSheetModal } from "@/components/ShareSheetModal";
import { ScoreConnectionBadge } from "@/components/ScoreConnectionBadge";
import { CoreNavBar } from "@/components/CoreNavBar";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { challengeStatus, challengeTargetDays } from "@/lib/community";
import { buildChallengeShareCardPayload } from "@/lib/shareStats";
import type { Challenge, PillarKey } from "@/lib/types";

const PILLAR_KEYS: PillarKey[] = ["recover", "move", "fuel", "mind"];
function normalizePillar(pillar?: string | null): PillarKey {
  return PILLAR_KEYS.includes(pillar as PillarKey) ? (pillar as PillarKey) : "recover";
}

const PILLAR_ICON: Record<PillarKey, React.ComponentProps<typeof Feather>["name"]> = {
  recover: "moon",
  move: "activity",
  fuel: "coffee",
  mind: "wind",
};

const PILLAR_LABEL: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

export default function ChallengeDetailScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    joinedChallenges,
    toggleChallenge,
    challengeCheckins,
    checkInChallenge,
    today,
  } = useFoodLoop();

  const challengesQuery = useListConnectChallenges();
  const joinChallengeMutation = useJoinConnectChallenge();

  const challenge: Challenge | undefined = useMemo(() => {
    const item = challengesQuery.data?.challenges.find((x) => x.id === id);
    if (!item) return undefined;
    return {
      id: item.id,
      title: item.title,
      detail: item.description ?? "",
      pillar: normalizePillar(item.pillar),
      participants: item.memberCount,
    };
  }, [challengesQuery.data, id]);

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const joined = !!challenge && joinedChallenges.includes(challenge.id);
  const dates = challenge
    ? challengeCheckins.filter((x) => x.challengeId === challenge.id).map((x) => x.date)
    : [];
  const st = challenge ? challengeStatus(challenge, dates, joined, today.date) : null;
  const targetDays = challenge ? challengeTargetDays(challenge) : 0;

  const [showShareModal, setShowShareModal] = useState(false);

  const shareCard = useMemo(() => {
    if (!challenge || !st) return null;
    return buildChallengeShareCardPayload({
      title: challenge.title,
      pillar: challenge.pillar,
      progress: joined ? Math.round((st.daysLogged / Math.max(1, st.targetDays)) * 100) : 0,
      daysLogged: st.daysLogged,
      targetDays: targetDays,
      remainingDays: st.remainingDays,
    });
  }, [challenge, joined, st, targetDays]);

  const handleShare = useCallback(() => {
    tapFeedback();
    setShowShareModal(true);
  }, []);

  if (challengesQuery.isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, alignItems: "center", justifyContent: "center", padding: 24 }}>
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 15, color: c.secondary }}>
          Lade Challenge …
        </Text>
      </View>
    );
  }

  if (!challenge || !st || !shareCard) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, alignItems: "center", justifyContent: "center", padding: 24 }}>
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 15, color: c.secondary }}>
          Challenge nicht gefunden.
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 100, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={[styles.icon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
            <Feather name={PILLAR_ICON[challenge.pillar]} size={22} color={c.ink} />
          </View>
          <Badge label={PILLAR_LABEL[challenge.pillar]} color={c.ink} />
          <View style={{ flex: 1 }} />
          <Pressable
            onPress={handleShare}
            hitSlop={10}
            accessibilityLabel="Challenge teilen"
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
          >
            <Feather name="share-2" size={18} color={c.secondary} />
          </Pressable>
        </View>

        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 26, color: c.ink, letterSpacing: -0.5, marginTop: 14 }}>
          {challenge.title}
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 8, lineHeight: 21 }}>
          {challenge.detail}
        </Text>

        <View style={{ marginTop: 14 }}>
          <ScoreConnectionBadge pillar={challenge.pillar} text="Diese Challenge wirkt auf diese Säule" />
        </View>

        <View style={{ flexDirection: "row", gap: 16, marginTop: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Feather name="users" size={14} color={c.tertiary} />
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
              {challenge.participants.toLocaleString("de-DE")} dabei
            </Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Feather name="clock" size={14} color={c.tertiary} />
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
              {st.targetDays} Tage
            </Text>
          </View>
        </View>

        {/* Progress hero */}
        {joined ? (
          <Card style={{ marginTop: 18, backgroundColor: c.ink }}>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: withAlpha("#FFFFFF", 0.7) }}>
              Dein Fortschritt
            </Text>
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 4 }}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 40, color: "#fff", letterSpacing: -1, fontVariant: ["tabular-nums"] }}>
                {st.progress}%
              </Text>
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: withAlpha("#FFFFFF", 0.7), marginBottom: 9 }}>
                {st.daysLogged}/{st.targetDays} Tage
              </Text>
            </View>
            <View style={{ marginTop: 12, height: 8, borderRadius: 4, backgroundColor: withAlpha("#FFFFFF", 0.18), overflow: "hidden" }}>
              <View style={{ width: `${st.progress}%`, height: "100%", backgroundColor: "#fff" }} />
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 }}>
              <Feather name="award" size={14} color={withAlpha("#FFFFFF", 0.8)} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: withAlpha("#FFFFFF", 0.8) }}>
                {st.rewardPoints} Punkte bei Abschluss
              </Text>
            </View>
          </Card>
        ) : null}

        {/* Check-in / join CTA */}
        {!joined ? (
          <Pressable
            onPress={() => {
              tapFeedback();
              toggleChallenge(challenge.id);
              joinChallengeMutation.mutate({ id: challenge.id });
            }}
            style={{ marginTop: 16, backgroundColor: c.ink, paddingVertical: 15, borderRadius: 999, alignItems: "center" }}
          >
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>
              Challenge beitreten
            </Text>
          </Pressable>
        ) : st.completed ? (
          <View style={{ marginTop: 16, backgroundColor: withAlpha(c.ink, 0.06), borderRadius: 999, paddingVertical: 15, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8 }}>
            <Feather name="check-circle" size={18} color={c.ink} />
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
              Abgeschlossen — stark!
            </Text>
          </View>
        ) : st.checkedInToday ? (
          <View style={{ marginTop: 16, backgroundColor: withAlpha(c.ink, 0.06), borderRadius: 999, paddingVertical: 15, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8 }}>
            <Feather name="check" size={18} color={c.ink} />
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
              Heute eingecheckt · {st.remainingDays} Tage übrig
            </Text>
          </View>
        ) : (
          <Pressable
            onPress={() => { tapFeedback(); checkInChallenge(challenge.id); }}
            style={{ marginTop: 16, backgroundColor: c.ink, paddingVertical: 15, borderRadius: 999, alignItems: "center" }}
          >
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>
              Heute einchecken
            </Text>
          </Pressable>
        )}

        {joined ? (
          <Pressable
            onPress={() => { tapFeedback(); toggleChallenge(challenge.id); }}
            style={{ marginTop: 10, alignSelf: "center" }}
          >
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary }}>
              Challenge verlassen
            </Text>
          </Pressable>
        ) : null}

        {/* Day grid */}
        {joined ? (
          <>
            <View style={{ height: 26 }} />
            <SectionHeader title="Deine Check-ins" />
            <Card>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {Array.from({ length: st.targetDays }).map((_, i) => {
                  const done = i < st.daysLogged;
                  return (
                    <View
                      key={i}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: done ? c.ink : withAlpha(c.ink, 0.06),
                      }}
                    >
                      {done ? (
                        <Feather name="check" size={15} color="#fff" />
                      ) : (
                        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary }}>
                          {i + 1}
                        </Text>
                      )}
                    </View>
                  );
                })}
              </View>
            </Card>
          </>
        ) : null}

        <Pressable onPress={() => { tapFeedback(); router.back(); }} style={{ marginTop: 22, alignSelf: "center" }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>
            Zurück zur Community
          </Text>
        </Pressable>

        <View style={{ marginTop: 18 }}>
          <CoreNavBar />
        </View>
      </ScrollView>

      {/* Challenge Share Modal */}
      <ShareSheetModal
        visible={showShareModal}
        onClose={() => setShowShareModal(false)}
        card={shareCard}
        title="Challenge teilen"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { width: 48, height: 48, borderRadius: 15, alignItems: "center", justifyContent: "center" },
});
