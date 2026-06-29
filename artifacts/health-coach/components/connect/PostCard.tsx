import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import type { ConnectPost, ConnectPostType } from "@/lib/types";
import { CommentsSheet } from "./CommentsSheet";
import { HealthStatsCard } from "./HealthStatsCard";
import type { ConnectStore } from "@/hooks/useConnectStore";

const POST_TYPE_LABEL: Record<ConnectPostType, string> = {
  workout: "Workout",
  run: "Lauf",
  gym_session: "Gym",
  meal: "Mahlzeit",
  recipe: "Rezept",
  recovery: "Recovery",
  sleep: "Schlaf",
  mind: "Mind",
  challenge: "Challenge",
  progress: "Fortschritt",
  biological_score: "Score",
  event: "Event",
  coach_tip: "Coach Tipp",
  partner_post: "Partner",
};

const POST_TYPE_ICON: Record<ConnectPostType, string> = {
  workout: "zap",
  run: "wind",
  gym_session: "activity",
  meal: "coffee",
  recipe: "book",
  recovery: "moon",
  sleep: "moon",
  mind: "cloud",
  challenge: "target",
  progress: "trending-up",
  biological_score: "activity",
  event: "calendar",
  coach_tip: "message-circle",
  partner_post: "map-pin",
};

interface PostCardProps {
  post: ConnectPost;
  store: ConnectStore;
  displayName: string;
  showToast?: (msg: string) => void;
}

