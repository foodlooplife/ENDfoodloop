import { Feather } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import React, { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { EmptyState, tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  activityMatchSummary,
  buildActivityMatches,
  FEED_REACTIONS,
  isBookable,
  orderedFeed,
} from "@/lib/feed";
import type { FeedPost, FeedReactionId, ScoreResult } from "@/lib/types";

import { SectionLabel } from "./parts";

const PILLAR_ICON: Record<string, string> = {
  recover: "moon",
  move: "activity",
  fuel: "coffee",
  mind: "wind",
};

const KIND_LABEL: Record<FeedPost["kind"], string> = {
  partner: "Partner",
  achievement: "Erfolg",
  user: "Du",
};

/* =====================================================================
   FEED — privacy-first social layer (no follower/like counts anywhere)
   ===================================================================== */
export function Feed({ score }: { score: ScoreResult }) {
  const c = useColors();
  const { feedPosts, postReactions, toggleReaction, profile } = useFoodLoop();

  const posts = useMemo(
    () => orderedFeed(feedPosts, []),
    [feedPosts],
  );

  const matches = useMemo(
    () => buildActivityMatches(score, [], [], profile, 3),
    [score, profile],
  );
  const matchSummary = useMemo(() => activityMatchSummary(score), [score]);

  return (
    <View style={{ marginTop: 18 }}>
      {/* Share CTA */}
      <Pressable
        onPress={() => { tapFeedback(); router.push("/create-post" as never); }}
        style={[styles.shareCta, { backgroundColor: c.ink, borderRadius: c.radiusLg }]}
      >
        <View style={[styles.shareAvatar, { backgroundColor: "rgba(255,255,255,0.16)" }]}>
          <Text style={styles.shareAvatarTxt}>
            {(profile.displayName?.charAt(0) || "D").toUpperCase()}
          </Text>
        </View>
        <Text style={styles.sharePrompt}>Teile deinen Fortschritt …</Text>
        <Feather name="edit-3" size={16} color="#fff" />
      </Pressable>

      {/* AI Activity Matching */}
      <View style={{ marginTop: 26 }}>
        <SectionLabel label="AKTIVITÄTS-MATCHING" />
        <Text style={[styles.matchSummary, { color: c.secondary }]}>{matchSummary}</Text>
        {matches.length === 0 ? (
          <EmptyState
            icon="users"
            title="Noch keine Matches"
            message="Sobald andere Nutzer in deiner Nähe aktiv sind, erscheinen hier passende Aktivitäten."
            compact
          />
        ) : null}
        <View style={{ gap: 10, marginTop: 14 }}>
          {matches.map((m) => (
            <Pressable
              key={`${m.kind}-${m.id}`}
              onPress={() => {
                tapFeedback();
                if (m.partnerId) router.push(`/partner/${m.partnerId}` as never);
              }}
              disabled={!m.partnerId}
              style={[
                styles.matchCard,
                { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
              ]}
            >
              <View style={[styles.matchIcon, { backgroundColor: c.surfaceSunken }]}>
                <Feather
                  name={m.kind === "group" ? "users" : "user"}
                  size={18}
                  color={c.ink}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.matchTitle, { color: c.ink }]} numberOfLines={1}>
                  {m.title}
                </Text>
                <Text style={[styles.matchSub, { color: c.tertiary }]} numberOfLines={1}>
                  {m.subtitle}
                </Text>
                <Text style={[styles.matchReason, { color: c.secondary }]} numberOfLines={2}>
                  {m.reason}
                </Text>
                <Text style={[styles.matchMeta, { color: c.tertiary }]} numberOfLines={1}>
                  {m.meta}
                </Text>
              </View>
              {m.partnerId ? (
                <Feather name="chevron-right" size={18} color={c.tertiary} />
              ) : null}
            </Pressable>
          ))}
        </View>
      </View>

      {/* Feed */}
      <View style={{ marginTop: 28 }}>
        <SectionLabel label="HEALTH-FEED" />
        {posts.length === 0 ? (
          <EmptyState
            icon="message-circle"
            title="Noch keine Beiträge"
            message="Teile deinen ersten Fortschritt oder folge Freunden, um hier Beiträge zu sehen."
            compact
          />
        ) : (
          <View style={{ gap: 14, marginTop: 4 }}>
            {posts.map((post) => (
              <FeedCard
                key={post.id}
                post={post}
                reactions={postReactions[post.id] ?? []}
                onReact={(r) => toggleReaction(post.id, r)}
              />
            ))}
          </View>
        )}
        <Text style={[styles.privacyFooter, { color: c.tertiary }]}>
          Privatsphäre zuerst — keine öffentlichen Follower- oder Like-Zahlen.
          Beiträge zeigen relativen Fortschritt, nie konkrete Gesundheitswerte.
        </Text>
      </View>
    </View>
  );
}

