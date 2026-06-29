import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Gebucht } from "@/components/connect/Gebucht";
import { Empfehlen } from "@/components/connect/Empfehlen";
import { Feed } from "@/components/connect/Feed";
import { PartnerMap } from "@/components/connect/PartnerMap";
import {
  LoopMatchHero,
  PartnerCard,
} from "@/components/connect/parts";
import { EmptyState, Skeleton, tapFeedback } from "@/components/ui";
import {
  demoPartners,
  useFoodLoop,
} from "@/context/FoodLoopContext";
import type { PartnerLocation } from "@/lib/types";
import { useColors } from "@/hooks/useColors";
import {
  loopFactors,
  rankPartners,
  topLoopMatch,
} from "@/lib/loopMatch";
import {
  PARTNER_CATEGORIES,
  type PartnerCategory,
  type ScoreResult,
} from "@/lib/types";

type SubTab = "feed" | "entdecken" | "gebucht" | "empfehlen";
type SortMode = "match" | "distance" | "price";
type PriceFilter = "all" | "free" | "max10" | "max20";

const CATEGORIES = ["Alle", ...PARTNER_CATEGORIES] as const;
const CITIES = ["München", "Berlin", "Hamburg", "Köln", "Frankfurt"] as const;
const CITY_KEY = "@connect_city";

const SUBS: [SubTab, string][] = [
  ["feed", "Feed"],
  ["entdecken", "Entdecken"],
  ["gebucht", "Gebucht"],
  ["empfehlen", "Empfehlen"],
];

function normalizeSub(raw?: string): SubTab {
  switch (raw) {
    case "feed": return "feed";
    case "gebucht": return "gebucht";
    case "empfehlen": return "empfehlen";
    default: return "entdecken";
  }
}

export default function ConnectScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { score, bookings } = useFoodLoop();
  const params = useLocalSearchParams<{ sub?: string }>();
  const [sub, setSub] = useState<SubTab>(normalizeSub(params.sub));

  useEffect(() => {
    if (params.sub) setSub(normalizeSub(params.sub));
  }, [params.sub]);

  const navigateToSub = (key: SubTab) => {
    setSub(key);
    router.setParams({ sub: key });
  };

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  const upcomingCount = useMemo(
    () => bookings.filter((b) => new Date(`${b.dateISO}T${b.time}:00`).getTime() >= Date.now()).length,
    [bookings],
  );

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
        <Text style={[styles.pageSub, { color: c.tertiary }]}>
          Dein Health-Score führt dich zu den richtigen Studios.
        </Text>

        {/* Sub-tab bar */}
        <View style={[styles.subBar, { borderBottomColor: c.border }]}>
          {SUBS.map(([key, label]) => {
            const on = sub === key;
            const badge = key === "gebucht" && upcomingCount > 0 ? upcomingCount : null;
            return (
              <Pressable key={key} onPress={() => { tapFeedback(); navigateToSub(key); }} style={styles.subTab}>
                <View style={styles.subTabInner}>
                  <Text style={{ fontFamily: on ? "Inter_700Bold" : "Inter_500Medium", fontSize: 15, color: on ? c.ink : c.tertiary }}>
                    {label}
                  </Text>
                  {badge ? (
                    <View style={[styles.badge, { backgroundColor: c.ink }]}>
                      <Text style={styles.badgeTxt}>{badge}</Text>
                    </View>
                  ) : null}
                </View>
                <View style={[styles.subUnderline, { backgroundColor: on ? c.ink : "transparent" }]} />
              </Pressable>
            );
          })}
        </View>

        {sub === "feed" ? (
          <Feed score={score} />
        ) : sub === "entdecken" ? (
          <Entdecken score={score} onGoEmpfehlen={() => navigateToSub("empfehlen")} />
        ) : sub === "gebucht" ? (
          <Gebucht />
        ) : (
          <Empfehlen />
        )}
      </ScrollView>
    </View>
  );
}

const PARTNER_API_TIMEOUT_MS = 5000;
const EXPO_DOMAIN = process.env.EXPO_PUBLIC_DOMAIN ?? "";

