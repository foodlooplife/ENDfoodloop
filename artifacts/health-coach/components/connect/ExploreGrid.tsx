import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import type { Club, ConnectEvent, ConnectPost } from "@/lib/types";
import { demoPartners } from "@/context/FoodLoopContext";

interface ExploreCategory {
  id: string;
  label: string;
  icon: string;
  description: string;
}

const EXPLORE_CATEGORIES: ExploreCategory[] = [
  { id: "trending-workouts", label: "Trending Workouts", icon: "zap", description: "Beliebteste Trainings" },
  { id: "healthy-meals", label: "Gesunde Mahlzeiten", icon: "coffee", description: "Meal Inspiration" },
  { id: "run-clubs", label: "Run Clubs", icon: "wind", description: "Läufer in München" },
  { id: "gym-sessions", label: "Gym Sessions", icon: "activity", description: "Kraft & Athletik" },
  { id: "recovery-tips", label: "Recovery Tipps", icon: "moon", description: "Besser regenerieren" },
  { id: "mind-sessions", label: "Mind Sessions", icon: "cloud", description: "Meditation & Atem" },
  { id: "challenges", label: "Challenges", icon: "target", description: "Aktive Challenges" },
  { id: "events-nearby", label: "Events in der Nähe", icon: "calendar", description: "Bevorstehende Events" },
  { id: "coach-tips", label: "Coach Tipps", icon: "message-circle", description: "Von FoodLoop Coach" },
  { id: "partner-offers", label: "Partner Angebote", icon: "map-pin", description: "Studio-Deals" },
];

interface ExploreGridProps {
  posts: ConnectPost[];
  clubs: Club[];
  events: ConnectEvent[];
  onSelectCategory: (catId: string) => void;
  onNavigateReels: () => void;
}