export function PostCard({ post, store, displayName, showToast }: PostCardProps) {
  const c = useColors();
  const reducedMotion = useReducedMotion();
  const liked = store.isLiked(post.id);
  const saved = store.isSaved(post.id);
  const following = store.isFollowing(post.authorId);
  const extraComments = store.getComments(post.id);
  const [showComments, setShowComments] = useState(false);

  const heartScale = useSharedValue(1);

  const heartStyle = useAnimatedStyle(() => ({
    transform: [{ scale: heartScale.value }],
  }));

  const handleLike = () => {
    tapFeedback();
    store.toggleLike(post.id);
    if (!reducedMotion && !liked) {
      heartScale.value = withSequence(
        withTiming(1.4, { duration: 120 }),
        withTiming(0.9, { duration: 80 }),
        withTiming(1, { duration: 80 }),
      );
    }
  };

  const handleSave = () => {
    tapFeedback();
    store.toggleSave(post.id);
    showToast?.(saved ? "Gespeichert entfernt." : "Gespeichert.");
  };

  const handleFollow = () => {
    tapFeedback();
    store.toggleFollow(post.authorId);
    showToast?.(following ? `${post.authorName} entfolgt.` : `${post.authorName} gefolgt.`);
  };

  const handleAskCoach = () => {
    tapFeedback();
    router.push("/coach?intent=ask" as never);
  };

  const handleAddToPlan = () => {
    tapFeedback();
    showToast?.("Zu deinem Plan hinzugefügt.");
  };

  const handleReport = () => {
    tapFeedback();
    store.hidePost(post.id);
    showToast?.("Beitrag gemeldet und ausgeblendet.");
  };

  const isPartnerPost = post.type === "partner_post" || post.type === "event";
  const totalLikes = post.likeCount + (liked ? 1 : 0);

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
      ]}
    >
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => {
            if (post.authorId === "me") return;
            if (post.authorId === "foodloop-coach") {
              router.push("/connect-profile/foodloop-coach" as never);
            } else if (isPartnerPost && post.partnerId) {
              router.push(`/partner/${post.partnerId}` as never);
            } else if (isPartnerPost) {
              tapFeedback();
              showToast?.("Partnerprofil nicht verfügbar");
            } else {
              router.push(`/connect-profile/${post.authorId}` as never);
            }
          }}
          style={styles.authorRow}
        >
          <View style={[styles.avatar, { backgroundColor: isPartnerPost ? c.ink : c.surfaceSunken }]}>
            <Text style={[styles.avatarTxt, { color: isPartnerPost ? "#fff" : c.ink }]}>
              {post.initial}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.authorName, { color: c.ink }]} numberOfLines={1}>
              {post.authorName}
            </Text>
            <Text style={[styles.metaLine, { color: c.tertiary }]} numberOfLines={1}>
              @{post.authorUsername} · {post.timeAgo}
            </Text>
          </View>
        </Pressable>

        <View style={styles.badgeRow}>
          <View style={[styles.badge, { backgroundColor: c.surfaceSunken }]}>
            <Feather name={(POST_TYPE_ICON[post.type] ?? "circle") as never} size={11} color={c.secondary} />
            <Text style={[styles.badgeTxt, { color: c.secondary }]}>
              {POST_TYPE_LABEL[post.type]}
            </Text>
          </View>
        </View>
      </View>

      {/* Caption */}
      <Text style={[styles.caption, { color: c.ink }]}>{post.caption}</Text>

      {/* Health stats card */}
      <HealthStatsCard stats={post.stats} />

      {/* Partner CTA */}
      {isPartnerPost && post.partnerId ? (
        <Pressable
          onPress={() => { tapFeedback(); router.push(`/partner/${post.partnerId}` as never); }}
          style={[styles.partnerCta, { backgroundColor: c.ink, borderRadius: c.radiusSm }]}
        >
          <Feather name="calendar" size={14} color="#fff" />
          <Text style={styles.partnerCtaTxt}>Session buchen</Text>
          <Feather name="arrow-right" size={14} color="#fff" />
        </Pressable>
      ) : null}

      {/* Engagement row */}
      <View style={[styles.engagementRow, { borderTopColor: c.border }]}>
        <Text style={[styles.engagementCount, { color: c.tertiary }]}>
          {totalLikes} Gefällt mir · {post.commentCount + extraComments.length} Kommentare
        </Text>
      </View>

      {/* Action row */}
      <View style={[styles.actionRow, { borderTopColor: c.border }]}>
        <Animated.View style={heartStyle}>
          <Pressable onPress={handleLike} style={styles.actionBtn}>
            <Feather name="heart" size={19} color={liked ? c.ink : c.secondary} />
            <Text style={[styles.actionTxt, { color: liked ? c.ink : c.secondary, fontFamily: liked ? "Inter_600SemiBold" : "Inter_400Regular" }]}>
              Gefällt mir
            </Text>
          </Pressable>
        </Animated.View>

        <Pressable onPress={() => setShowComments(true)} style={styles.actionBtn}>
          <Feather name="message-circle" size={19} color={c.secondary} />
          <Text style={[styles.actionTxt, { color: c.secondary }]}>Kommentieren</Text>
        </Pressable>

        <Pressable onPress={handleSave} style={styles.actionBtn}>
          <Feather name="bookmark" size={19} color={saved ? c.ink : c.secondary} />
        </Pressable>
      </View>

      {/* FoodLoop-specific CTAs */}
      <View style={[styles.foodloopRow, { borderTopColor: c.border }]}>
        <Pressable onPress={handleAskCoach} style={[styles.foodloopChip, { borderColor: c.border }]}>
          <Feather name="message-circle" size={12} color={c.secondary} />
          <Text style={[styles.foodloopChipTxt, { color: c.secondary }]}>Coach fragen</Text>
        </Pressable>
        <Pressable onPress={handleAddToPlan} style={[styles.foodloopChip, { borderColor: c.border }]}>
          <Feather name="plus" size={12} color={c.secondary} />
          <Text style={[styles.foodloopChipTxt, { color: c.secondary }]}>Zum Plan</Text>
        </Pressable>
        {post.authorId !== "me" && (
          <Pressable onPress={handleFollow} style={[styles.foodloopChip, { borderColor: following ? c.ink : c.border, backgroundColor: following ? c.ink : "transparent" }]}>
            <Feather name={following ? "user-check" : "user-plus"} size={12} color={following ? "#fff" : c.secondary} />
            <Text style={[styles.foodloopChipTxt, { color: following ? "#fff" : c.secondary }]}>
              {following ? "Gefolgt" : "Folgen"}
            </Text>
          </Pressable>
        )}
        <Pressable onPress={handleReport} style={[styles.foodloopChip, { borderColor: c.border }]}>
          <Feather name="flag" size={12} color={c.tertiary} />
        </Pressable>
      </View>

      {showComments && (
        <CommentsSheet
          visible={showComments}
          onClose={() => setShowComments(false)}
          postId={post.id}
          extraComments={extraComments}
          onAddComment={(t) => store.addComment(post.id, t, displayName)}
          authorName={post.authorName}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 14, paddingBottom: 0 },
  authorRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  avatarTxt: { fontFamily: "Inter_700Bold", fontSize: 15 },
  authorName: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  metaLine: { fontFamily: "Inter_400Regular", fontSize: 11.5, marginTop: 1 },
  badgeRow: { paddingTop: 2 },
  badge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  badgeTxt: { fontFamily: "Inter_500Medium", fontSize: 11 },
  caption: { fontFamily: "Inter_400Regular", fontSize: 14.5, lineHeight: 21, padding: 14, paddingTop: 10 },
  partnerCta: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginHorizontal: 14, paddingVertical: 11, marginBottom: 4 },
  partnerCtaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13.5, color: "#fff" },
  engagementRow: { paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  engagementCount: { fontFamily: "Inter_400Regular", fontSize: 12 },
  actionRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingVertical: 4, borderTopWidth: StyleSheet.hairlineWidth },
  actionBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingVertical: 9 },
  actionTxt: { fontFamily: "Inter_400Regular", fontSize: 12.5 },
  foodloopRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, padding: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  foodloopChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  foodloopChipTxt: { fontFamily: "Inter_500Medium", fontSize: 11.5 },
});