async function fetchLivePartners(): Promise<PartnerLocation[]> {
  const base = EXPO_DOMAIN ? `https://${EXPO_DOMAIN}` : "";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PARTNER_API_TIMEOUT_MS);
  try {
    const res = await fetch(`${base}/api/connect/partners`, {
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { partners?: unknown[] };
    if (!Array.isArray(json.partners)) return [];
    return json.partners as PartnerLocation[];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/* =====================================================================
   ENTDECKEN
   ===================================================================== */
function Entdecken({ score, onGoEmpfehlen }: { score: ScoreResult; onGoEmpfehlen: () => void }) {
  const c = useColors();
  const { matchFeedback, sessionRatings } = useFoodLoop();
  const tuning = useMemo(() => ({ feedback: matchFeedback, ratings: sessionRatings }), [matchFeedback, sessionRatings]);

  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>("Alle");
  const [recommended, setRecommended] = useState(true);
  const [sort, setSort] = useState<SortMode>("match");
  const [priceFilter, setPriceFilter] = useState<PriceFilter>("all");
  const [showFilter, setShowFilter] = useState(false);
  const [warumOpen, setWarumOpen] = useState(false);

  // ── City (fixed list, AsyncStorage persisted) ───────────────────────
  const [city, setCity] = useState<string>("München");
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [cityLoaded, setCityLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(CITY_KEY)
      .then((v) => { if (v) setCity(v); })
      .catch(() => {})
      .finally(() => setCityLoaded(true));
  }, []);

  const selectCity = (c: string) => {
    setCity(c);
    AsyncStorage.setItem(CITY_KEY, c).catch(() => {});
    setCityPickerOpen(false);
    tapFeedback();
  };

  // ── Live partner fetch (falls back to demo data on any error) ────────
  const [livePartners, setLivePartners] = useState<PartnerLocation[]>([]);

  useEffect(() => {
    fetchLivePartners()
      .then((partners) => {
        if (partners.length > 0) setLivePartners(partners);
      })
      .catch(() => {});
  }, []);

  // Merge live (real DB) partners with demo partners. Live partners appear
  // first so they are discoverable; demo partners backfill the list so the
  // Connect tab always has meaningful content even without a DB connection.
  const allPartners = useMemo(
    () => [...livePartners, ...demoPartners],
    [livePartners],
  );

  // ── Derived partner list ────────────────────────────────────────────
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = allPartners.filter((p) => {
      if (cat !== "Alle" && p.category !== (cat as PartnerCategory)) return false;
      if (priceFilter === "free" && p.priceEuro !== 0) return false;
      if (priceFilter === "max10" && p.priceEuro > 10) return false;
      if (priceFilter === "max20" && p.priceEuro > 20) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q)
      );
    });
    if (recommended && sort === "match") list = rankPartners(list, score, tuning);
    else if (sort === "distance") list = [...list].sort((a, b) => a.distanceKm - b.distanceKm);
    else if (sort === "price") list = [...list].sort((a, b) => a.priceEuro - b.priceEuro);
    return list;
  }, [query, cat, recommended, sort, priceFilter, score, tuning, allPartners]);

  const hero = useMemo(
    () => (recommended ? topLoopMatch(filtered, score, tuning) : undefined),
    [filtered, score, tuning, recommended],
  );
  const factors = useMemo(() => loopFactors(score), [score]);

  const restPartners = useMemo(() => {
    if (!hero || !recommended) return filtered;
    return filtered.filter((p) => p.id !== hero.id);
  }, [filtered, hero, recommended]);

  return (
    <View style={{ marginTop: 18 }}>
      {/* Row 1: City picker + search + filter */}
      <View style={styles.searchRow}>
        <Pressable
          onPress={() => { tapFeedback(); setCityPickerOpen(true); setShowFilter(false); }}
          style={[styles.locBtn, { backgroundColor: c.ink, borderColor: c.ink }]}
        >
          <Feather name="map-pin" size={13} color="#fff" />
          <Text style={[styles.locTxt, { color: "#fff" }]} numberOfLines={1}>{city}</Text>
        </Pressable>

        <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Feather name="search" size={15} color={c.tertiary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Studio, Sportart oder Ort suchen"
            placeholderTextColor={c.tertiary}
            style={[styles.searchInput, { color: c.ink }]}
            returnKeyType="search"
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery("")} hitSlop={8} accessibilityRole="button" accessibilityLabel="Suche löschen">
              <Feather name="x" size={14} color={c.tertiary} />
            </Pressable>
          ) : null}
        </View>

        <Pressable
          onPress={() => { tapFeedback(); setShowFilter((v) => !v); setCityPickerOpen(false); }}
          style={[styles.filterBtn, { backgroundColor: showFilter ? c.ink : c.surface, borderColor: showFilter ? c.ink : c.border }]}
          accessibilityRole="button"
          accessibilityLabel={showFilter ? "Filter ausblenden" : "Filter anzeigen"}
        >
          <Feather name="sliders" size={15} color={showFilter ? "#fff" : c.ink} />
        </Pressable>
      </View>

      {/* City picker modal */}
      <Modal visible={cityPickerOpen} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setCityPickerOpen(false)}>
          <View style={[styles.citySheet, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={[styles.citySheetTitle, { color: c.tertiary }]}>STADT WÄHLEN</Text>
            {CITIES.map((ci) => {
              const on = city === ci;
              return (
                <Pressable key={ci} onPress={() => selectCity(ci)} style={[styles.cityRow, { borderBottomColor: c.border }]}>
                  <Text style={{ fontFamily: on ? "Inter_700Bold" : "Inter_500Medium", fontSize: 17, color: c.ink }}>{ci}</Text>
                  {on ? <Feather name="check" size={17} color={c.ink} /> : null}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>

      {/* Filter panel */}
      {showFilter ? (
        <View style={[styles.panel, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
          <Text style={[styles.panelLabel, { color: c.tertiary }]}>SORTIEREN</Text>
          <View style={styles.sortRow}>
            {([["match", "Bester Match"], ["distance", "Entfernung"], ["price", "Preis"]] as [SortMode, string][]).map(([key, label]) => {
              const on = sort === key;
              return (
                <Pressable key={key} onPress={() => setSort(key)} style={[styles.sortChip, { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.border }]}>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12.5, color: on ? "#fff" : c.secondary }}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.panelLabel, { color: c.tertiary, marginTop: 12 }]}>PREIS</Text>
          <View style={styles.sortRow}>
            {([["all", "Alle Preise"], ["free", "Gratis"], ["max10", "Bis €10"], ["max20", "Bis €20"]] as [PriceFilter, string][]).map(([key, label]) => {
              const on = priceFilter === key;
              return (
                <Pressable key={key} onPress={() => setPriceFilter(key)} style={[styles.sortChip, { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.border }]}>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12.5, color: on ? "#fff" : c.secondary }}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Category chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow} style={{ marginHorizontal: -20, marginTop: 14 }}>
        {CATEGORIES.map((cc) => {
          const on = cat === cc;
          return (
            <Pressable key={cc} onPress={() => { tapFeedback(); setCat(cc); }} style={[styles.catChip, { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.border }]}>
              <Text style={{ fontFamily: on ? "Inter_600SemiBold" : "Inter_500Medium", fontSize: 13.5, color: on ? "#fff" : c.secondary }}>{cc}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* "Für dich empfohlen" toggle */}
      <View style={[styles.toggleCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
        <View style={styles.toggleRow}>
          <Feather name="zap" size={14} color={c.ink} />
          <Text style={[styles.toggleTitle, { color: c.ink }]}>Für dich empfohlen</Text>
          <View style={{ flex: 1 }} />
          <Pressable onPress={() => { tapFeedback(); setRecommended((v) => !v); }} style={[styles.switch, { backgroundColor: recommended ? c.ink : c.surfaceSunken }]}>
            <View style={[styles.knob, { alignSelf: recommended ? "flex-end" : "flex-start" }]} />
          </Pressable>
        </View>
        <Text style={[styles.toggleSub, { color: c.tertiary }]}>
          Passende Sessions werden hervorgehoben und nach oben sortiert.
        </Text>
      </View>

      {/* Static map card — tap a pin to open the partner profile */}
      <View style={{ marginTop: 22 }}>
        <View style={styles.listHead}>
          <Text style={[styles.listHeadLabel, { color: c.tertiary }]}>IN DEINER NÄHE</Text>
          <Text style={[styles.listHeadAction, { color: c.tertiary }]}>Tippe auf einen Pin</Text>
        </View>

        <PartnerMap partners={filtered.slice(0, 5)} userLocation={null} />

        {/* Partner list */}
        <View style={{ marginTop: 16, gap: 12 }}>
          {!cityLoaded ? (
            <PartnerSkeletonList />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon="search"
              title="Keine Partner gefunden"
              message={`Für „${query || cat}" gibt es keine Treffer. Versuch eine andere Suche oder Kategorie.`}
              compact
            />
          ) : (
            <>
              {hero && recommended ? (
                <LoopMatchHero partner={hero} score={score} factors={factors} expanded={warumOpen} onToggle={() => { tapFeedback(); setWarumOpen((v) => !v); }} />
              ) : null}
              {restPartners.map((p) => <PartnerCard key={p.id} partner={p} score={score} />)}
            </>
          )}
        </View>

        {/* "Dein Studio ist nicht dabei?" card */}
        <Pressable
          onPress={() => { tapFeedback(); onGoEmpfehlen(); }}
          style={[styles.suggestCard, { backgroundColor: c.surfaceSunken, borderColor: c.border, borderRadius: c.radiusLg }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.suggestTitle, { color: c.ink }]}>Dein Studio ist nicht dabei?</Text>
            <Text style={[styles.suggestSub, { color: c.tertiary }]}>
              Empfiehl uns einen Partner – wir nehmen ihn auf.
            </Text>
          </View>
          <Feather name="arrow-right" size={18} color={c.ink} />
        </Pressable>

        {recommended ? (
          <Text style={[styles.matchHint, { color: c.tertiary }]}>
            <Text style={{ color: c.ink, fontFamily: "Inter_600SemiBold" }}>•</Text>{" "}
            markierte Partner haben heute mindestens eine Session, die zu deinem Gesundheitsprofil passt.
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function PartnerSkeletonList() {
  const c = useColors();
  return (
    <View style={{ gap: 12 }}>
      {Array.from({ length: 5 }).map((_, i) => (
        <View
          key={i}
          style={{
            backgroundColor: c.surface,
            borderRadius: c.radiusLg,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: c.border,
            padding: 16,
            gap: 10,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Skeleton width={44} height={44} radius={12} />
            <View style={{ flex: 1, gap: 6 }}>
              <Skeleton width="55%" height={14} />
              <Skeleton width="35%" height={11} />
            </View>
            <Skeleton width={48} height={24} radius={12} />
          </View>
          <Skeleton width="80%" height={11} />
          <Skeleton width="60%" height={11} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pageTitle: { fontFamily: "Inter_700Bold", fontSize: 32, letterSpacing: -0.6 },
  pageSub: { fontFamily: "Inter_400Regular", fontSize: 14, marginTop: 4, lineHeight: 20 },

  subBar: { flexDirection: "row", marginTop: 20, marginHorizontal: -20, borderBottomWidth: StyleSheet.hairlineWidth },
  subTab: { flex: 1, alignItems: "center" },
  subTabInner: { flexDirection: "row", alignItems: "center", gap: 5, paddingBottom: 12 },
  subUnderline: { height: 2, width: "80%", borderRadius: 1 },
  badge: { borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 },
  badgeTxt: { fontFamily: "Inter_700Bold", fontSize: 10, color: "#fff" },

  searchRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  locBtn: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  locTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13, maxWidth: 72 },
  searchBox: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  searchInput: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 14, padding: 0 },
  filterBtn: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth },

  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  citySheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: StyleSheet.hairlineWidth, paddingTop: 8, paddingBottom: 32 },
  citySheetTitle: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.2, textAlign: "center", paddingVertical: 16 },
  cityRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 24, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth },

  panel: { marginTop: 10, padding: 14, gap: 8, borderWidth: StyleSheet.hairlineWidth },
  panelLabel: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1 },
  sortRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  sortChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },

  catRow: { gap: 8, paddingHorizontal: 20 },
  catChip: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },

  toggleCard: { marginTop: 14, padding: 14, borderWidth: StyleSheet.hairlineWidth, gap: 6 },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  toggleTitle: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  toggleSub: { fontFamily: "Inter_400Regular", fontSize: 12.5, lineHeight: 18 },
  switch: { width: 40, height: 24, borderRadius: 12, padding: 3, justifyContent: "center" },
  knob: { width: 18, height: 18, borderRadius: 9, backgroundColor: "#fff" },

  listHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  listHeadLabel: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.2 },
  listHeadAction: { fontFamily: "Inter_600SemiBold", fontSize: 13 },

  noResults: { fontFamily: "Inter_400Regular", fontSize: 14, marginTop: 8 },

  suggestCard: { flexDirection: "row", alignItems: "center", gap: 14, padding: 18, marginTop: 16, borderWidth: StyleSheet.hairlineWidth },
  suggestTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  suggestSub: { fontFamily: "Inter_400Regular", fontSize: 12.5, marginTop: 3 },
  matchHint: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17, marginTop: 16 },
});
