import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback } from "@/components/ui";
import { CONNECT_ACCENT } from "@/constants/connectAccent";
import { demoPartners, useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { partnerImage } from "@/lib/partnerImages";
import { PARTNER_CATEGORIES, type PartnerCategory } from "@/lib/types";

type Filter = "Alle" | PartnerCategory;

export default function StudiosScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { profile } = useFoodLoop();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("Alle");
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const displayName = profile?.displayName ?? "Anna";
  const topPad = Platform.OS === "web" ? 20 : insets.top;

  const filters: Filter[] = useMemo(
    () => ["Alle", ...PARTNER_CATEGORIES],
    [],
  );

  const filterCounts = useMemo(() => {
    const counts: Record<string, number> = { Alle: demoPartners.length };
    for (const cat of PARTNER_CATEGORIES) {
      counts[cat] = demoPartners.filter((p) => p.category === cat).length;
    }
    return counts;
  }, []);

  const partners = useMemo(() => {
    const q = query.trim().toLowerCase();
    return demoPartners.filter((p) => {
      const matchesFilter = filter === "Alle" || p.category === filter;
      const matchesFav = !onlyFavorites || favorites.has(p.id);
      const matchesQuery =
        q.length === 0 ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q);
      return matchesFilter && matchesFav && matchesQuery;
    });
  }, [query, filter, onlyFavorites, favorites]);

  const toggleFav = (id: string) => {
    tapFeedback();
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: insets.bottom + 40,
        }}
      >
        {/* Header: greeting + avatar */}
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Zurück"
          >
            <Feather name="chevron-left" size={22} color={c.ink} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[styles.hello, { color: c.ink }]}>
              Hallo, {displayName}
            </Text>
            <Text style={[styles.helloSub, { color: c.tertiary }]}>
              Finde dein nächstes Studio
            </Text>
          </View>
          <View style={[styles.avatar, { borderColor: c.border }]}>
            <Text style={[styles.avatarInitial, { color: c.ink }]}>
              {displayName.charAt(0).toUpperCase()}
            </Text>
          </View>
        </View>

        {/* Search + filter */}
        <View style={styles.searchRow}>
          <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Feather name="search" size={17} color={c.tertiary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Studio suchen …"
              placeholderTextColor={c.tertiary}
              style={[styles.searchInput, { color: c.ink }]}
              returnKeyType="search"
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery("")} hitSlop={8}>
                <Feather name="x" size={16} color={c.tertiary} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={() => {
              tapFeedback();
              setOnlyFavorites((v) => !v);
            }}
            style={[
              styles.filterBtn,
              {
                backgroundColor: onlyFavorites
                  ? CONNECT_ACCENT.sageDeep
                  : CONNECT_ACCENT.sage,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={onlyFavorites ? "Alle Studios zeigen" : "Nur Favoriten zeigen"}
          >
            <Feather name={onlyFavorites ? "heart" : "sliders"} size={18} color="#fff" />
          </Pressable>
        </View>

        {/* Section label */}
        <Text style={[styles.sectionTitle, { color: c.ink }]}>Studios</Text>

        {/* Category chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {filters.map((f) => {
            const active = f === filter;
            return (
              <Pressable
                key={f}
                onPress={() => {
                  tapFeedback();
                  setFilter(f);
                }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active
                      ? CONNECT_ACCENT.chipActiveBg
                      : CONNECT_ACCENT.chipBg,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipTxt,
                    { color: active ? "#fff" : CONNECT_ACCENT.chipInk },
                  ]}
                >
                  {f}
                </Text>
                <View
                  style={[
                    styles.chipCount,
                    {
                      backgroundColor: active
                        ? "rgba(255,255,255,0.22)"
                        : "rgba(255,255,255,0.9)",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipCountTxt,
                      { color: active ? "#fff" : CONNECT_ACCENT.chipInk },
                    ]}
                  >
                    {filterCounts[f] ?? 0}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Cards */}
        <View style={styles.cards}>
          {partners.map((p) => {
            const fav = favorites.has(p.id);
            const next = p.sessions[0];
            return (
              <Pressable
                key={p.id}
                onPress={() => {
                  tapFeedback();
                  router.push(`/partner/${p.id}` as never);
                }}
                style={({ pressed }) => [
                  styles.card,
                  { opacity: pressed ? 0.97 : 1 },
                ]}
              >
                <Image source={partnerImage(p)} style={styles.cardImg} />
                <LinearGradient
                  colors={[CONNECT_ACCENT.overlayTop, CONNECT_ACCENT.overlayBottom]}
                  style={StyleSheet.absoluteFill}
                />

                {/* Top row: rating badge + category pill (left), favorite (right) */}
                <View style={styles.cardTopRow}>
                  <View style={styles.cardTopLeft}>
                    <View style={styles.ratingBadge}>
                      <Feather name="star" size={11} color="#fff" />
                      <Text style={styles.ratingBadgeTxt}>{p.quality.toFixed(1)}</Text>
                    </View>
                    <View style={styles.catPill}>
                      <Text style={styles.catPillTxt}>{p.category}</Text>
                    </View>
                  </View>
                  <Pressable
                    onPress={() => toggleFav(p.id)}
                    hitSlop={8}
                    style={styles.favBtn}
                    accessibilityRole="button"
                    accessibilityLabel={fav ? "Aus Favoriten entfernen" : "Zu Favoriten"}
                  >
                    <Feather
                      name="heart"
                      size={18}
                      color={fav ? CONNECT_ACCENT.sage : "#1D1D1F"}
                    />
                  </Pressable>
                </View>

                {/* Bottom content */}
                <View style={styles.cardBottom}>
                  <View style={styles.locRow}>
                    <Feather name="map-pin" size={12} color="rgba(255,255,255,0.85)" />
                    <Text style={styles.locTxt}>{p.city}</Text>
                  </View>
                  <Text style={styles.cardName}>{p.name}</Text>

                  <View style={styles.cardCtaRow}>
                    <View style={styles.pricePill}>
                      <Text style={styles.pricePillTxt}>
                        {p.priceEuro === 0 ? "Gratis" : `€${p.priceEuro}`}
                      </Text>
                    </View>
                    <View style={styles.moreBtn}>
                      <Text style={styles.moreTxt}>Mehr ansehen</Text>
                      <View style={styles.moreArrow}>
                        <Feather name="arrow-right" size={14} color={CONNECT_ACCENT.sageDeep} />
                      </View>
                    </View>
                  </View>

                  {next ? (
                    <Text style={styles.nextSlot} numberOfLines={1}>
                      Nächster Slot: {next.time} · {next.durationMin} Min
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })}

          {partners.length === 0 ? (
            <View style={styles.empty}>
              <Feather name="search" size={26} color={c.tertiary} />
              <Text style={[styles.emptyTxt, { color: c.secondary }]}>
                Keine Studios gefunden.
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
  },
  backBtn: { width: 34, height: 34, alignItems: "center", justifyContent: "center", marginLeft: -6 },
  hello: { fontFamily: "Inter_700Bold", fontSize: 22, letterSpacing: -0.4 },
  helloSub: { fontFamily: "Inter_400Regular", fontSize: 13, marginTop: 2 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: "#ECECEE",
  },
  avatarInitial: { fontFamily: "Inter_700Bold", fontSize: 18 },

  searchRow: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 20,
    marginTop: 20,
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    height: 50,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 15, padding: 0 },
  filterBtn: {
    width: 50,
    height: 50,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },

  sectionTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 19,
    letterSpacing: -0.3,
    paddingHorizontal: 20,
    marginTop: 24,
  },

  chipsRow: { gap: 8, paddingHorizontal: 20, paddingVertical: 14 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 9,
    paddingRight: 8,
    borderRadius: 999,
  },
  chipTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  chipCount: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
  },
  chipCountTxt: { fontFamily: "Inter_700Bold", fontSize: 11 },

  cards: { paddingHorizontal: 20, gap: 18, marginTop: 2 },
  card: {
    height: 340,
    borderRadius: 26,
    overflow: "hidden",
    backgroundColor: "#ECECEE",
  },
  cardImg: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%" },
  cardTopRow: {
    position: "absolute",
    top: 16,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  cardTopLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  favBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  ratingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#1D1D1F",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  ratingBadgeTxt: { fontFamily: "Inter_700Bold", fontSize: 11.5, color: "#fff" },
  catPill: {
    backgroundColor: "rgba(255,255,255,0.92)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  catPillTxt: { fontFamily: "Inter_600SemiBold", fontSize: 11.5, color: "#1D1D1F" },

  cardBottom: { position: "absolute", left: 18, right: 18, bottom: 16 },
  locRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  locTxt: { fontFamily: "Inter_500Medium", fontSize: 12.5, color: "rgba(255,255,255,0.9)" },
  cardName: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    color: "#fff",
    letterSpacing: -0.4,
    marginTop: 6,
  },
  cardCtaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
  },
  pricePill: {
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.4)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  pricePillTxt: { fontFamily: "Inter_700Bold", fontSize: 14, color: "#fff" },
  moreBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fff",
    paddingLeft: 16,
    paddingRight: 5,
    paddingVertical: 5,
    borderRadius: 999,
  },
  moreTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13.5, color: CONNECT_ACCENT.sageDeep },
  moreArrow: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: CONNECT_ACCENT.chipBg,
    alignItems: "center",
    justifyContent: "center",
  },
  nextSlot: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "rgba(255,255,255,0.8)",
    marginTop: 10,
  },

  empty: { alignItems: "center", gap: 10, paddingVertical: 60 },
  emptyTxt: { fontFamily: "Inter_500Medium", fontSize: 14 },
});
