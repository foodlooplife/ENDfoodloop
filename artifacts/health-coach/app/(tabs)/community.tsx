import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge, ProgressBar, withAlpha } from "@/components/ui";
import {
  demoChallenges,
  demoFeed,
  useFoodLoop,
} from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";

type Tab = "feed" | "challenges";

export default function CommunityScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { likedPosts, toggleLike, joinedChallenges, toggleChallenge } = useFoodLoop();
  const [tab, setTab] = useState<Tab>("feed");

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 12,
          paddingBottom: bottomPad + 110,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 30, color: c.ink, letterSpacing: -0.6, marginBottom: 4 }}>
          Community
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 15, color: c.tertiary, marginBottom: 16 }}>
          Fortschritte teilen — ohne private Gesundheitsdaten
        </Text>

        {/* Privacy note */}
        <View style={[styles.privacy, { backgroundColor: withAlpha(c.green, 0.1), borderColor: withAlpha(c.green, 0.25) }]}>
          <Feather name="lock" size={15} color={c.green} />
          <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary, lineHeight: 17 }}>
            Privacy-first: Es werden nur relative Fortschritte geteilt, niemals absolute Werte oder Rohdaten.
          </Text>
        </View>

        {/* Segmented control */}
        <View style={[styles.segment, { backgroundColor: c.surfaceSunken }]}>
          {(["feed", "challenges"] as Tab[]).map((t) => (
            <Pressable
              key={t}
              onPress={() => setTab(t)}
              style={[styles.segmentBtn, tab === t && { backgroundColor: c.surface }]}
            >
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: tab === t ? c.ink : c.tertiary }}>
                {t === "feed" ? "Feed" : "Challenges"}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={{ height: 18 }} />

        {tab === "feed" ? (
          <View style={{ gap: 14 }}>
            {demoFeed.map((post) => {
              const color = c[post.accent];
              const liked = likedPosts.includes(post.id);
              const kudos = post.kudos + (liked ? 1 : 0);
              return (
                <View
                  key={post.id}
                  style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}
                >
                  <View style={styles.postHead}>
                    <View style={[styles.avatar, { backgroundColor: withAlpha(color, 0.14) }]}>
                      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color }}>
                        {post.initial}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                        {post.author}
                      </Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>
                        {post.timeAgo}
                      </Text>
                    </View>
                    <Badge label={PILLAR_META[post.accent].label} color={color} />
                  </View>

                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 12, lineHeight: 20 }}>
                    {post.text}
                  </Text>

                  <View style={[styles.metricPill, { backgroundColor: withAlpha(color, 0.1) }]}>
                    <Feather name="trending-up" size={13} color={color} />
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color }}>
                      {post.metric}
                    </Text>
                  </View>

                  <Pressable onPress={() => toggleLike(post.id)} style={styles.kudosRow} hitSlop={6}>
                    <Feather
                      name="heart"
                      size={17}
                      color={liked ? c.red : c.tertiary}
                    />
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: liked ? c.red : c.tertiary }}>
                      {kudos} Kudos
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={{ gap: 14 }}>
            {demoChallenges.map((ch) => {
              const color = c[ch.pillar];
              const joined = joinedChallenges.includes(ch.id);
              return (
                <View
                  key={ch.id}
                  style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}
                >
                  <View style={styles.cardTop}>
                    <View style={[styles.thumb, { backgroundColor: withAlpha(color, 0.12) }]}>
                      <Feather name={PILLAR_META[ch.pillar].icon as any} size={20} color={color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>
                        {ch.title}
                      </Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 1 }}>
                        {ch.participants.toLocaleString("de-DE")} Teilnehmer · noch {ch.daysLeft} Tage
                      </Text>
                    </View>
                  </View>

                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 12, lineHeight: 19 }}>
                    {ch.detail}
                  </Text>

                  <View style={{ marginTop: 14 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }}>
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary }}>
                        Community-Fortschritt
                      </Text>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>
                        {ch.progress}%
                      </Text>
                    </View>
                    <ProgressBar value={ch.progress} color={color} />
                  </View>

                  <Pressable
                    onPress={() => toggleChallenge(ch.id)}
                    style={[
                      styles.cta,
                      { backgroundColor: joined ? c.surfaceSunken : c.ink },
                    ]}
                  >
                    <Feather
                      name={joined ? "check" : "plus"}
                      size={16}
                      color={joined ? c.secondary : "#fff"}
                    />
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: joined ? c.secondary : "#fff" }}>
                      {joined ? "Dabei" : "Mitmachen"}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  privacy: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 13,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 18,
  },
  segment: { flexDirection: "row", padding: 4, borderRadius: 14, gap: 4 },
  segmentBtn: { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 11 },
  card: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  postHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  metricPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 12,
  },
  kudosRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 14 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 16,
  },
});
