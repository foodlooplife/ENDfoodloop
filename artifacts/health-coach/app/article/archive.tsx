/**
 * Article Archive & Favorites Screen
 *
 * FlatList of all published articles with:
 * - Category filter chips (Stress / Schlaf / Fokus / Körper / Training / Ernährung / Regeneration)
 * - Favorites toggle (show only saved articles)
 * - Read status indicators
 * - EmptyState when no articles
 * - Pulls seed articles as fallback
 */

import React, { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { Stack, router } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { useStableGetToken } from "@/hooks/useStableGetToken";
import { tapFeedback, EmptyState, withAlpha } from "@/components/ui";
import { ScoreConnectionBadge } from "@/components/ScoreConnectionBadge";
import { CoreNavBar } from "@/components/CoreNavBar";
import { SEED_ARTICLES } from "@/lib/seedArticles";

const BASE_URL = (process.env["EXPO_PUBLIC_API_BASE_URL"] ?? "").replace(/\/$/, "");

const CATEGORIES = ["Alle", "Schlaf", "Stress", "Fokus", "Körper", "Training", "Ernährung", "Regeneration"] as const;

interface ArticleItem {
  id: string;
  date: string;
  title: string;
  category: string;
  readingTimeMin: number;
  teaser: string;
  read?: boolean;
  saved?: boolean;
}

export default function ArticleArchiveScreen() {
  const c = useColors();
  const getToken = useStableGetToken();
  const [articles, setArticles] = useState<ArticleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [category, setCategory] = useState<string>("Alle");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  const fetchArticles = useCallback(async (p = 1, append = false) => {
    try {
      const params = new URLSearchParams({ page: String(p), limit: "20" });
      if (category !== "Alle") params.set("category", category);
      if (favoritesOnly) params.set("saved", "1");
      const token = await getToken().catch(() => null);
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`${BASE_URL}/api/articles?${params}`, {
        headers,
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const data = await res.json() as { articles: ArticleItem[]; page: number; limit: number };
        setHasMore(data.articles.length >= 20);
        setArticles((prev) => append ? [...prev, ...data.articles] : data.articles);
        return;
      }
    } catch {}

    // Seed fallback — show all seeds (client-side favorites filter applied below)
    if (!append) {
      const seeds = SEED_ARTICLES.map((s) => ({
        id: s.id,
        date: s.date,
        title: s.title,
        category: s.category,
        readingTimeMin: s.readingTimeMin,
        teaser: s.teaser,
        read: false,
        saved: false,
      }));
      setArticles(seeds);
      setHasMore(false);
    }
  }, [category, favoritesOnly, getToken]);

  useEffect(() => {
    setPage(1);
    setLoading(true);
    fetchArticles(1, false).finally(() => setLoading(false));
  }, [fetchArticles]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setPage(1);
    await fetchArticles(1, false);
    setRefreshing(false);
  }, [fetchArticles]);

  const loadMore = useCallback(async () => {
    if (!hasMore || loading || refreshing) return;
    const nextPage = page + 1;
    setPage(nextPage);
    await fetchArticles(nextPage, true);
  }, [hasMore, loading, refreshing, page, fetchArticles]);

  const displayed = articles.filter((a) => {
    if (favoritesOnly && !a.saved) return false;
    return true;
  });

  function renderArticle({ item }: { item: ArticleItem }) {
    return (
      <Pressable
        onPress={() => {
          tapFeedback();
          router.push({ pathname: "/article/[id]", params: { id: item.id } } as any);
        }}
        style={({ pressed }) => ({
          backgroundColor: c.surface,
          borderRadius: c.radiusLg,
          borderWidth: 1,
          borderColor: c.border,
          marginBottom: 10,
          overflow: "hidden",
          opacity: pressed ? 0.92 : 1,
        })}
      >
        {/* Category + read indicator */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 14,
            paddingTop: 13,
            paddingBottom: 8,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              backgroundColor: withAlpha(c.ink, 0.08),
              borderRadius: 20,
              paddingHorizontal: 8,
              paddingVertical: 3,
            }}
          >
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.secondary }}>
              {item.category}
            </Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {item.saved && <Feather name="bookmark" size={13} color={c.secondary} />}
            {item.read && (
              <View
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 9,
                  backgroundColor: c.ink,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Feather name="check" size={10} color="#fff" />
              </View>
            )}
          </View>
        </View>

        <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}>
          <Text
            style={{
              fontFamily: "Inter_700Bold",
              fontSize: 15,
              color: c.ink,
              letterSpacing: -0.2,
              lineHeight: 21,
              marginBottom: 5,
            }}
            numberOfLines={2}
          >
            {item.title}
          </Text>
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 13,
              color: c.secondary,
              lineHeight: 18,
            }}
            numberOfLines={2}
          >
            {item.teaser}
          </Text>
        </View>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 14,
            paddingVertical: 9,
            borderTopWidth: 1,
            borderTopColor: c.border,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Feather name="clock" size={11} color={c.tertiary} />
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>
              {item.readingTimeMin} Min
            </Text>
          </View>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>
            {new Date(item.date).toLocaleDateString("de-DE", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </Text>
        </View>
      </Pressable>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: "Artikel-Archiv" }} />
      <View style={{ flex: 1, backgroundColor: c.background }}>
        {/* Favorites toggle + filter chips */}
        <View
          style={{
            borderBottomWidth: 1,
            borderBottomColor: c.border,
            backgroundColor: c.background,
          }}
        >
          <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
            <ScoreConnectionBadge subScore="lifestyle" text="Gelesene Artikel zählen in deinen Lifestyle-Anteil" />
          </View>

          {/* Favorites toggle */}
          <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>
            <Pressable
              onPress={() => { tapFeedback(); setFavoritesOnly((v) => !v); }}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 7,
                alignSelf: "flex-start",
                backgroundColor: favoritesOnly ? c.ink : c.surface,
                borderRadius: 20,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderWidth: 1,
                borderColor: favoritesOnly ? c.ink : c.border,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <Feather name="bookmark" size={13} color={favoritesOnly ? "#fff" : c.secondary} />
              <Text
                style={{
                  fontFamily: "Inter_600SemiBold",
                  fontSize: 13,
                  color: favoritesOnly ? "#fff" : c.secondary,
                }}
              >
                Gespeicherte
              </Text>
            </Pressable>
          </View>

          {/* Category chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 10, gap: 7 }}
          >
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => { tapFeedback(); setCategory(cat); }}
                  style={({ pressed }) => ({
                    backgroundColor: active ? c.ink : c.surface,
                    borderRadius: 20,
                    paddingHorizontal: 13,
                    paddingVertical: 6,
                    borderWidth: 1,
                    borderColor: active ? c.ink : c.border,
                    opacity: pressed ? 0.75 : 1,
                  })}
                >
                  <Text
                    style={{
                      fontFamily: "Inter_600SemiBold",
                      fontSize: 13,
                      color: active ? "#fff" : c.secondary,
                    }}
                  >
                    {cat}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Article list */}
        <FlatList
          data={displayed}
          keyExtractor={(item) => item.id}
          renderItem={renderArticle}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={c.secondary}
            />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.3}
          ListFooterComponent={displayed.length > 0 ? <CoreNavBar /> : null}
          ListEmptyComponent={
            loading ? null : (
              <EmptyState
                icon={favoritesOnly ? "bookmark" : "book-open"}
                title={favoritesOnly ? "Noch keine Favoriten" : "Noch keine Artikel"}
                message={
                  favoritesOnly
                    ? "Speichere Artikel, die du wieder lesen möchtest."
                    : "Täglich erscheint ein neuer Artikel."
                }
              />
            )
          }
        />
      </View>
    </>
  );
}