export function ExploreGrid({ posts, clubs, events, onSelectCategory, onNavigateReels }: ExploreGridProps) {
  const c = useColors();
  const [query, setQuery] = useState("");

  const q = query.toLowerCase().trim();

  const filteredPosts = q
    ? posts.filter((p) => p.caption.toLowerCase().includes(q) || p.authorName.toLowerCase().includes(q) || p.type.includes(q))
    : [];
  const filteredClubs = q
    ? clubs.filter((cl) => cl.name.toLowerCase().includes(q) || cl.category.toLowerCase().includes(q))
    : [];
  const filteredEvents = q
    ? events.filter((e) => e.title.toLowerCase().includes(q) || e.category.toLowerCase().includes(q))
    : [];
  const filteredPartners = q
    ? demoPartners.filter((p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
    : [];

  const hasResults = q.length > 0;
  const noResults = hasResults && filteredPosts.length === 0 && filteredClubs.length === 0 && filteredEvents.length === 0 && filteredPartners.length === 0;

  return (
    <View style={{ flex: 1 }}>
      {/* Search bar */}
      <View style={[styles.searchBar, { backgroundColor: c.surfaceSunken, borderRadius: c.radiusSm }]}>
        <Feather name="search" size={16} color={c.tertiary} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Suche in Connect …"
          placeholderTextColor={c.tertiary}
          style={[styles.searchInput, { color: c.ink }]}
          returnKeyType="search"
          autoCorrect={false}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery("")} hitSlop={8}>
            <Feather name="x" size={14} color={c.tertiary} />
          </Pressable>
        )}
      </View>

      {!hasResults ? (
        <>
          {/* Loop Reels CTA */}
          <Pressable
            onPress={() => { tapFeedback(); onNavigateReels(); }}
            style={[styles.reelsBanner, { backgroundColor: c.ink, borderRadius: c.radiusLg }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.reelsBannerEyebrow}>NEU IN CONNECT</Text>
              <Text style={styles.reelsBannerTitle}>Loop Reels</Text>
              <Text style={styles.reelsBannerSub}>Gesundheits-Kurzvideos von Coaches & Partnern</Text>
            </View>
            <View style={styles.reelsPlayBtn}>
              <Feather name="play" size={18} color={c.ink} />
            </View>
          </Pressable>

          {/* Categories grid */}
          <Text style={[styles.sectionLabel, { color: c.tertiary, marginTop: 20, marginBottom: 12 }]}>
            KATEGORIEN ENTDECKEN
          </Text>
          <FlatList
            data={EXPLORE_CATEGORIES}
            numColumns={2}
            scrollEnabled={false}
            keyExtractor={(item) => item.id}
            columnWrapperStyle={{ gap: 10 }}
            contentContainerStyle={{ gap: 10 }}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => { tapFeedback(); onSelectCategory(item.id); }}
                style={({ pressed }) => [
                  styles.categoryTile,
                  { backgroundColor: c.surfaceSunken, borderRadius: c.radiusSm, opacity: pressed ? 0.9 : 1 },
                ]}
              >
                <View style={[styles.categoryIcon, { backgroundColor: c.ink }]}>
                  <Feather name={item.icon as never} size={16} color="#fff" />
                </View>
                <Text style={[styles.categoryLabel, { color: c.ink }]}>{item.label}</Text>
                <Text style={[styles.categoryDesc, { color: c.tertiary }]}>{item.description}</Text>
              </Pressable>
            )}
          />
        </>
      ) : (
        <View style={{ marginTop: 16, gap: 16 }}>
          {noResults ? (
            <View style={{ alignItems: "center", paddingVertical: 40 }}>
              <Feather name="search" size={28} color={c.tertiary} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.tertiary, marginTop: 12 }}>
                Keine Ergebnisse für „{query}"
              </Text>
            </View>
          ) : (
            <>
              {filteredPosts.length > 0 && (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.sectionLabel, { color: c.tertiary }]}>BEITRÄGE</Text>
                  {filteredPosts.slice(0, 3).map((p) => (
                    <View key={p.id} style={[styles.searchResult, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusSm }]}>
                      <View style={[styles.resultAvatar, { backgroundColor: c.surfaceSunken }]}>
                        <Text style={[styles.resultAvatarTxt, { color: c.ink }]}>{p.initial}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.resultTitle, { color: c.ink }]} numberOfLines={1}>{p.authorName}</Text>
                        <Text style={[styles.resultSub, { color: c.tertiary }]} numberOfLines={1}>{p.caption}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
              {filteredClubs.length > 0 && (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.sectionLabel, { color: c.tertiary }]}>CLUBS</Text>
                  {filteredClubs.map((cl) => (
                    <View key={cl.id} style={[styles.searchResult, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusSm }]}>
                      <View style={[styles.resultAvatar, { backgroundColor: c.ink }]}>
                        <Feather name={cl.icon as never} size={14} color="#fff" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.resultTitle, { color: c.ink }]} numberOfLines={1}>{cl.name}</Text>
                        <Text style={[styles.resultSub, { color: c.tertiary }]}>{cl.memberCount} Mitglieder · {cl.category}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
              {filteredEvents.length > 0 && (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.sectionLabel, { color: c.tertiary }]}>EVENTS</Text>
                  {filteredEvents.map((e) => (
                    <View key={e.id} style={[styles.searchResult, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusSm }]}>
                      <View style={[styles.resultAvatar, { backgroundColor: c.surfaceSunken }]}>
                        <Feather name={e.icon as never} size={14} color={c.ink} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.resultTitle, { color: c.ink }]} numberOfLines={1}>{e.title}</Text>
                        <Text style={[styles.resultSub, { color: c.tertiary }]}>{e.dateLabel}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
              {filteredPartners.length > 0 && (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.sectionLabel, { color: c.tertiary }]}>PARTNER</Text>
                  {filteredPartners.slice(0, 4).map((p) => (
                    <View key={p.id} style={[styles.searchResult, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusSm }]}>
                      <View style={[styles.resultAvatar, { backgroundColor: c.surfaceSunken }]}>
                        <Feather name={p.icon as never} size={14} color={c.ink} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.resultTitle, { color: c.ink }]} numberOfLines={1}>{p.name}</Text>
                        <Text style={[styles.resultSub, { color: c.tertiary }]}>{p.category} · {p.distanceKm.toFixed(1)} km</Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  searchBar: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  searchInput: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 14, padding: 0 },
  reelsBanner: { flexDirection: "row", alignItems: "center", padding: 20, gap: 16, marginTop: 16 },
  reelsBannerEyebrow: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.1, color: "rgba(255,255,255,0.7)" },
  reelsBannerTitle: { fontFamily: "Inter_700Bold", fontSize: 22, color: "#fff", letterSpacing: -0.3, marginTop: 2 },
  reelsBannerSub: { fontFamily: "Inter_400Regular", fontSize: 13, color: "rgba(255,255,255,0.75)", marginTop: 4 },
  reelsPlayBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  sectionLabel: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.1 },
  categoryTile: { flex: 1, padding: 14, gap: 8, minHeight: 100 },
  categoryIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  categoryLabel: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  categoryDesc: { fontFamily: "Inter_400Regular", fontSize: 11 },
  searchResult: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderWidth: StyleSheet.hairlineWidth },
  resultAvatar: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  resultAvatarTxt: { fontFamily: "Inter_700Bold", fontSize: 14 },
  resultTitle: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  resultSub: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 1 },
});
