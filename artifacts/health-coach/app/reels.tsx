import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CommentsSheet } from "@/components/connect/CommentsSheet";
import { tapFeedback } from "@/components/ui";
import type { ConnectComment } from "@/lib/types";
import { useGetArticleToday, type ArticleFull } from "@workspace/api-client-react";

interface Reel {
  id: string;
  title: string;
  author: string;
  initial: string;
  category: string;
  icon: string;
  description: string;
  cta: string;
  ctaRoute?: string;
  likeCount: number;
  saveCount: number;
  commentCount: number;
  isArticle?: boolean;
}

const CATEGORY_MAP: Record<string, { icon: string; pillar: string }> = {
  Schlaf: { icon: "moon", pillar: "Recovery" },
  Stress: { icon: "cloud", pillar: "Mind" },
  Fokus: { icon: "zap", pillar: "Mind" },
  Körper: { icon: "activity", pillar: "Move" },
  Training: { icon: "wind", pillar: "Move" },
  Ernährung: { icon: "coffee", pillar: "Fuel" },
  Regeneration: { icon: "heart", pillar: "Recovery" },
};

function stableCount(seed: string, base: number, range: number): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return base + (hash % range);
}

function articleToReel(article: ArticleFull): Reel {
  const cat = CATEGORY_MAP[(article as unknown as Record<string, string>).category ?? ""] ??
    { icon: "zap", pillar: "Gesundheit" };
  const teaser: string =
    (article as unknown as Record<string, string>).teaser ??
    (article as unknown as Record<string, string>).summary ??
    "";
  return {
    id: `article-${article.id}`,
    title: article.title,
    author: "FoodLoop Coach",
    initial: "F",
    category: cat.pillar,
    icon: cat.icon,
    description: teaser,
    cta: "Artikel lesen",
    likeCount: stableCount(article.id + "l", 200, 600),
    saveCount: stableCount(article.id + "s", 40, 250),
    commentCount: stableCount(article.id + "c", 8, 80),
    isArticle: true,
  };
}

const CURATED_REELS: Reel[] = [
  {
    id: "r1",
    title: "HRV verstehen in 60 Sekunden",
    author: "FoodLoop Coach",
    initial: "F",
    category: "Recovery",
    icon: "heart",
    description: "Was ist HRV? Warum steigt sie nachts? Wie du deinen Recover-Score davon abhängig machst — schnell erklärt.",
    cta: "Recover-Pillar öffnen",
    ctaRoute: "/pillar/recover",
    likeCount: 412,
    saveCount: 89,
    commentCount: 34,
  },
  {
    id: "r2",
    title: "Zone-2-Training — der unterschätzte Schlüssel",
    author: "Tobias R.",
    initial: "T",
    category: "Move",
    icon: "wind",
    description: "Warum langsames Laufen dich schneller macht. Zone 2 für Longevity & aerobe Basis — erklärt mit echten Daten.",
    cta: "Move-Protokoll starten",
    ctaRoute: "/pillar/move",
    likeCount: 867,
    saveCount: 211,
    commentCount: 78,
  },
  {
    id: "r3",
    title: "Meal Prep in 30 Minuten",
    author: "Mira S.",
    initial: "M",
    category: "Fuel",
    icon: "coffee",
    description: "Protein-Bowl, Overnight Oats und Lunchbox — alles in 30 Minuten vorbereitet. Dein Score dankt es dir.",
    cta: "Mahlzeitenplaner öffnen",
    ctaRoute: "/pillar/fuel",
    likeCount: 623,
    saveCount: 154,
    commentCount: 47,
  },
  {
    id: "r4",
    title: "Box Breathing live — 5 Minuten",
    author: "Jonas K.",
    initial: "J",
    category: "Mind",
    icon: "cloud",
    description: "4-4-4-4 Box Breathing live mitgemacht. Stressabbau in Echtzeit — perfekt für vor dem Schlafen.",
    cta: "Atemprotokoll starten",
    ctaRoute: "/protocol/nsdr",
    likeCount: 298,
    saveCount: 77,
    commentCount: 22,
  },
  {
    id: "r5",
    title: "Yin Yoga für Sportler",
    author: "Prana Yoga Haus",
    initial: "P",
    category: "Recovery",
    icon: "moon",
    description: "5 Yin-Positionen für aktive Erholung — geeignet für alle Levels. Dein Recover-Score wird es zeigen.",
    cta: "Session buchen",
    ctaRoute: "/partner/p1",
    likeCount: 344,
    saveCount: 96,
    commentCount: 31,
  },
];

