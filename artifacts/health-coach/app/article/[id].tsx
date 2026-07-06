/**
 * Article Reader Screen
 *
 * Full article view with:
 * - Reading progress bar (scroll offset / content height)
 * - Chapter structure: Intro → Body → FoodLoop-Relevanz → Tagesimpuls → Takeaways
 * - Auto mark-as-read when scroll reaches 90%
 * - Bookmark icon in header
 * - Quiz card with single-attempt, animated success
 * - Reanimated FadeIn entrance
 * - Disclaimer footer always visible
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { Feather } from "@expo/vector-icons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "@clerk/expo";
import { useColors } from "@/hooks/useColors";
import { showToast } from "@/components/StatusToast";
import { tapFeedback, withAlpha } from "@/components/ui";
import { ScoreConnectionBadge } from "@/components/ScoreConnectionBadge";
import { CoreNavBar } from "@/components/CoreNavBar";
import { getTodaySeedArticle, SEED_ARTICLES, type SeedArticle } from "@/lib/seedArticles";

const BASE_URL = (process.env["EXPO_PUBLIC_API_BASE_URL"] ?? "").replace(/\/$/, "");
const ARTICLE_DISCLAIMER =
  "Dieser Artikel dient der Gesundheitsbildung und ersetzt keine medizinische Beratung.";

interface FullArticle {
  id: string;
  date: string;
  title: string;
  subtitle?: string;
  category: string;
  readingTimeMin: number;
  teaser: string;
  intro: string;
  body: string;
  foodloopRelevance: string;
  dailyAction: string;
  summaryTakeaways: string[];
  quizQuestion?: string;
  quizAnswers?: string[];
  correctAnswerIndex?: number;
  read?: boolean;
  saved?: boolean;
}

export default function ArticleScreen() {
  const c = useColors();
  const { getToken } = useAuth();
  const { id, seed } = useLocalSearchParams<{ id: string; seed?: string }>();
  const [article, setArticle] = useState<FullArticle | null>(null);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(0);
  const [isSaved, setIsSaved] = useState(false);
  const [isRead, setIsRead] = useState(false);
  const [markedRead, setMarkedRead] = useState(false);
  const [quizState, setQuizState] = useState<"idle" | "answered">("idle");
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [pointsEarned, setPointsEarned] = useState(0);
  const [streak, setStreak] = useState(0);
  const [linkedProducts, setLinkedProducts] = useState<{
    id: string;
    name: string;
    brand: string;
    pillar: string;
    priceCents: number;
    blurb?: string | null;
    evidenceTier: number;
  }[]>([]);
  const scrollRef = useRef<ScrollView>(null);
  const contentHeight = useRef(0);

  // Quiz success animation
  const checkScale = useSharedValue(0);
  const pointsOpacity = useSharedValue(0);

  const checkStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkScale.value }],
  }));
  const pointsStyle = useAnimatedStyle(() => ({ opacity: pointsOpacity.value }));

  const loadArticle = useCallback(async () => {
    if (seed === "1") {
      // Seed article — find by id or use today's
      const found = SEED_ARTICLES.find((a) => a.id === id) ?? getTodaySeedArticle();
      setArticle(found as unknown as FullArticle);
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`${BASE_URL}/api/articles/${id}`, {
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const data: FullArticle = await res.json();
        setArticle(data);
        setIsSaved(data.saved ?? false);
        setIsRead(data.read ?? false);
        setLoading(false);
        return;
      }
    } catch {}

    // Seed fallback
    const seedArticle = getTodaySeedArticle();
    setArticle(seedArticle as unknown as FullArticle);
    setLoading(false);
  }, [id, seed]);

  useEffect(() => {
    void loadArticle();
  }, [loadArticle]);

  useEffect(() => {
    if (!article) return;
    const articleId = article.id;
    if (!articleId) return;
    setLinkedProducts([]);
    void (async () => {
      try {
        const res = await fetch(`${BASE_URL}/api/articles/${articleId}/products`, {
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) setLinkedProducts(await res.json());
        else setLinkedProducts([]);
      } catch { setLinkedProducts([]); }
    })();
  }, [article]);

  async function markRead(opts: { completed?: boolean; quizAnswered?: boolean; quizCorrect?: boolean } = {}) {
    if (!article || seed === "1") return;
    try {
      const token = await getToken();
      const res = await fetch(`${BASE_URL}/api/articles/${article.id}/read`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ completed: opts.completed ?? false, ...opts }),
      });
      if (res.ok) {
        const data = await res.json() as { streak: number; knowledgePoints: number; pointsEarned: number };
        setStreak(data.streak);
        setPointsEarned((p) => p + (data.pointsEarned ?? 0));
        await AsyncStorage.setItem("article_streak_cache", String(data.streak));
        await AsyncStorage.setItem("article_points_cache", String(data.knowledgePoints));
      }
    } catch {}
  }

  function onScroll(e: any) {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    if (contentSize.height <= 0) return;
    const scrolled = contentOffset.y + layoutMeasurement.height;
    const total = contentSize.height;
    const pct = Math.min(1, scrolled / total);
    setProgress(pct);

    if (pct >= 0.9 && !markedRead) {
      setMarkedRead(true);
      setIsRead(true);
      void markRead({ completed: true });
    }
  }

  async function toggleSave() {
    if (!article || seed === "1") return;
    tapFeedback();
    const newVal = !isSaved;
    setIsSaved(newVal);
    try {
      const token = await getToken();
      const res = await fetch(`${BASE_URL}/api/articles/${article.id}/save`, {
        method: newVal ? "POST" : "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) throw new Error("save failed");
    } catch {
      setIsSaved(!newVal);
      showToast({ message: "Speichern fehlgeschlagen. Bitte erneut versuchen.", icon: "alert-circle" });
    }
  }

  async function handleQuizAnswer(idx: number) {
    if (quizState === "answered" || !article) return;
    tapFeedback();
    setSelectedAnswer(idx);
    setQuizState("answered");

    const correct = idx === (article.correctAnswerIndex ?? 0);

    // Animate success
    checkScale.value = withSequence(withSpring(1.2), withSpring(1));
    pointsOpacity.value = withSequence(
      withTiming(1, { duration: 300 }),
      withTiming(1, { duration: 1200 }),
      withTiming(0, { duration: 400 }),
    );

    await markRead({ completed: true, quizAnswered: true, quizCorrect: correct });
  }

  if (loading) {
    return (
      <>
        <Stack.Screen options={{ title: "Artikel" }} />
        <View style={{ flex: 1, backgroundColor: c.background, alignItems: "center", justifyContent: "center" }}>
          <Feather name="book-open" size={32} color={c.border} />
        </View>
      </>
    );
  }

  if (!article) return null;

  const hasQuiz = article.quizQuestion && article.quizAnswers && article.quizAnswers.length >= 2;

  return (
    <>
      <Stack.Screen
        options={{
          title: article.category,
          headerRight: () => (
            <Pressable
              onPress={toggleSave}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, padding: 8 })}
              accessibilityLabel={isSaved ? "Lesezeichen entfernen" : "Artikel speichern"}
            >
              <Feather name={isSaved ? "bookmark" : "bookmark"} size={20} color={isSaved ? c.ink : c.secondary} />
            </Pressable>
          ),
        }}
      />

      {/* Progress bar */}
      <View style={{ height: 3, backgroundColor: c.border }}>
        <View
          style={{
            height: 3,
            width: `${Math.round(progress * 100)}%`,
            backgroundColor: c.ink,
          }}
        />
      </View>

      <ScrollView
        ref={scrollRef}
        style={{ flex: 1, backgroundColor: c.background }}
        contentContainerStyle={{ padding: 20, paddingBottom: 80 }}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        <Animated.View entering={FadeIn.duration(350)}>
          {/* Category chip + reading time */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 }}>
            <View
              style={{
                backgroundColor: c.ink,
                borderRadius: 20,
                paddingHorizontal: 10,
                paddingVertical: 4,
              }}
            >
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: "#fff" }}>
                {article.category}
              </Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Feather name="clock" size={12} color={c.tertiary} />
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>
                {article.readingTimeMin} Min
              </Text>
            </View>
            {isRead && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                <Feather name="check-circle" size={13} color={c.secondary} />
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary }}>
                  Gelesen
                </Text>
              </View>
            )}
          </View>

          {/* Title */}
          <Text
            style={{
              fontFamily: "Inter_700Bold",
              fontSize: 24,
              color: c.ink,
              letterSpacing: -0.5,
              lineHeight: 32,
              marginBottom: 8,
            }}
          >
            {article.title}
          </Text>

          {article.subtitle ? (
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 16,
                color: c.secondary,
                lineHeight: 24,
                marginBottom: 24,
              }}
            >
              {article.subtitle}
            </Text>
          ) : <View style={{ marginBottom: 24 }} />}

          <View style={{ height: 1, backgroundColor: c.border, marginBottom: 24 }} />

          {/* Einleitung */}
          <SectionLabel icon="book-open" label="Einleitung" color={c} />
          <Text style={bodyStyle(c)}>{article.intro}</Text>

          {/* Hauptteil */}
          <SectionLabel icon="layers" label="Hauptteil" color={c} />
          <ArticleBody text={article.body} c={c} />

          {/* FoodLoop-Relevanz */}
          <SectionLabel icon="target" label="FoodLoop-Relevanz" color={c} />
          <View
            style={{
              backgroundColor: withAlpha(c.ink, 0.04),
              borderRadius: c.radius,
              borderLeftWidth: 3,
              borderLeftColor: c.ink,
              padding: 14,
              marginBottom: 24,
            }}
          >
            <Text style={bodyStyle(c, { marginBottom: 0 })}>{article.foodloopRelevance}</Text>
          </View>

          {/* Tagesimpuls */}
          <SectionLabel icon="zap" label="Tagesimpuls" color={c} />
          <View
            style={{
              backgroundColor: c.ink,
              borderRadius: c.radius,
              padding: 16,
              marginBottom: 28,
            }}
          >
            <Text
              style={{
                fontFamily: "Inter_600SemiBold",
                fontSize: 15,
                color: "#fff",
                lineHeight: 22,
              }}
            >
              {article.dailyAction}
            </Text>
          </View>

          {/* Takeaways */}
          <SectionLabel icon="list" label="3 Takeaways" color={c} />
          <View style={{ gap: 10, marginBottom: 28 }}>
            {article.summaryTakeaways.slice(0, 3).map((t, i) => (
              <View
                key={i}
                style={{
                  flexDirection: "row",
                  gap: 12,
                  backgroundColor: c.surface,
                  borderRadius: c.radius,
                  borderWidth: 1,
                  borderColor: c.border,
                  padding: 14,
                }}
              >
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    backgroundColor: c.ink,
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    marginTop: 1,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: "Inter_700Bold",
                      fontSize: 11,
                      color: "#fff",
                    }}
                  >
                    {i + 1}
                  </Text>
                </View>
                <Text
                  style={{
                    fontFamily: "Inter_400Regular",
                    fontSize: 14,
                    color: c.ink,
                    lineHeight: 20,
                    flex: 1,
                  }}
                >
                  {t}
                </Text>
              </View>
            ))}
          </View>

          {/* Quiz */}
          {hasQuiz && (
            <QuizCard
              article={article}
              quizState={quizState}
              selectedAnswer={selectedAnswer}
              checkStyle={checkStyle}
              pointsStyle={pointsStyle}
              pointsEarned={pointsEarned}
              streak={streak}
              onAnswer={handleQuizAnswer}
              c={c}
            />
          )}

          {/* Disclaimer */}
          <View
            style={{
              marginTop: 32,
              padding: 14,
              backgroundColor: c.surface,
              borderRadius: c.radius,
              borderWidth: 1,
              borderColor: c.border,
              flexDirection: "row",
              gap: 10,
              alignItems: "flex-start",
            }}
          >
            <Feather name="info" size={14} color={c.tertiary} style={{ marginTop: 1 }} />
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 12,
                color: c.tertiary,
                lineHeight: 18,
                flex: 1,
              }}
            >
              {ARTICLE_DISCLAIMER}
            </Text>
          </View>

          {/* Passende Produkte */}
          {linkedProducts.length > 0 && (
            <View style={{ marginTop: 28 }}>
              <Text
                style={{
                  fontFamily: "Inter_700Bold",
                  fontSize: 17,
                  color: c.ink,
                  letterSpacing: -0.3,
                  marginBottom: 12,
                }}
              >
                Passende Produkte
              </Text>
              <View style={{ gap: 10 }}>
                {linkedProducts.map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      tapFeedback();
                      router.push({ pathname: "/(tabs)/shop", params: { openProduct: p.id } } as any);
                    }}
                    style={({ pressed }) => ({
                      opacity: pressed ? 0.85 : 1,
                      backgroundColor: c.surface,
                      borderRadius: c.radius,
                      borderWidth: 1,
                      borderColor: c.border,
                      padding: 14,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                    })}
                  >
                    <View
                      style={{
                        width: 40,
                        height: 40,
                        backgroundColor: c.surfaceSunken,
                        borderRadius: 10,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Feather name="package" size={18} color={c.secondary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontFamily: "Inter_600SemiBold",
                          fontSize: 14,
                          color: c.ink,
                          lineHeight: 20,
                        }}
                        numberOfLines={1}
                      >
                        {p.name}
                      </Text>
                      <Text
                        style={{
                          fontFamily: "Inter_400Regular",
                          fontSize: 12,
                          color: c.secondary,
                        }}
                      >
                        {p.brand} · {(p.priceCents / 100).toFixed(2).replace(".", ",")} €
                      </Text>
                    </View>
                    <Feather name="chevron-right" size={16} color={c.tertiary} />
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          <View style={{ marginTop: 22 }}>
            <ScoreConnectionBadge subScore="lifestyle" text="Gelesene Artikel zählen in deinen Lifestyle-Anteil" />
          </View>
          <View style={{ marginTop: 14 }}>
            <CoreNavBar />
          </View>
        </Animated.View>
      </ScrollView>
    </>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function SectionLabel({ icon, label, color: c }: { icon: string; label: string; color: any }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginBottom: 10,
      }}
    >
      <Feather name={icon as any} size={13} color={c.secondary} />
      <Text
        style={{
          fontFamily: "Inter_600SemiBold",
          fontSize: 12,
          color: c.secondary,
          letterSpacing: 0.5,
          textTransform: "uppercase",
        }}
      >
        {label}
      </Text>
    </View>
  );
}

