import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import type { CommunityPostItem } from "@workspace/api-client-react";
import {
  useAddCommunityComment,
  useReportCommunityPost,
  useSaveConnectPost,
  useToggleCommunityReaction,
  useUnsaveConnectPost,
  useDeleteCommunityPost,
} from "@workspace/api-client-react";

import { tapFeedback } from "@/components/ui";
import { showToast } from "@/components/StatusToast";
import { VerificationBadge } from "@/components/connect/VerificationBadge";
import {
  ConnectComments,
  type LocalComment,
} from "@/components/connect/home/ConnectComments";
import { useColors } from "@/hooks/useColors";
import { useConnectInvalidate } from "@/hooks/useConnectData";
import {
  CONNECT_REACTIONS,
  reactionById,
  type ConnectReactionId,
} from "@/constants/connectReactions";
import {
  mapPostStats,
  PILLAR_ICON,
  PILLAR_LABEL,
  timeAgo,
  visibilityHint,
} from "@/lib/connectFormat";

export function ConnectFeedCard({
  post,
  myUserId,
  myName,
}: {
  post: CommunityPostItem;
  myUserId?: string;
  myName: string;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const inval = useConnectInvalidate();

  const isOwn = Boolean(myUserId && post.userId === myUserId);
  const [reacted, setReacted] = useState(post.viewerLiked);
  const [reaction, setReaction] = useState<ConnectReactionId>("strong");
  const [saved, setSaved] = useState(post.viewerSaved);
  const [showReactions, setShowReactions] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<LocalComment[]>([]);
  const [hidden, setHidden] = useState(false);

  const reactScale = useSharedValue(1);
  const reactStyle = useAnimatedStyle(() => ({ transform: [{ scale: reactScale.value }] }));

  const toggleReaction = useToggleCommunityReaction();
  const savePost = useSaveConnectPost();
  const unsavePost = useUnsaveConnectPost();
  const report = useReportCommunityPost();
  const addComment = useAddCommunityComment();
  const deletePost = useDeleteCommunityPost();

  const stats = useMemo(() => mapPostStats(post.stats), [post.stats]);
  const vis = visibilityHint(post.visibility);
  const activeReaction = reactionById(reaction);

  const applyReaction = (id: ConnectReactionId) => {
    tapFeedback();
    setShowReactions(false);
    const wasReacted = reacted;
    const nextReacted = wasReacted && reaction === id ? false : true;
    setReacted(nextReacted);
    setReaction(id);
    if (nextReacted && !reduce) {
      reactScale.value = withSequence(
        withTiming(1.35, { duration: 120 }),
        withTiming(0.92, { duration: 80 }),
        withTiming(1, { duration: 80 }),
      );
    }
    toggleReaction.mutate(
      { id: post.id, data: { type: id } },
      { onError: () => setReacted(wasReacted) },
    );
  };

  const primaryReactionTap = () => {
    if (reacted) {
      applyReaction(reaction);
    } else {
      applyReaction("strong");
    }
  };

  const toggleSave = () => {
    tapFeedback();
    const next = !saved;
    setSaved(next);
    const opts = {
      onError: () => setSaved(!next),
      onSuccess: () => inval.invalidateSaved(),
    };
    if (next) savePost.mutate({ id: post.id }, opts);
    else unsavePost.mutate({ id: post.id }, opts);
    showToast({ message: next ? "Gespeichert." : "Aus Speichern entfernt." });
  };

  const onAddComment = (content: string) => {
    const optimistic: LocalComment = {
      id: `local-${Date.now()}`,
      authorName: myName,
      content,
      createdAt: new Date().toISOString(),
    };
    setComments((prev) => [...prev, optimistic]);
    addComment.mutate({ id: post.id, data: { content } });
  };

  const onReport = () => {
    tapFeedback();
    setHidden(true);
    report.mutate(
      { id: post.id, data: { reason: "inappropriate" } },
      { onSuccess: () => showToast({ message: "Beitrag gemeldet und ausgeblendet." }) },
    );
  };

  const onDelete = () => {
    tapFeedback();
    setHidden(true);
    deletePost.mutate(
      { id: post.id },
      {
        onSuccess: () => {
          inval.invalidateFeed();
          showToast({ message: "Beitrag gelöscht." });
        },
        onError: () => setHidden(false),
      },
    );
  };

  const openProfile = () => {
    if (isOwn) return;
    router.push(`/connect-profile/${post.userId}` as never);
  };

  if (hidden) return null;

  const pillarLabel = PILLAR_LABEL[post.pillar];
  const media = post.mediaUrls?.[0];

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={openProfile} style={styles.authorRow}>
          <View style={[styles.avatar, { backgroundColor: c.surfaceSunken }]}>
            <Text style={[styles.avatarTxt, { color: c.ink }]}>
              {(post.authorName || "?").charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.nameRow}>
              <Text style={[styles.authorName, { color: c.ink }]} numberOfLines={1}>
                {post.authorName}
              </Text>
              {post.authorIsVerified ? <VerificationBadge size={14} /> : null}
            </View>
            <View style={styles.metaRow}>
              <Text style={[styles.metaLine, { color: c.tertiary }]} numberOfLines={1}>
                @{post.authorUsername} · {timeAgo(post.createdAt)}
              </Text>
              <Feather name={vis.icon as never} size={10} color={c.tertiary} />
            </View>
          </View>
        </Pressable>

        {pillarLabel ? (
          <View style={[styles.pillarBadge, { backgroundColor: c.surfaceSunken }]}>
            <Feather name={(PILLAR_ICON[post.pillar] ?? "circle") as never} size={11} color={c.secondary} />
            <Text style={[styles.pillarTxt, { color: c.secondary }]}>{pillarLabel}</Text>
          </View>
        ) : null}
      </View>

      {/* Caption */}
      {post.caption ? <Text style={[styles.caption, { color: c.ink }]}>{post.caption}</Text> : null}

      {/* Media */}
      {media ? (
        <Image source={{ uri: media }} style={styles.media} resizeMode="cover" />
      ) : null}

      {/* Stats */}
      {stats.length > 0 ? (
        <View style={[styles.statsCard, { backgroundColor: c.surfaceSunken, borderRadius: c.radiusSm }]}>
          {stats.map((s, i) => (
            <View
              key={`${s.label}-${i}`}
              style={[styles.statRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}
            >
              <Feather name={s.icon as never} size={13} color={c.secondary} />
              <Text style={[styles.statLabel, { color: c.secondary }]} numberOfLines={1}>{s.label}</Text>
              <Text style={[styles.statValue, { color: c.ink }]} numberOfLines={1}>{s.value}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {/* Health disclaimer */}
      {post.healthDisclaimer ? (
        <View style={styles.disclaimerRow}>
          <Feather name="info" size={11} color={c.tertiary} />
          <Text style={[styles.disclaimerTxt, { color: c.tertiary }]}>
            Persönliche Erfahrung — keine medizinische Beratung.
          </Text>
        </View>
      ) : null}

      {/* Reaction picker */}
      {showReactions ? (
        <View style={[styles.reactionBar, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
          {CONNECT_REACTIONS.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => applyReaction(r.id)}
              style={styles.reactionChip}
              accessibilityLabel={r.label}
            >
              <Feather name={r.icon} size={17} color={reaction === r.id && reacted ? c.ink : c.secondary} />
              <Text style={[styles.reactionLbl, { color: c.tertiary }]}>{r.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {/* Action row */}
      <View style={[styles.actionRow, { borderTopColor: c.border }]}>
        <Pressable
          onPress={primaryReactionTap}
          onLongPress={() => setShowReactions((v) => !v)}
          delayLongPress={220}
          style={styles.actionBtn}
        >
          <Animated.View style={reactStyle}>
            <Feather name={activeReaction.icon} size={19} color={reacted ? c.ink : c.secondary} />
          </Animated.View>
          <Text style={[styles.actionTxt, { color: reacted ? c.ink : c.secondary, fontFamily: reacted ? "Inter_600SemiBold" : "Inter_400Regular" }]}>
            {reacted ? activeReaction.label : "Reagieren"}
          </Text>
        </Pressable>

        <Pressable onPress={() => setShowComments(true)} style={styles.actionBtn}>
          <Feather name="message-circle" size={19} color={c.secondary} />
          <Text style={[styles.actionTxt, { color: c.secondary }]}>Kommentieren</Text>
        </Pressable>

        <Pressable onPress={toggleSave} style={styles.actionBtn}>
          <Feather name="bookmark" size={19} color={saved ? c.ink : c.secondary} />
        </Pressable>

        <Pressable onPress={isOwn ? onDelete : onReport} style={[styles.actionBtn, { flex: 0, paddingHorizontal: 14 }]}>
          <Feather name={isOwn ? "trash-2" : "flag"} size={17} color={c.tertiary} />
        </Pressable>
      </View>

      <ConnectComments
        visible={showComments}
        onClose={() => setShowComments(false)}
        comments={comments}
        onAdd={onAddComment}
        submitting={addComment.isPending}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, overflow: "hidden", marginBottom: 14 },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 14, paddingBottom: 0 },
  authorRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  avatarTxt: { fontFamily: "Inter_700Bold", fontSize: 15 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  authorName: { fontFamily: "Inter_600SemiBold", fontSize: 14, flexShrink: 1 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 1 },
  metaLine: { fontFamily: "Inter_400Regular", fontSize: 11.5 },
  pillarBadge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  pillarTxt: { fontFamily: "Inter_500Medium", fontSize: 11 },
  caption: { fontFamily: "Inter_400Regular", fontSize: 14.5, lineHeight: 21, padding: 14, paddingTop: 10 },
  media: { width: "100%", aspectRatio: 4 / 3, backgroundColor: "#ECECEE" },
  statsCard: { marginHorizontal: 14, marginTop: 12, paddingHorizontal: 14, overflow: "hidden" },
  statRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10 },
  statLabel: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 12.5 },
  statValue: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  disclaimerRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingTop: 10 },
  disclaimerTxt: { fontFamily: "Inter_400Regular", fontSize: 11 },
  reactionBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginHorizontal: 14,
    marginTop: 12,
    padding: 8,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  reactionChip: { alignItems: "center", gap: 3, paddingHorizontal: 10, paddingVertical: 6 },
  reactionLbl: { fontFamily: "Inter_500Medium", fontSize: 10 },
  actionRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, marginTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  actionBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingVertical: 11 },
  actionTxt: { fontFamily: "Inter_400Regular", fontSize: 12.5 },
});
