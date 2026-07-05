import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  getListConnectFriendRequestsQueryKey,
  getListConnectFriendsQueryKey,
  useBlockConnectUser,
  useGetMe,
  useListConnectFriendRequests,
  useListConnectFriends,
  useRemoveConnectFriendship,
  useSendConnectFriendRequest,
} from "@workspace/api-client-react";

import { showToast } from "@/components/StatusToast";
import { VerificationBadge } from "@/components/connect/VerificationBadge";
import { EmptyState, shadow, tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { useConnectInvalidate } from "@/hooks/useConnectData";

export default function ConnectProfileScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; name?: string; username?: string }>();
  const id = params.id;
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const me = useGetMe().data;
  const isOwn = !!me && me.id === id;

  const { invalidateFriends } = useConnectInvalidate();

  const friendsQuery = useListConnectFriends({
    query: { enabled: !isOwn, queryKey: getListConnectFriendsQueryKey() },
  });
  const requestsQuery = useListConnectFriendRequests({
    query: { enabled: !isOwn, queryKey: getListConnectFriendRequestsQueryKey() },
  });

  const sendRequest = useSendConnectFriendRequest();
  const removeFriendship = useRemoveConnectFriendship();
  const blockUser = useBlockConnectUser();

  const [menuOpen, setMenuOpen] = useState(false);

  if (id === "foodloop-coach") {
    return <CoachProfileCard topPad={topPad} />;
  }

  const friends = friendsQuery.data?.friends ?? [];
  const outgoing = requestsQuery.data?.outgoing ?? [];
  const incoming = requestsQuery.data?.incoming ?? [];

  const friendSummary = friends.find((u) => u.id === id);
  const outgoingSummary = outgoing.find((u) => u.id === id);
  const incomingSummary = incoming.find((u) => u.id === id);
  const summary = friendSummary ?? outgoingSummary ?? incomingSummary ?? null;

  const isFriend = !!friendSummary;
  const isPendingOutgoing = !!outgoingSummary;

  // Honest, non-fabricated display data: prefer server (me / friend summary),
  // then router params, then a graceful minimal fallback derived from the id.
  const displayName = isOwn
    ? (me?.name ?? me?.username ?? "Dein Profil")
    : (summary?.name ?? params.name ?? summary?.username ?? params.username ?? "Nutzer:in");
  const username = isOwn
    ? me?.username
    : (summary?.username ?? params.username);
  const isVerified = isOwn ? !!me?.isVerified : !!summary?.isVerified;
  const initial = (displayName || "?").trim().charAt(0).toUpperCase() || "?";

  const handleSendRequest = () => {
    tapFeedback();
    sendRequest.mutate(
      { userId: id },
      {
        onSuccess: () => {
          invalidateFriends();
          showToast({ message: "Anfrage gesendet", icon: "user-plus" });
        },
        onError: () => {
          showToast({ message: "Anfrage fehlgeschlagen", icon: "alert-circle" });
        },
      },
    );
  };

  const handleRemoveFriendship = () => {
    tapFeedback();
    Alert.alert(
      "Freundschaft entfernen?",
      `Möchtest du ${displayName} als Freund:in entfernen?`,
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Entfernen",
          style: "destructive",
          onPress: () => {
            removeFriendship.mutate(
              { userId: id },
              {
                onSuccess: () => {
                  invalidateFriends();
                  showToast({ message: "Freundschaft entfernt", icon: "user-minus" });
                },
                onError: () => {
                  showToast({ message: "Konnte nicht entfernen", icon: "alert-circle" });
                },
              },
            );
          },
        },
      ],
    );
  };

  const handleBlock = () => {
    tapFeedback();
    setMenuOpen(false);
    Alert.alert(
      "Blockieren & melden",
      `${displayName} blockieren? Ihr seht euch dann nicht mehr im Connect-Feed.`,
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Blockieren",
          style: "destructive",
          onPress: () => {
            blockUser.mutate(
              { userId: id },
              {
                onSuccess: () => {
                  invalidateFriends();
                  showToast({ message: "Blockiert", icon: "slash" });
                  router.back();
                },
                onError: () => {
                  showToast({ message: "Konnte nicht blockieren", icon: "alert-circle" });
                },
              },
            );
          },
        },
      ],
    );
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
        <Pressable onPress={() => { tapFeedback(); router.back(); }} hitSlop={8}>
          <Feather name="chevron-left" size={22} color={c.ink} />
        </Pressable>
        <Text style={[styles.navTitle, { color: c.ink }]} numberOfLines={1}>
          {username ? `@${username}` : displayName}
        </Text>
        {isOwn ? (
          <View style={{ width: 22 }} />
        ) : (
          <Pressable onPress={() => { tapFeedback(); setMenuOpen((o) => !o); }} hitSlop={8}>
            <Feather name="more-horizontal" size={22} color={c.ink} />
          </Pressable>
        )}
      </View>

      {/* Overflow menu */}
      {menuOpen && !isOwn ? (
        <View
          style={[
            styles.menu,
            { top: topPad + 44, backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
          ]}
        >
          <Pressable onPress={handleBlock} style={styles.menuItem} hitSlop={4}>
            <Feather name="slash" size={15} color={c.ink} />
            <Text style={[styles.menuItemTxt, { color: c.ink }]}>Melden & blockieren</Text>
          </Pressable>
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 40 },
        ]}
        showsVerticalScrollIndicator={false}
        onScrollBeginDrag={() => menuOpen && setMenuOpen(false)}
      >
        {/* Profile hero */}
        <View style={[styles.hero, { backgroundColor: c.ink }]}>
          <View style={styles.avatarLarge}>
            <Text style={styles.avatarLargeTxt}>{initial}</Text>
          </View>
          <View style={styles.heroNameRow}>
            <Text style={styles.heroName} numberOfLines={1}>{displayName}</Text>
            {isVerified ? <VerificationBadge size={16} /> : null}
          </View>
          {username ? <Text style={styles.heroUsername}>@{username}</Text> : null}

          {/* Actions */}
          {isOwn ? (
            <View style={styles.heroActions}>
              <Pressable
                onPress={() => { tapFeedback(); router.push("/connect-settings" as never); }}
                style={[styles.followBtn, { backgroundColor: "#fff" }]}
              >
                <Text style={[styles.followBtnTxt, { color: "#000" }]}>Einstellungen</Text>
              </Pressable>
              <Pressable
                onPress={() => { tapFeedback(); router.push("/connect-verification" as never); }}
                style={[styles.messageBtn, { backgroundColor: "rgba(255,255,255,0.15)" }]}
              >
                <Feather name="award" size={16} color="#fff" />
                <Text style={styles.messageBtnTxt}>Verifizierung</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.heroActions}>
              {isFriend ? (
                <Pressable
                  onPress={handleRemoveFriendship}
                  style={[styles.followBtn, { backgroundColor: "rgba(255,255,255,0.15)" }]}
                >
                  <Feather name="check" size={16} color="#fff" />
                  <Text style={[styles.followBtnTxt, { color: "#fff", marginLeft: 6 }]}>Freunde</Text>
                </Pressable>
              ) : isPendingOutgoing ? (
                <Pressable
                  disabled
                  style={[styles.followBtn, { backgroundColor: "rgba(255,255,255,0.1)" }]}
                >
                  <Text style={[styles.followBtnTxt, { color: "rgba(255,255,255,0.7)" }]}>Angefragt</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={handleSendRequest}
                  style={[styles.followBtn, { backgroundColor: "#fff" }]}
                >
                  <Text style={[styles.followBtnTxt, { color: "#000" }]}>Als Freund:in anfragen</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>

        {/* Body */}
        <View style={{ padding: 20, gap: 14 }}>
          <EmptyState
            icon="grid"
            title="Beiträge erscheinen im Connect-Feed"
            message="Geteilte Momente und Fortschritte sind im Feed sichtbar — hier zeigen wir keine öffentlichen Zahlen."
            compact
          />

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
  heroNameRow: { flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%" },
  heroName: { fontFamily: "Inter_700Bold", fontSize: 22, color: "#fff", letterSpacing: -0.3 },
  menu: {
    position: "absolute",
    right: 12,
    zIndex: 50,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 4,
    minWidth: 190,
    ...shadow.lg,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  menuItemTxt: { fontFamily: "Inter_500Medium", fontSize: 14 },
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
