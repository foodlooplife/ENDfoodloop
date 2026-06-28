import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Empfehlen } from "@/components/connect/Empfehlen";
import { Gebucht } from "@/components/connect/Gebucht";
import { LoopMatchHero, PartnerCard, SectionLabel } from "@/components/connect/parts";
import { tapFeedback } from "@/components/ui";
import { demoPartners, useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  loopFactors,
  partnerMatches,
  rankPartners,
  topLoopMatch,
} from "@/lib/loopMatch";
import { PARTNER_CATEGORIES, type PartnerCategory } from "@/lib/types";

type SubTab = "entdecken" | "gebucht" | "empfehlen";
type SortMode = "match" | "distance" | "rating" | "price";
const CATEGORIES = ["Alle", ...PARTNER_CATEGORIES] as const;

export default function ConnectScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { score, bookings } = useFoodLoop();
  const params = useLocalSearchParams<{ sub?: string }>();

  const initialSub: SubTab =
    params.sub === "gebucht" || params.sub === "empfehlen" ? params.sub : "entdecken";
  const [sub, setSub] = useState<SubTab>(initialSub);

  useEffect(() => {
    if (params.sub === "gebucht" || params.sub === "empfehlen" || params.sub === "entdecken") {
      setSub(params.sub);
    }
  }, [params.sub]);
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 12,
          paddingBottom: bottomPad + 120,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.pageTitle, { color: c.ink }]}>Connect</Text>

        {/* Secondary sub-tab bar */}
        <View style={styles.subBar}>
          {(
            [
              ["entdecken", "Entdecken"],
              ["gebucht", "Gebucht"],
              ["empfehlen", "Empfehlen"],
            ] as [SubTab, string][]
          ).map(([key, label]) => {
            const on = sub === key;
            return (
              <Pressable
                key={key}
                onPress={() => {
                  tapFeedback();
                  setSub(key);
                }}
                style={styles.subTab}
              >
                <Text
                  style={{
                    fontFamily: on ? "Inter_700Bold" : "Inter_500Medium",
                    fontSize: 15,
                    color: on ? c.ink : c.tertiary,
                  }}
                >
                  {label}
                  {key === "gebucht" && bookings.length > 0 ? ` · ${bookings.length}` : ""}
                </Text>
                <View
                  style={[
                    styles.subUnderline,
                    { backgroundColor: on ? c.ink : "transparent" },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>

        {sub === "entdecken" ? (
          <Entdecken score={score} />
        ) : sub === "gebucht" ? (
          <Gebucht />
        ) : (
          <Empfehlen />
        )}
      </ScrollView>
    </View>
  );
}

function Entdecken({ score }: { score: ReturnType<typeof useFoodLoop>["score"] }) {
  const c = useColors();
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>("Alle");
  const [recommended, setRecommended] = useState(true);
  const [showSort, setShowSort] = useState(false);
  const [sort, setSort] = useState<SortMode>("match");
  const [warumOpen, setWarumOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = demoPartners.filter((p) => {
      if (cat !== "Alle" && p.category !== (cat as PartnerCategory)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q)
      );
    });
    const mode: SortMode = recommended && sort === "match" ? "match" : sort;
    if (mode === "match") list = rankPartners(list, score);
    else if (mode === "distance") list = [...list].sort((a, b) => a.distanceKm - b.distanceKm);
    else if (mode === "rating") list = [...list].sort((a, b) => b.quality - a.quality);
    else list = [...list].sort((a, b) => a.priceEuro - b.priceEuro);
    return list;
  }, [query, cat, recommended, sort, score]);

  const hero = useMemo(
    () => (recommended && !query.trim() ? topLoopMatch(filtered, score) : undefined),
    [recommended, query, filtered, score],
  );
  const factors = useMemo(() => loopFactors(score), [score]);
  const heroId = hero?.id;
  const listPartners = useMemo(
    () => (heroId ? filtered.filter((p) => p.id !== heroId) : filtered),
    [filtered, heroId],
  );

  return (
    <View>
      {/* Location + search + filter */}
      <View style={styles.searchRow}>
        <Pressable
          onPress={() =>
            Alert.alert("Standort", "In dieser Demo ist nur München verfügbar.")
          }
          style={[styles.locBtn, { backgroundColor: c.surface, borderColor: c.border }]}
        >
          <Feather name="map-pin" size={14} color={c.ink} />
          <Text style={[styles.locTxt, { color: c.ink }]}>München</Text>
        </Pressable>
        <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Feather name="search" size={16} color={c.tertiary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Studio, Sportart oder Ort suchen"
            placeholderTextColor={c.tertiary}
            style={[styles.searchInput, { color: c.ink }]}
            returnKeyType="search"
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery("")} hitSlop={8}>
              <Feather name="x" size={15} color={c.tertiary} />
            </Pressable>
          ) : null}
        </View>
        <Pressable
          onPress={() => {
            tapFeedback();
            setShowSort((v) => !v);
          }}
          style={[
            styles.filterBtn,
            { backgroundColor: showSort ? c.ink : c.surface, borderColor: showSort ? c.ink : c.border },
          ]}
        >
          <Feather name="sliders" size={16} color={showSort ? "#fff" : c.ink} />
        </Pressable>
      </View>

      {showSort ? (
        <View style={styles.sortRow}>
          {(
            [
              ["match", "Match"],
              ["distance", "Nähe"],
              ["rating", "Bewertung"],
              ["price", "Preis"],
            ] as [SortMode, string][]
          ).map(([key, label]) => {
            const on = sort === key;
            return (
              <Pressable
                key={key}
                onPress={() => setSort(key)}
                style={[
                  styles.sortChip,
                  { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.border },
                ]}
              >
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12.5, color: on ? "#fff" : c.secondary }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* Category chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.catRow}
        style={{ marginHorizontal: -20, marginTop: 14 }}
      >
        {CATEGORIES.map((cc) => {
          const on = cat === cc;
          return (
            <Pressable
              key={cc}
              onPress={() => setCat(cc)}
              style={[
                styles.catChip,
                { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.border },
              ]}
            >
              <Text style={{ fontFamily: on ? "Inter_600SemiBold" : "Inter_500Medium", fontSize: 13.5, color: on ? "#fff" : c.secondary }}>
                {cc}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* "Für dich empfohlen" toggle */}
      <View style={[styles.toggleCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
        <View style={styles.toggleTop}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
            <Feather name="zap" size={15} color={c.ink} />
            <Text style={[styles.toggleTitle, { color: c.ink }]}>Für dich empfohlen</Text>
          </View>
          <Pressable
            onPress={() => {
              tapFeedback();
              setRecommended((v) => !v);
            }}
            style={[
              styles.switch,
              { backgroundColor: recommended ? c.ink : c.surfaceSunken },
            ]}
          >
            <View style={[styles.knob, { alignSelf: recommended ? "flex-end" : "flex-start" }]} />
          </Pressable>
        </View>
        <Text style={[styles.toggleSub, { color: c.tertiary }]}>
          Passende Sessions werden hervorgehoben und nach oben sortiert.
        </Text>
      </View>

      {/* Loop-Match hero */}
      {hero ? (
        <View style={{ marginTop: 16 }}>
          <LoopMatchHero
            partner={hero}
            score={score}
            factors={factors}
            expanded={warumOpen}
            onToggle={() => {
              tapFeedback();
              setWarumOpen((v) => !v);
            }}
          />
        </View>
      ) : null}

      {/* Partner list */}
      <View style={{ marginTop: 24 }}>
        <SectionLabel
          label="IN DEINER NÄHE"
          action="Karte"
          onAction={() => Alert.alert("Karte", "Die Kartenansicht folgt in einer späteren Version.")}
        />
        {listPartners.length === 0 ? (
          <Text style={[styles.noResults, { color: c.tertiary }]}>
            Keine Partner für „{query || cat}". Versuch eine andere Suche oder Kategorie.
          </Text>
        ) : (
          <View style={{ gap: 12 }}>
            {listPartners.map((p) => (
              <PartnerCard key={p.id} partner={p} score={score} />
            ))}
          </View>
        )}

        {/* Recommend a partner card */}
        <Pressable
          onPress={() =>
            Alert.alert(
              "Partner empfehlen",
              "Wechsle zum Tab „Empfehlen“, um dein Studio vorzuschlagen.",
            )
          }
          style={[styles.suggestCard, { backgroundColor: c.backgroundAlt, borderColor: c.border, borderRadius: c.radiusLg }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.suggestTitle, { color: c.ink }]}>Dein Studio ist nicht dabei?</Text>
            <Text style={[styles.suggestSub, { color: c.tertiary }]}>
              Empfiehl uns einen Partner über den Tab „Empfehlen".
            </Text>
          </View>
          <Feather name="plus-circle" size={20} color={c.ink} />
        </Pressable>
      </View>

      {recommended ? (
        <Text style={[styles.matchHint, { color: c.tertiary }]}>
          <Text style={{ color: c.ink, fontFamily: "Inter_600SemiBold" }}>•</Text>{" "}
          markierte Partner haben heute mindestens eine Session, die zu deinem
          Gesundheitsprofil passt.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pageTitle: { fontFamily: "Inter_700Bold", fontSize: 32, letterSpacing: -0.6, marginBottom: 14 },
  subBar: { flexDirection: "row", gap: 22, marginBottom: 22 },
  subTab: { alignItems: "center", gap: 8 },
  subUnderline: { height: 2.5, width: "100%", borderRadius: 2 },

  searchRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  locBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    height: 46,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  locTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    height: 46,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 14.5, paddingVertical: 0 },
  filterBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  sortRow: { flexDirection: "row", gap: 8, marginTop: 10, flexWrap: "wrap" },
  sortChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  catRow: { flexDirection: "row", gap: 8, paddingHorizontal: 20 },
  catChip: {
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  toggleCard: { marginTop: 18, padding: 16, borderWidth: StyleSheet.hairlineWidth },
  toggleTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  toggleTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  toggleSub: { fontFamily: "Inter_400Regular", fontSize: 12.5, lineHeight: 17, marginTop: 8 },
  switch: { width: 46, height: 28, borderRadius: 999, padding: 3, justifyContent: "center" },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: "#fff" },

  noResults: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 20, paddingVertical: 10 },
  suggestCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 12,
  },
  suggestTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  suggestSub: { fontFamily: "Inter_400Regular", fontSize: 13, marginTop: 3, lineHeight: 18 },
  matchHint: { fontFamily: "Inter_400Regular", fontSize: 11.5, lineHeight: 17, marginTop: 18 },
});