export default function ReelsScreen() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [likedReels, setLikedReels] = useState<Set<string>>(new Set());
  const [savedReels, setSavedReels] = useState<Set<string>>(new Set());
  const [comments, setComments] = useState<Record<string, ConnectComment[]>>({});
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);

  const { data: todayArticle, isLoading } = useGetArticleToday();

  const reels: Reel[] = todayArticle
    ? [articleToReel(todayArticle), ...CURATED_REELS]
    : CURATED_REELS;

  const ITEM_HEIGHT = height;

  const toggleLike = (id: string) => {
    tapFeedback();
    setLikedReels((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSave = (id: string) => {
    tapFeedback();
    setSavedReels((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openComments = (id: string) => {
    tapFeedback();
    setOpenCommentsId(id);
  };

  const addComment = (reelId: string, text: string) => {
    setComments((prev) => ({
      ...prev,
      [reelId]: [
        ...(prev[reelId] ?? []),
        {
          id: `${reelId}-${Date.now()}`,
          authorName: "Du",
          initial: "D",
          text,
          timeAgo: "gerade eben",
        },
      ],
    }));
  };

  const shareReel = (reel: Reel) => {
    tapFeedback();
    Share.share({ message: `${reel.title} — ${reel.description}` }).catch(() => {});
  };

  if (isLoading && reels.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: "#000", alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color="#fff" />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <Pressable
        onPress={() => { tapFeedback(); router.back(); }}
        style={[styles.backBtn, { top: insets.top + 12 }]}
      >
        <Feather name="x" size={22} color="#fff" />
      </Pressable>

      <Text style={[styles.headerTitle, { top: insets.top + 14 }]}>Loop Reels</Text>

      <FlatList
        data={reels}
        keyExtractor={(r) => r.id}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_HEIGHT}
        decelerationRate="fast"
        renderItem={({ item }) => {
          const liked = likedReels.has(item.id);
          const saved = savedReels.has(item.id);
          const totalLikes = item.likeCount + (liked ? 1 : 0);
          return (
            <View style={[styles.reelCard, { height: ITEM_HEIGHT, backgroundColor: "#1D1D1F" }]}>
              <View style={styles.reelVisual}>
                <View style={[styles.reelIconWrap, { backgroundColor: "rgba(255,255,255,0.12)" }]}>
                  <Feather name={item.icon as never} size={44} color="#fff" />
                </View>
                <View style={[styles.categoryPill, { backgroundColor: "rgba(255,255,255,0.15)" }]}>
                  <Text style={styles.categoryPillTxt}>{item.category}</Text>
                </View>
              </View>

              <View style={[styles.actionsCol, { paddingBottom: insets.bottom + 80 }]}>
                <View style={[styles.reelAvatar, { backgroundColor: "rgba(255,255,255,0.2)" }]}>
                  <Text style={styles.reelAvatarTxt}>{item.initial}</Text>
                </View>

                <Pressable onPress={() => toggleLike(item.id)} style={styles.actionItem}>
                  <Feather name="heart" size={26} color={liked ? "#fff" : "rgba(255,255,255,0.85)"} />
                  <Text style={styles.actionCount}>{totalLikes.toLocaleString("de-DE")}</Text>
                </Pressable>

                <Pressable onPress={() => openComments(item.id)} style={styles.actionItem}>
                  <Feather name="message-circle" size={26} color="rgba(255,255,255,0.85)" />
                  <Text style={styles.actionCount}>{item.commentCount + (comments[item.id]?.length ?? 0)}</Text>
                </Pressable>

                <Pressable onPress={() => toggleSave(item.id)} style={styles.actionItem}>
                  <Feather name="bookmark" size={26} color={saved ? "#fff" : "rgba(255,255,255,0.85)"} />
                  <Text style={styles.actionCount}>{(item.saveCount + (saved ? 1 : 0)).toLocaleString("de-DE")}</Text>
                </Pressable>

                <Pressable onPress={() => shareReel(item)} style={styles.actionItem}>
                  <Feather name="share-2" size={26} color="rgba(255,255,255,0.85)" />
                </Pressable>
              </View>

              <CommentsSheet
                visible={openCommentsId === item.id}
                onClose={() => setOpenCommentsId(null)}
                postId={item.id}
                extraComments={comments[item.id] ?? []}
                onAddComment={(text) => addComment(item.id, text)}
                authorName={item.author}
              />

              <View style={[styles.bottomInfo, { paddingBottom: insets.bottom + 90 }]}>
                <Text style={styles.reelAuthor}>@{item.author}</Text>
                <Text style={styles.reelTitle}>{item.title}</Text>
                <Text style={styles.reelDesc} numberOfLines={3}>{item.description}</Text>
                {item.ctaRoute ? (
                  <Pressable
                    onPress={() => { tapFeedback(); router.push(item.ctaRoute as never); }}
                    style={styles.reelCta}
                  >
                    <Text style={styles.reelCtaTxt}>{item.cta}</Text>
                    <Feather name="arrow-right" size={14} color="#000" />
                  </Pressable>
                ) : null}
              </View>

              {item.isArticle && (
                <View style={[styles.articleBadge, { top: insets.top + 50 }]}>
                  <Feather name="file-text" size={10} color="rgba(255,255,255,0.8)" />
                  <Text style={styles.articleBadgeTxt}>HEUTE</Text>
                </View>
              )}
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  backBtn: { position: "absolute", left: 16, zIndex: 10, width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.4)", alignItems: "center", justifyContent: "center" },
  headerTitle: { position: "absolute", left: 0, right: 0, textAlign: "center", fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff", zIndex: 5 },
  reelCard: { position: "relative", overflow: "hidden" },
  reelVisual: { flex: 1, alignItems: "center", justifyContent: "center" },
  reelIconWrap: { width: 100, height: 100, borderRadius: 50, alignItems: "center", justifyContent: "center" },
  categoryPill: { marginTop: 16, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
  categoryPillTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" },
  actionsCol: { position: "absolute", right: 14, bottom: 0, alignItems: "center", gap: 20 },
  reelAvatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  reelAvatarTxt: { fontFamily: "Inter_700Bold", fontSize: 16, color: "#fff" },
  actionItem: { alignItems: "center", gap: 4 },
  actionCount: { fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#fff" },
  bottomInfo: { position: "absolute", left: 16, right: 80, bottom: 0 },
  reelAuthor: { fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff", marginBottom: 4 },
  reelTitle: { fontFamily: "Inter_700Bold", fontSize: 18, color: "#fff", letterSpacing: -0.3, marginBottom: 6 },
  reelDesc: { fontFamily: "Inter_400Regular", fontSize: 13.5, color: "rgba(255,255,255,0.8)", lineHeight: 20, marginBottom: 12 },
  reelCta: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#fff", paddingVertical: 10, paddingHorizontal: 16, borderRadius: 22, alignSelf: "flex-start" },
  reelCtaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#000" },
  articleBadge: { position: "absolute", left: 16, flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 999 },
  articleBadgeTxt: { fontFamily: "Inter_600SemiBold", fontSize: 10, color: "rgba(255,255,255,0.8)", letterSpacing: 0.5 },
});
