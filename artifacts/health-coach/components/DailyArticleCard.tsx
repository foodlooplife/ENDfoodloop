/**
 * DailyArticleCard — shows the daily AI-generated health article in the Mind Pillar.
 * Monochrome, Apple-quality design. Tap navigates to the article reader.
 */

import React, { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View, ActivityIndicator } from "react-native";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useColors } from "@/hooks/useColors";
import { useStableGetToken } from "@/hooks/useStableGetToken";
import { tapFeedback, withAlpha } from "@/components/ui";
import { getTodaySeedArticle, type SeedArticle } from "@/lib/seedArticles";

const BASE_URL = (process.env["EXPO_PUBLIC_API_BASE_URL"] ?? "").replace(/\/$/, "");
const CACHE_KEY = "daily_article_card_cache";
const STREAK_CACHE_KEY = "article_streak_cache";
const POINTS_CACHE_KEY = "article_points_cache";

interface ArticleListItem {
  id: string;
  date: string;
  title: string;
  subtitle?: string;
  category: string;
  readingTimeMin: number;
  teaser: string;
  status: string;
  read?: boolean;
  saved?: boolean;
}

function isSeedArticle(a: SeedArticle | ArticleListItem): a is SeedArticle {
  return "intro" in a;
}

export function DailyArticleCard() {
  const c = useColors();
  const getToken = useStableGetToken();
  const [article, setArticle] = useState<ArticleListItem | SeedArticle | null>(null);
  const [loading, setLoading] = useState(true);
  const [streak, setStreak] = useState(0);
  const [knowledgePoints, setKnowledgePoints] = useState(0);

  const fetchArticle = useCallback(async () => {
    try {
      const token = await getToken().catch(() => null);
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`${BASE_URL}/api/articles/today`, {
        headers,
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const data: ArticleListItem = await res.json();
        setArticle(data);
        await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(data));
        return;
      }
    } catch {
      // network error — use cache
    }

    // Try cache
    try {
      const cached = await AsyncStorage.getItem(CACHE_KEY);
      if (cached) {
        const data: ArticleListItem = JSON.parse(cached);
        // Only use cache if date matches today
        const today = new Date().toISOString().split("T")[0];
        if (data.date === today) {
          setArticle(data);
          return;
        }
      }
    } catch {}

    // Seed fallback
    setArticle(getTodaySeedArticle());
  }, [getToken]);

  const fetchStreak = useCallback(async () => {
    try {
      const [streakCached, pointsCached] = await Promise.all([
        AsyncStorage.getItem(STREAK_CACHE_KEY),
        AsyncStorage.getItem(POINTS_CACHE_KEY),
      ]);
      if (streakCached) setStreak(parseInt(streakCached, 10));
      if (pointsCached) setKnowledgePoints(parseInt(pointsCached, 10));
    } catch {}
  }, []);

  useEffect(() => {
    Promise.all([fetchArticle(), fetchStreak()]).finally(() => setLoading(false));
  }, [fetchArticle, fetchStreak]);

  if (loading) {
    return (
      <View
        style={{
          backgroundColor: c.surface,
          borderRadius: c.radiusLg,
          borderWidth: 1,
          borderColor: c.border,
          padding: 20,
          alignItems: "center",
          justifyContent: "center",
          minHeight: 120,
        }}
      >
        <ActivityIndicator color={c.secondary} size="small" />
      </View>
    );
  }

  if (!article) return null;

  const isRead = !isSeedArticle(article) && (article as ArticleListItem).read;
  const isSaved = !isSeedArticle(article) && (article as ArticleListItem).saved;

  function navigateToArticle() {
    tapFeedback();
    if (isSeedArticle(article!)) {
      // Pass seed data via params
      router.push({
        pathname: "/article/[id]",
        params: { id: article!.id, seed: "1" },
      } as any);
    } else {
      router.push({
        pathname: "/article/[id]",
        params: { id: article!.id },
      } as any);
    }
  }

  return (
    <Pressable
      onPress={navigateToArticle}
      style={({ pressed }) => ({
        backgroundColor: c.surface,
        borderRadius: c.radiusLg,
        borderWidth: 1,
        borderColor: c.border,
        overflow: "hidden",
        opacity: pressed ? 0.92 : 1,
      })}
      accessibilityRole="button"
      accessibilityLabel={`Artikel lesen: ${article.title}`}
    >
      {/* Top bar: category chip + streak */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 16,
          paddingTop: 14,
          paddingBottom: 10,
        }}
      >
        {/* Category chip */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
            backgroundColor: c.ink,
            borderRadius: 20,
            paddingHorizontal: 10,
            paddingVertical: 4,
          }}
        >
          <Feather name="book-open" size={10} color="#fff" />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: "#fff" }}>
            {article.category}
          </Text>
        </View>

        {/* Streak + points */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          {streak > 0 && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              <Feather name="zap" size={12} color={c.secondary} />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.secondary }}>
                {streak}
              </Text>
            </View>
          )}
          {knowledgePoints > 0 && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              <Feather name="award" size={12} color={c.secondary} />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.secondary }}>
                {knowledgePoints}
              </Text>
            </View>
          )}
          {isRead && (
            <View
              style={{
                width: 20,
                height: 20,
                borderRadius: 10,
                backgroundColor: c.ink,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Feather name="check" size={11} color="#fff" />
            </View>
          )}
        </View>
      </View>

      {/* Content */}
      <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
        <Text
          style={{
            fontFamily: "Inter_700Bold",
            fontSize: 16,
            color: c.ink,
            letterSpacing: -0.3,
            lineHeight: 22,
            marginBottom: 6,
          }}
          numberOfLines={2}
        >
          {article.title}
        </Text>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 13,
            color: c.secondary,
            lineHeight: 19,
          }}
          numberOfLines={2}
        >
          {article.teaser}
        </Text>
      </View>

      {/* Footer: reading time + actions */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 16,
          paddingVertical: 11,
          borderTopWidth: 1,
          borderTopColor: c.border,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Feather name="clock" size={12} color={c.tertiary} />
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>
            {article.readingTimeMin} Min Lesezeit
          </Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {isSaved && <Feather name="bookmark" size={14} color={c.ink} />}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>
              Lesen
            </Text>
            <Feather name="arrow-right" size={12} color={c.ink} />
          </View>
        </View>
      </View>

      {/* Archive link */}
      <Pressable
        onPress={(e) => {
          e.stopPropagation?.();
          tapFeedback();
          router.push("/article/archive" as any);
        }}
        style={({ pressed }) => ({
          paddingHorizontal: 16,
          paddingBottom: 12,
          opacity: pressed ? 0.6 : 1,
        })}
        hitSlop={8}
      >
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 12,
            color: c.tertiary,
            textDecorationLine: "underline",
          }}
        >
          Alle Artikel ansehen →
        </Text>
      </Pressable>
    </Pressable>
  );
}