/* ---------------- Single feed card ----------------------------------- */
function FeedCard({
  post,
  reactions,
  onReact,
}: {
  post: FeedPost;
  reactions: FeedReactionId[];
  onReact: (r: FeedReactionId) => void;
}) {
  const c = useColors();
  const bookable = isBookable(post);

  const openBooking = () => {
    tapFeedback();
    if (!post.partnerId) return;
    const q = post.sessionId
      ? `?partnerId=${post.partnerId}&sessionId=${post.sessionId}`
      : `?partnerId=${post.partnerId}`;
    router.push(`/book${q}` as never);
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
      ]}
    >
      {/* Header */}
      <View style={styles.cardHead}>
        <View style={[styles.avatar, { backgroundColor: c.surfaceSunken }]}>
          <Text style={[styles.avatarTxt, { color: c.ink }]}>{post.initial}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.author, { color: c.ink }]} numberOfLines={1}>
            {post.author}
          </Text>
          <Text style={[styles.timeAgo, { color: c.tertiary }]}>
            {KIND_LABEL[post.kind]} · {post.timeAgo}
          </Text>
        </View>
        <View style={[styles.pillarTag, { backgroundColor: c.surfaceSunken }]}>
          <Feather
            name={(PILLAR_ICON[post.pillar] ?? "circle") as never}
            size={13}
            color={c.secondary}
          />
        </View>
      </View>

      {/* Body */}
      <Text style={[styles.body, { color: c.ink }]}>{post.text}</Text>

      {post.imageUri ? (
        <Image source={{ uri: post.imageUri }} style={styles.cardImage} contentFit="cover" />
      ) : null}

      {post.metric ? (
        <View style={[styles.metricRow, { backgroundColor: c.surfaceSunken }]}>
          <Feather name="trending-up" size={13} color={c.ink} />
          <Text style={[styles.metricTxt, { color: c.ink }]} numberOfLines={1}>
            {post.metric}
          </Text>
        </View>
      ) : null}

      {/* Bookable CTA */}
      {bookable ? (
        <Pressable onPress={openBooking} style={[styles.bookBtn, { backgroundColor: c.ink }]}>
          <Feather name="calendar" size={15} color="#fff" />
          <Text style={styles.bookTxt}>Session buchen</Text>
          <Feather name="arrow-right" size={15} color="#fff" />
        </Pressable>
      ) : null}

      {/* Reactions (qualitative, no counts) */}
      <View style={[styles.reactionRow, { borderTopColor: c.border }]}>
        {FEED_REACTIONS.map((r) => {
          const on = reactions.includes(r.id);
          return (
            <Pressable
              key={r.id}
              onPress={() => { tapFeedback(); onReact(r.id); }}
              style={[
                styles.reactionChip,
                {
                  backgroundColor: on ? c.ink : "transparent",
                  borderColor: on ? c.ink : c.border,
                },
              ]}
            >
              <Feather name={r.icon as never} size={13} color={on ? "#fff" : c.secondary} />
              <Text
                style={[
                  styles.reactionTxt,
                  { color: on ? "#fff" : c.secondary },
                ]}
              >
                {r.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shareCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  shareAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  shareAvatarTxt: { fontFamily: "Inter_700Bold", fontSize: 15, color: "#fff" },
  sharePrompt: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 14.5, color: "rgba(255,255,255,0.8)" },

  matchSummary: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19 },
  matchCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  matchIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  matchTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  matchSub: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 1 },
  matchReason: { fontFamily: "Inter_400Regular", fontSize: 12.5, lineHeight: 17, marginTop: 5 },
  matchMeta: { fontFamily: "Inter_500Medium", fontSize: 11.5, marginTop: 5 },

  card: { padding: 16, borderWidth: StyleSheet.hairlineWidth },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarTxt: { fontFamily: "Inter_700Bold", fontSize: 15 },
  author: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  timeAgo: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 1 },
  pillarTag: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },

  body: { fontFamily: "Inter_400Regular", fontSize: 15, lineHeight: 22, marginTop: 12 },
  cardImage: { width: "100%", height: 190, borderRadius: 14, marginTop: 12 },
  metricRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    alignSelf: "flex-start",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    marginTop: 12,
  },
  metricTxt: { fontFamily: "Inter_600SemiBold", fontSize: 12.5 },

  bookBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 13,
    marginTop: 14,
  },
  bookTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" },

  reactionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  reactionChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  reactionTxt: { fontFamily: "Inter_600SemiBold", fontSize: 12 },

  privacyFooter: {
    fontFamily: "Inter_400Regular",
    fontSize: 11.5,
    lineHeight: 17,
    marginTop: 18,
  },
});
