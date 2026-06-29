import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { demoConnectProfiles, demoConnectPosts } from "@/lib/demoData";
import type { ConnectProfile } from "@/lib/types";

const PILLAR_LABEL: Record<string, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

const PILLAR_ICON: Record<string, string> = {
  recover: "moon",
  move: "zap",
  fuel: "coffee",
  mind: "cloud",
};

export default function ConnectProfileScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const profile = demoConnectProfiles.find((p) => p.id === id) ?? null;
  const [following, setFollowing] = useState(
    // default: Anna follows lena, tobias, mira
    id === "cp-lena" || id === "cp-tobias" || id === "cp-mira",
  );

  const userPosts = demoConnectPosts.filter((p) => p.authorId === id);

  if (id === "foodloop-coach") {
    return <CoachProfileCard topPad={topPad} />;
  }

  if (!profile) {
    return (
      <View style={[styles.container, { backgroundColor: c.background, paddingTop: topPad }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <Feather name="chevron-left" size={22} color={c.ink} />
        </Pressable>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}>
          <Feather name="user-x" size={28} color={c.tertiary} />
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.tertiary }}>
            Profil nicht gefunden.
          </Text>
        </View>
      </View>
    );
  }

  const handleFollow = () => {
    tapFeedback();
    setFollowing((f) => !f);
  };

  const handleMessage = () => {
    tapFeedback();
    router.push("/coach?intent=ask" as never);
  };

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      {/* Navigation bar */}
      <View
        style={[
          styles.navBar,
          { paddingTop: topPad + 8, backgroundColor: c.surface, borderBottomColor: c.border },
        ]}
      >
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Feather name="chevron-left" size={22} color={c.ink} />
        </Pressable>
        <Text style={[styles.navTitle, { color: c.ink }]} numberOfLines={1}>
          @{profile.username}
        </Text>
        <Pressable hitSlop={8}>
          <Feather name="more-horizontal" size={22} color={c.ink} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 40 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile hero */}
        <View style={[styles.hero, { backgroundColor: c.ink }]}>
          <View style={styles.avatarLarge}>
            <Text style={styles.avatarLargeTxt}>{profile.initial}</Text>
          </View>
          <Text style={styles.heroName}>{profile.displayName}</Text>
          <Text style={styles.heroUsername}>@{profile.username}</Text>
          <Text style={styles.heroBio}>{profile.bio}</Text>

          {/* Pillar badge */}
          <View style={styles.pillarBadge}>
            <Feather name={(PILLAR_ICON[profile.pillar] ?? "activity") as never} size={12} color="rgba(255,255,255,0.9)" />
            <Text style={styles.pillarBadgeTxt}>{PILLAR_LABEL[profile.pillar] ?? profile.pillar}</Text>
          </View>

          {/* Stats */}
          <View style={styles.statsRow}>
            <StatItem value={profile.postsCount.toString()} label="Beiträge" />
            <View style={styles.statDivider} />
            <StatItem value={profile.followersCount.toLocaleString("de-DE")} label="Follower" />
            <View style={styles.statDivider} />
            <StatItem value={profile.followingCount.toLocaleString("de-DE")} label="Folge ich" />
          </View>

          {/* Actions */}
          <View style={styles.heroActions}>
            <Pressable
              onPress={handleFollow}
              style={[
                styles.followBtn,
                { backgroundColor: following ? "rgba(255,255,255,0.15)" : "#fff" },
              ]}
            >
              <Text style={[styles.followBtnTxt, { color: following ? "#fff" : "#000" }]}>
                {following ? "Gefolgt" : "Folgen"}
              </Text>
            </Pressable>
            <Pressable
              onPress={handleMessage}
              style={[styles.messageBtn, { backgroundColor: "rgba(255,255,255,0.15)" }]}
            >
              <Feather name="message-circle" size={16} color="#fff" />
              <Text style={styles.messageBtnTxt}>Nachricht</Text>
            </Pressable>
          </View>
        </View>

        {/* Health badges */}
        <View style={{ padding: 20, gap: 14 }}>
          <Text style={[styles.sectionLabel, { color: c.tertiary }]}>GESUNDHEITS-BADGES</Text>
          <View style={styles.badgesRow}>
            {profile.badges.map((badge) => (
              <View
                key={badge}
                style={[styles.badge, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}
              >
                <Feather name="award" size={12} color={c.ink} />
                <Text style={[styles.badgeTxt, { color: c.ink }]}>{badge}</Text>
              </View>
            ))}
          </View>

          {/* Streak + goal */}
          <View style={styles.metaRow}>
            <View style={[styles.metaCard, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Feather name="zap" size={16} color={c.ink} />
              <Text style={[styles.metaValue, { color: c.ink }]}>{profile.streakDays}</Text>
              <Text style={[styles.metaLabel, { color: c.tertiary }]}>Tage-Serie</Text>
            </View>
            <View style={[styles.metaCard, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Feather name="target" size={16} color={c.ink} />
              <Text style={[styles.metaGoal, { color: c.ink }]} numberOfLines={1}>{profile.primaryGoal}</Text>
              <Text style={[styles.metaLabel, { color: c.tertiary }]}>Hauptziel</Text>
            </View>
          </View>

          {/* Posts */}
          <Text style={[styles.sectionLabel, { color: c.tertiary, marginTop: 6 }]}>BEITRÄGE</Text>
          {userPosts.length === 0 ? (
            <View
              style={[
                styles.emptyPosts,
                { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
              ]}
            >
              <Feather name="grid" size={22} color={c.tertiary} />
              <Text style={[styles.emptyPostsTxt, { color: c.tertiary }]}>
                Noch keine Beiträge.
              </Text>
            </View>
          ) : (
            <View style={styles.postsGrid}>
              {userPosts.map((p) => (
                <View
                  key={p.id}
                  style={[
                    styles.postGridTile,
                    { backgroundColor: c.surfaceSunken, borderRadius: c.radiusSm },
                  ]}
                >
                  <Feather name="activity" size={18} color={c.secondary} />
                  <Text style={[styles.postGridType, { color: c.secondary }]} numberOfLines={1}>
                    {p.type}
                  </Text>
                  <Text style={[styles.postGridTime, { color: c.tertiary }]} numberOfLines={1}>
                    {p.timeAgo}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* Privacy note */}
          <View style={[styles.privacyNote, { backgroundColor: c.surfaceSunken, borderRadius: c.radiusSm }]}>
            <Feather name="lock" size={13} color={c.tertiary} />
            <Text style={[styles.privacyNoteTxt, { color: c.tertiary }]}>
              Nur geteilte Gesundheitsdaten sichtbar. Detaillierte Metriken sind privat.
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function CoachProfileCard({ topPad }: { topPad: number }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <View
        style={[
          styles.navBar,
          { paddingTop: topPad + 8, backgroundColor: c.surface, borderBottomColor: c.border },
        ]}
      >
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Feather name="chevron-left" size={22} color={c.ink} />
        </Pressable>
        <Text style={[styles.navTitle, { color: c.ink }]}>@foodloop.coach</Text>
        <View style={{ width: 22 }} />
      </View>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        <View style={[styles.hero, { backgroundColor: c.ink }]}>
          <View style={styles.avatarLarge}>
            <Feather name="message-circle" size={34} color="#fff" />
          </View>
          <Text style={styles.heroName}>FoodLoop Coach</Text>
          <Text style={styles.heroUsername}>@foodloop.coach</Text>
          <Text style={styles.heroBio}>
            Dein persönlicher KI-Gesundheitscoach — erklärt deinen Biological Score, liefert tägliche Empfehlungen und beantwortet deine Fragen zu Recover, Move, Fuel und Mind.
          </Text>
          <View style={styles.pillarBadge}>
            <Feather name="cpu" size={12} color="rgba(255,255,255,0.9)" />
            <Text style={styles.pillarBadgeTxt}>KI-gestützt · Deterministisch</Text>
          </View>
          <View style={styles.statsRow}>
            <StatItem value="∞" label="Tipps" />
            <View style={styles.statDivider} />
            <StatItem value="4" label="Pillar" />
            <View style={styles.statDivider} />
            <StatItem value="100%" label="Privat" />
          </View>
          <Pressable
            onPress={() => { tapFeedback(); router.push("/coach" as never); }}
            style={[styles.followBtn, { backgroundColor: "#fff", marginTop: 18, width: "100%" }]}
          >
            <Text style={[styles.followBtnTxt, { color: "#000" }]}>Coach öffnen</Text>
          </Pressable>
        </View>

        {/* Info cards */}
        <View style={{ padding: 20, gap: 14 }}>
          <Text style={[styles.sectionLabel, { color: c.tertiary }]}>WAS IST DER FOODLOOP COACH?</Text>

          {[
            {
              icon: "cpu" as const,
              title: "KI-Gesundheitscoach",
              body: "Der FoodLoop Coach ist ein KI-System, das deinen deterministischen Biological Score aus echten Messdaten erklärt — er erfindet keine Metriken und verändert keinen Score.",
            },
            {
              icon: "shield" as const,
              title: "Medizinisch sicher",
              body: "Der Coach gibt keine medizinischen Diagnosen und empfiehlt keine Behandlungen. Für Beschwerden wende dich an einen Arzt oder eine Ärztin.",
            },
            {
              icon: "lock" as const,
              title: "Datenschutz zuerst",
              body: "KI-Verarbeitung findet nur mit deiner ausdrücklichen Zustimmung statt (Einwilligung J). Alle Inhalte werden pseudonymisiert — Name und E-Mail erreichen das Modell nie.",
            },
            {
              icon: "zap" as const,
              title: "Offline-sicher",
              body: "Ohne KI-Verarbeitung oder ohne Internetverbindung liefert der Coach deterministische Antworten direkt auf dem Gerät — keine Abhängigkeit von der Cloud.",
            },
          ].map((item) => (
            <View
              key={item.title}
              style={[
                styles.metaCard,
                { backgroundColor: c.surface, borderColor: c.border, alignItems: "flex-start", gap: 6 },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Feather name={item.icon} size={15} color={c.ink} />
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>{item.title}</Text>
              </View>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 19 }}>
                {item.body}
              </Text>
            </View>
          ))}

          <View style={[styles.privacyNote, { backgroundColor: c.surfaceSunken, borderRadius: c.radiusSm }]}>
            <Feather name="info" size={13} color={c.tertiary} />
            <Text style={[styles.privacyNoteTxt, { color: c.tertiary }]}>
              Beiträge des FoodLoop Coach sind KI-generierte Gesundheitstipps — kein menschlicher Nutzer, keine persönliche Meinung.
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function StatItem({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ alignItems: "center", gap: 2 }}>
      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: "#fff" }}>{value}</Text>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: "rgba(255,255,255,0.7)" }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  navBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  navTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15, flex: 1, textAlign: "center" },
  backBtn: { padding: 4 },
  scrollContent: { gap: 0 },
  hero: {
    padding: 24,
    paddingBottom: 28,
    alignItems: "center",
    gap: 6,
  },
  avatarLarge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  avatarLargeTxt: { fontFamily: "Inter_700Bold", fontSize: 32, color: "#fff" },
  heroName: { fontFamily: "Inter_700Bold", fontSize: 22, color: "#fff", letterSpacing: -0.3 },
  heroUsername: { fontFamily: "Inter_400Regular", fontSize: 14, color: "rgba(255,255,255,0.65)" },
  heroBio: { fontFamily: "Inter_400Regular", fontSize: 13.5, color: "rgba(255,255,255,0.8)", textAlign: "center", lineHeight: 20, marginTop: 4 },
  pillarBadge: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "rgba(255,255,255,0.12)", paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, marginTop: 6 },
  pillarBadgeTxt: { fontFamily: "Inter_600SemiBold", fontSize: 12, color: "rgba(255,255,255,0.9)" },
  statsRow: { flexDirection: "row", alignItems: "center", gap: 24, marginTop: 14 },
  statDivider: { width: 1, height: 28, backgroundColor: "rgba(255,255,255,0.2)" },
  heroActions: { flexDirection: "row", gap: 10, marginTop: 18, width: "100%" },
  followBtn: { flex: 1, paddingVertical: 12, borderRadius: 14, alignItems: "center" },
  followBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  messageBtn: { flex: 1, flexDirection: "row", gap: 6, paddingVertical: 12, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  messageBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" },
  sectionLabel: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.1 },
  badgesRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  badge: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  badgeTxt: { fontFamily: "Inter_500Medium", fontSize: 12 },
  metaRow: { flexDirection: "row", gap: 10 },
  metaCard: { flex: 1, padding: 14, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, alignItems: "center", gap: 4 },
  metaValue: { fontFamily: "Inter_700Bold", fontSize: 22 },
  metaGoal: { fontFamily: "Inter_600SemiBold", fontSize: 13, textAlign: "center" },
  metaLabel: { fontFamily: "Inter_400Regular", fontSize: 11, textAlign: "center" },
  postsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  postGridTile: { width: "31%", padding: 12, aspectRatio: 1, alignItems: "center", justifyContent: "center", gap: 5 },
  postGridType: { fontFamily: "Inter_500Medium", fontSize: 11, textAlign: "center" },
  postGridTime: { fontFamily: "Inter_400Regular", fontSize: 10, textAlign: "center" },
  emptyPosts: { padding: 28, alignItems: "center", gap: 8, borderWidth: StyleSheet.hairlineWidth },
  emptyPostsTxt: { fontFamily: "Inter_400Regular", fontSize: 13 },
  privacyNote: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 12 },
  privacyNoteTxt: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17, flex: 1 },
});