function ArticleBody({ text, c }: { text: string; c: any }) {
  const paragraphs = text.split("\n").filter((l) => l.trim().length > 0);
  return (
    <View style={{ marginBottom: 24, gap: 8 }}>
      {paragraphs.map((p, i) => {
        const isHeading = p.startsWith("###");
        const isBullet = p.startsWith("•") || p.startsWith("- ");
        if (isHeading) {
          return (
            <Text
              key={i}
              style={{
                fontFamily: "Inter_700Bold",
                fontSize: 16,
                color: c.ink,
                letterSpacing: -0.2,
                marginTop: 10,
                marginBottom: 4,
              }}
            >
              {p.replace(/^###\s*/, "")}
            </Text>
          );
        }
        return (
          <Text
            key={i}
            style={{
              fontFamily: isBullet ? "Inter_400Regular" : "Inter_400Regular",
              fontSize: 15,
              color: isBullet ? c.secondary : c.ink,
              lineHeight: 23,
              paddingLeft: isBullet ? 4 : 0,
            }}
          >
            {p}
          </Text>
        );
      })}
    </View>
  );
}

function QuizCard({
  article,
  quizState,
  selectedAnswer,
  checkStyle,
  pointsStyle,
  pointsEarned,
  streak,
  onAnswer,
  c,
}: {
  article: FullArticle;
  quizState: "idle" | "answered";
  selectedAnswer: number | null;
  checkStyle: any;
  pointsStyle: any;
  pointsEarned: number;
  streak: number;
  onAnswer: (idx: number) => void;
  c: any;
}) {
  const answers = article.quizAnswers ?? [];
  const correct = article.correctAnswerIndex ?? 0;

  return (
    <View
      style={{
        backgroundColor: c.surface,
        borderRadius: c.radiusLg,
        borderWidth: 1,
        borderColor: c.border,
        padding: 16,
        marginBottom: 16,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 14 }}>
        <Feather name="help-circle" size={15} color={c.ink} />
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink }}>
          Wissens-Check
        </Text>
      </View>

      <Text
        style={{
          fontFamily: "Inter_600SemiBold",
          fontSize: 15,
          color: c.ink,
          lineHeight: 22,
          marginBottom: 14,
        }}
      >
        {article.quizQuestion}
      </Text>

      <View style={{ gap: 8 }}>
        {answers.map((ans, idx) => {
          const isSelected = selectedAnswer === idx;
          const isCorrect = idx === correct;
          let bg = c.background;
          let border = c.border;
          let textColor = c.ink;

          if (quizState === "answered") {
            if (isCorrect) {
              bg = c.ink;
              border = c.ink;
              textColor = "#fff";
            } else if (isSelected && !isCorrect) {
              border = c.secondary;
              textColor = c.secondary;
            }
          }

          return (
            <Pressable
              key={idx}
              onPress={() => onAnswer(idx)}
              disabled={quizState === "answered"}
              style={({ pressed }) => ({
                backgroundColor: bg,
                borderRadius: c.radius,
                borderWidth: 1.5,
                borderColor: border,
                paddingHorizontal: 14,
                paddingVertical: 12,
                opacity: pressed && quizState === "idle" ? 0.75 : 1,
              })}
            >
              <Text
                style={{
                  fontFamily: "Inter_500Medium",
                  fontSize: 14,
                  color: textColor,
                  lineHeight: 20,
                }}
              >
                {ans}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Success animation */}
      {quizState === "answered" && (
        <View style={{ alignItems: "center", marginTop: 20, gap: 8 }}>
          <Animated.View style={checkStyle}>
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 24,
                backgroundColor: c.ink,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Feather name="check" size={24} color="#fff" />
            </View>
          </Animated.View>
          <Animated.View style={[{ alignItems: "center", gap: 2 }, pointsStyle]}>
            {pointsEarned > 0 && (
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink }}>
                +{pointsEarned} Punkte
              </Text>
            )}
            {streak > 0 && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Feather name="zap" size={13} color={c.secondary} />
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
                  {streak} {streak === 1 ? "Tag" : "Tage"} in Folge gelesen
                </Text>
              </View>
            )}
          </Animated.View>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, textAlign: "center" }}>
            {selectedAnswer === correct
              ? "Richtig! Gut gemacht."
              : `Die richtige Antwort ist: ${answers[correct]}`}
          </Text>
        </View>
      )}
    </View>
  );
}

function bodyStyle(c: any, extra: any = {}) {
  return {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    color: c.ink,
    lineHeight: 24,
    marginBottom: 24,
    ...extra,
  };
}
