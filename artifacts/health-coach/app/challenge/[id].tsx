import { Feather } from "@expo/vector-icons";
import * as Sharing from "expo-sharing";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { captureRef } from "react-native-view-shot";

import { Badge, Card, SectionHeader, tapFeedback, withAlpha } from "@/components/ui";
import { SocialShareCard, SocialShareCardPreview, SOCIAL_CARD_W } from "@/components/SocialShareCard";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { challengeFeed, challengeStatus, challengeTargetDays } from "@/lib/community";
import { demoChallenges } from "@/lib/demoData";
import { buildChallengeShareCardPayload, shareCardText } from "@/lib/shareStats";
import type { PillarKey } from "@/lib/types";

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

  const challenge = useMemo(() => demoChallenges.find((x) => x.id === id), [id]);

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  if (!challenge) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, alignItems: "center", justifyContent: "center", padding: 24 }}>
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 15, color: c.secondary }}>
          Challenge nicht gefunden.
        </Text>
      </View>
    );
  }

  const joined = joinedChallenges.includes(challenge.id);
  const dates = challengeCheckins.filter((x) => x.challengeId === challenge.id).map((x) => x.date);
  const st = challengeStatus(challenge, dates, joined, today.date);
  const feed = challengeFeed(challenge, 5);
  const targetDays = challengeTargetDays(challenge);

  const shareCardRef = useRef<View>(null);
  const [showShareModal, setShowShareModal] = useState(false);

  const shareCard = useMemo(() => buildChallengeShareCardPayload({
    title: challenge.title,
    pillar: challenge.pillar,
    progress: joined ? Math.round((st.daysLogged / Math.max(1, st.targetDays)) * 100) : 0,
    daysLogged: st.daysLogged,
    targetDays: targetDays,
    remainingDays: st.remainingDays,
  }), [challenge, joined, st, targetDays]);

  const doShareImage = useCallback(async () => {
    try {
      if (Platform.OS !== "web" && shareCardRef.current) {
        const uri = await captureRef(shareCardRef, { format: "png", quality: 1 });
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "Challenge teilen", UTI: "public.png" });
          setShowShareModal(false);
          return;
        }
      }
      await Share.share({ message: shareCardText(shareCard), title: challenge.title });
      setShowShareModal(false);
    } catch {
      setShowShareModal(false);
    }
  }, [shareCard, challenge.title]);

  const handleShare = useCallback(() => {
    tapFeedback();
    setShowShareModal(true);
  }, []);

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
        <Card style={{ marginTop: 18, backgroundColor: c.ink }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: withAlpha("#FFFFFF", 0.7) }}>
            {joined ? "Dein Fortschritt" : "Community-Fortschritt"}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 4 }}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 40, color: "#fff", letterSpacing: -1, fontVariant: ["tabular-nums"] }}>
              {joined ? st.progress : challenge.progress}%
            </Text>
            {joined ? (
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: withAlpha("#FFFFFF", 0.7), marginBottom: 9 }}>
                {st.daysLogged}/{st.targetDays} Tage
              </Text>
            ) : null}
          </View>
          <View style={{ marginTop: 12, height: 8, borderRadius: 4, backgroundColor: withAlpha("#FFFFFF", 0.18), overflow: "hidden" }}>
            <View style={{ width: `${joined ? st.progress : challenge.progress}%`, height: "100%", backgroundColor: "#fff" }} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 }}>
            <Feather name="award" size={14} color={withAlpha("#FFFFFF", 0.8)} />
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: withAlpha("#FFFFFF", 0.8) }}>
              {st.rewardPoints} Punkte bei Abschluss
            </Text>
          </View>
        </Card>

        {/* Check-in / join CTA */}
        {!joined ? (
          <Pressable
            onPress={() => { tapFeedback(); toggleChallenge(challenge.id); }}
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

        {/* Participant feed */}
        <View style={{ height: 26 }} />
        <SectionHeader title="Teilnehmer-Feed" />
        <Card style={{ paddingVertical: 4 }}>
          {feed.map((f, i) => (
            <View
              key={f.id}
              style={[
                styles.feedRow,
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
              ]}
            >
              <View style={[styles.avatar, { backgroundColor: withAlpha(c.ink, 0.08) }]}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                  {f.initial}
                </Text>
              </View>
              <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, color: c.ink, lineHeight: 18 }}>
                {f.text}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
                {f.timeAgo}
              </Text>
            </View>
          ))}
        </Card>

        <Pressable onPress={() => { tapFeedback(); router.back(); }} style={{ marginTop: 22, alignSelf: "center" }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>
            Zurück zur Community
          </Text>
        </Pressable>
      </ScrollView>

      {/* Challenge Share Modal */}
      <Modal
        visible={showShareModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowShareModal(false)}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" }}
          onPress={() => setShowShareModal(false)}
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
              Challenge teilen
            </Text>
            {/* Scaled preview — the full-size card below is what gets captured */}
            <SocialShareCardPreview card={shareCard} width={210} />
            <Pressable
              onPress={doShareImage}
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
            <Pressable onPress={() => setShowShareModal(false)} hitSlop={8}>
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>
                Abbrechen
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>

        {/* Off-screen full-size story card rendered for view-shot capture. */}
        {Platform.OS !== "web" ? (
          <View
            style={{ position: "absolute", top: 0, left: -SOCIAL_CARD_W - 200, opacity: 0.011 }}
            pointerEvents="none"
          >
            <SocialShareCard ref={shareCardRef} card={shareCard} />
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { width: 48, height: 48, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  avatar: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  feedRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, paddingHorizontal: 12 },
});
