import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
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
import { PartnerMap } from "@/components/connect/PartnerMap";
import {
  LoopMatchHero,
  PartnerCard,
  SectionLabel,
} from "@/components/connect/parts";
import { ProgressBar, tapFeedback } from "@/components/ui";
import { useUserLocation } from "@/hooks/useUserLocation";
import { haversineKm } from "@/lib/geo";
import {
  demoBuddies,
  demoChallenges,
  demoEvents,
  demoFeed,
  demoGroups,
  demoPartners,
  useFoodLoop,
} from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  eventReason,
  groupReason,
  loopFactors,
  rankBuddies,
  rankEvents,
  rankGroups,
  rankPartners,
  recommendedActivity,
  sessionDateLabel,
  topLoopMatch,
} from "@/lib/loopMatch";
import { PILLAR_META } from "@/lib/scoreEngine";
import {
  PARTNER_CATEGORIES,
  type ActivityRecommendation,
  type Buddy,
  type Challenge,
  type CommunityEvent,
  type CommunityGroup,
  type PartnerCategory,
  type ScoreResult,
} from "@/lib/types";

type SubTab =
  | "fuerdich"
  | "orte"
  | "gruppen"
  | "events"
  | "challenges"
  | "gebucht";
type SortMode = "match" | "distance" | "rating" | "price";
const CATEGORIES = ["Alle", ...PARTNER_CATEGORIES] as const;

const SUBS: [SubTab, string][] = [
  ["fuerdich", "Für dich"],
  ["orte", "Orte"],
  ["gruppen", "Gruppen"],
  ["events", "Events"],
  ["challenges", "Challenges"],
  ["gebucht", "Gebucht"],
];

function normalizeSub(raw?: string): SubTab {
  switch (raw) {
    case "entdecken":
    case "empfehlen":
    case "orte":
      return "orte";
    case "gruppen":
      return "gruppen";
    case "events":
      return "events";
    case "challenges":
      return "challenges";
    case "gebucht":
      return "gebucht";
    case "fuerdich":
      return "fuerdich";
    default:
      return "fuerdich";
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
        <Text style={[styles.pageSub, { color: c.tertiary }]}>
          Dein Score führt dich zu Menschen, Orten und Erlebnissen.
        </Text>

        {/* Secondary sub-tab bar (horizontally scrollable) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.subBar}
          style={{ marginHorizontal: -20, marginTop: 16 }}
        >
          {SUBS.map(([key, label]) => {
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
                  {key === "gebucht" && bookings.length > 0
                    ? ` · ${bookings.length}`
                    : ""}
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
        </ScrollView>

        {sub === "fuerdich" ? (
          <FuerDich score={score} onGoto={setSub} />
        ) : sub === "orte" ? (
          <Orte score={score} />
        ) : sub === "gruppen" ? (
          <Gruppen score={score} />
        ) : sub === "events" ? (
          <Events score={score} />
        ) : sub === "challenges" ? (
          <Challenges />
        ) : (
          <Gebucht />
        )}
      </ScrollView>
    </View>
  );
}

/* =====================================================================
   FÜR DICH — the Loop hub: Score → activity → people → place → community
   ===================================================================== */
function FuerDich({
  score,
  onGoto,
}: {
  score: ScoreResult;
  onGoto: (s: SubTab) => void;
}) {
  const c = useColors();
  const {
    matchFeedback,
    sessionRatings,
    profile,
    likedPosts,
    toggleLike,
    eventFeedback,
  } = useFoodLoop();
  const tuning = useMemo(
    () => ({ feedback: matchFeedback, ratings: sessionRatings }),
    [matchFeedback, sessionRatings],
  );

  const activity = useMemo(() => recommendedActivity(score), [score]);
  const hero = useMemo(
    () => topLoopMatch(demoPartners, score, tuning),
    [score, tuning],
  );
  const factors = useMemo(() => loopFactors(score), [score]);
  const [warumOpen, setWarumOpen] = useState(false);

  const topEvents = useMemo(
    () => rankEvents(demoEvents, score, eventFeedback).slice(0, 2),
    [score, eventFeedback],
  );
  const topGroups = useMemo(
    () => rankGroups(demoGroups, score, eventFeedback).slice(0, 2),
    [score, eventFeedback],
  );
  const topBuddy = useMemo(() => rankBuddies(demoBuddies, profile)[0], [
    profile,
  ]);
  const pulse = useMemo(() => demoFeed.slice(0, 2), []);

  return (
    <View>
      <ActivityHero activity={activity} />

      {hero ? (
        <View style={{ marginTop: 18 }}>
          <SectionLabel label="DEIN BESTER MATCH HEUTE" />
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

      {/* Recommended events */}
      <View style={{ marginTop: 26 }}>
        <SectionLabel
          label="EVENTS FÜR DEINEN TAG"
          action="Alle"
          onAction={() => onGoto("events")}
        />
        <View style={{ gap: 12 }}>
          {topEvents.map((e) => (
            <EventCard key={e.id} ev={e} score={score} />
          ))}
        </View>
      </View>

      {/* Recommended groups */}
      <View style={{ marginTop: 26 }}>
        <SectionLabel
          label="GRUPPEN FÜR DICH"
          action="Alle"
          onAction={() => onGoto("gruppen")}
        />
        <View style={{ gap: 12 }}>
          {topGroups.map((g) => (
            <GroupCard key={g.id} group={g} score={score} />
          ))}
        </View>
      </View>

      {/* Buddy suggestion */}
      {topBuddy ? (
        <View style={{ marginTop: 26 }}>
          <SectionLabel
            label="ACCOUNTABILITY-BUDDY"
            action="Mehr"
            onAction={() => onGoto("gruppen")}
          />
          <BuddyCard buddy={topBuddy} />
        </View>
      ) : null}

      {/* Community pulse (privacy-first feed) */}
      <View style={{ marginTop: 26 }}>
        <SectionLabel
          label="AUS DEINER COMMUNITY"
          action="Challenges"
          onAction={() => onGoto("challenges")}
        />
        <View style={{ gap: 12 }}>
          {pulse.map((p) => (
            <FeedCard
              key={p.id}
              post={p}
              liked={likedPosts.includes(p.id)}
              onLike={() => toggleLike(p.id)}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

/* ---------------- Activity hero: Score → "Heute am besten" ----------- */
function ActivityHero({ activity }: { activity: ActivityRecommendation }) {
  const meta = PILLAR_META[activity.pillar];
  return (
    <View style={styles.actHero}>
      <View style={styles.actEyebrowRow}>
        <Feather name="zap" size={13} color="#fff" />
        <Text style={styles.actEyebrow}>
          HEUTE AM BESTEN · {activity.bandLabel.toUpperCase()}
        </Text>
      </View>
      <Text style={styles.actTitle}>{activity.activity}</Text>
      <Text style={styles.actWhy}>{activity.why}</Text>
      <View style={styles.actMetaRow}>
        <View style={styles.actMetaItem}>
          <Feather name={meta.icon as any} size={13} color="rgba(255,255,255,0.7)" />
          <Text style={styles.actMeta}>{meta.label}</Text>
        </View>
        <View style={styles.actMetaItem}>
          <Feather name="clock" size={13} color="rgba(255,255,255,0.7)" />
          <Text style={styles.actMeta}>Ideal ~{activity.timeHint}</Text>
        </View>
      </View>
    </View>
  );
}

/* =====================================================================
   ORTE — partner discovery (location → booking)
   ===================================================================== */
function Orte({ score }: { score: ScoreResult }) {
  const c = useColors();
  const { matchFeedback, sessionRatings } = useFoodLoop();
  const tuning = useMemo(
    () => ({ feedback: matchFeedback, ratings: sessionRatings }),
    [matchFeedback, sessionRatings],
  );
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>("Alle");
  const [recommended, setRecommended] = useState(true);
  const [showSort, setShowSort] = useState(false);
  const [sort, setSort] = useState<SortMode>("match");
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [locOpen, setLocOpen] = useState(false);
  const [locQuery, setLocQuery] = useState("");

  const loc = useUserLocation();

  // Recompute each partner's distance live from the active location (device or
  // searched place). With no active location we keep the seeded demo distance.
  const partners = useMemo(() => {
    if (!loc.coords) return demoPartners;
    return demoPartners.map((p) => ({
      ...p,
      distanceKm: haversineKm(loc.coords!, { lat: p.lat, lng: p.lng }),
    }));
  }, [loc.coords]);

  const submitLocSearch = async () => {
    const ok = await loc.searchPlace(locQuery);
    if (ok) {
      setLocOpen(false);
      setLocQuery("");
      if (sort === "match") setSort("distance");
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = partners.filter((p) => {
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
    if (mode === "match") list = rankPartners(list, score, tuning);
    else if (mode === "distance")
      list = [...list].sort((a, b) => a.distanceKm - b.distanceKm);
    else if (mode === "rating")
      list = [...list].sort((a, b) => b.quality - a.quality);
    else list = [...list].sort((a, b) => a.priceEuro - b.priceEuro);
    return list;
  }, [query, cat, recommended, sort, score, tuning, partners]);

  return (
    <View>
      {/* Location + search + filter */}
      <View style={styles.searchRow}>
        <Pressable
          onPress={() => {
            tapFeedback();
            setLocOpen((v) => !v);
          }}
          style={[
            styles.locBtn,
            {
              backgroundColor: loc.coords ? c.ink : c.surface,
              borderColor: loc.coords ? c.ink : c.border,
            },
          ]}
        >
          <Feather
            name="map-pin"
            size={14}
            color={loc.coords ? "#fff" : c.ink}
          />
          <Text
            style={[styles.locTxt, { color: loc.coords ? "#fff" : c.ink }]}
            numberOfLines={1}
          >
            {loc.label}
          </Text>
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

      {/* Standortsuche / Near You */}
      {locOpen ? (
        <View style={[styles.locPanel, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
          <Pressable
            onPress={() => {
              tapFeedback();
              loc.useDeviceLocation();
            }}
            style={[styles.locAction, { borderColor: c.border }]}
          >
            <Feather name="navigation" size={15} color={c.ink} />
            <Text style={[styles.locActionTxt, { color: c.ink }]}>
              {loc.status === "loading" ? "Standort wird ermittelt …" : "Meinen Standort verwenden"}
            </Text>
          </Pressable>

          <View style={[styles.locSearchBox, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
            <Feather name="map-pin" size={15} color={c.tertiary} />
            <TextInput
              value={locQuery}
              onChangeText={setLocQuery}
              onSubmitEditing={submitLocSearch}
              placeholder="Ort oder Adresse suchen"
              placeholderTextColor={c.tertiary}
              style={[styles.searchInput, { color: c.ink }]}
              returnKeyType="search"
            />
            {locQuery.length > 0 ? (
              <Pressable onPress={submitLocSearch} hitSlop={8}>
                <Feather name="arrow-right" size={16} color={c.ink} />
              </Pressable>
            ) : null}
          </View>

          {loc.status === "denied" ? (
            <Text style={[styles.locNote, { color: c.tertiary }]}>
              Standortzugriff verweigert – such oben nach einem Ort oder erlaube den Zugriff in den Einstellungen.
            </Text>
          ) : loc.status === "unavailable" ? (
            <Text style={[styles.locNote, { color: c.tertiary }]}>
              Standort nicht verfügbar. Versuch eine andere Suche.
            </Text>
          ) : null}

          {loc.coords ? (
            <Pressable onPress={() => { tapFeedback(); loc.reset(); setLocOpen(false); }} hitSlop={6}>
              <Text style={[styles.locReset, { color: c.secondary }]}>Zurücksetzen auf München</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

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
            style={[styles.switch, { backgroundColor: recommended ? c.ink : c.surfaceSunken }]}
          >
            <View style={[styles.knob, { alignSelf: recommended ? "flex-end" : "flex-start" }]} />
          </Pressable>
        </View>
        <Text style={[styles.toggleSub, { color: c.tertiary }]}>
          Passende Orte werden nach deinem Score und deinem Feedback sortiert.
        </Text>
      </View>

      {/* Partner list */}
      <View style={{ marginTop: 22 }}>
        <View style={styles.listHeadRow}>
          <Text style={[styles.listHeadLabel, { color: c.tertiary }]}>
            IN DEINER NÄHE
          </Text>
          <View style={[styles.viewToggle, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
            {(["list", "map"] as const).map((m) => {
              const on = viewMode === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => {
                    tapFeedback();
                    setViewMode(m);
                  }}
                  style={[styles.viewToggleBtn, on && { backgroundColor: c.ink }]}
                >
                  <Feather
                    name={m === "list" ? "list" : "map"}
                    size={13}
                    color={on ? "#fff" : c.secondary}
                  />
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: on ? "#fff" : c.secondary }}>
                    {m === "list" ? "Liste" : "Karte"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {filtered.length === 0 ? (
          <Text style={[styles.noResults, { color: c.tertiary }]}>
            Keine Partner für „{query || cat}". Versuch eine andere Suche oder Kategorie.
          </Text>
        ) : viewMode === "map" ? (
          <View style={{ gap: 12 }}>
            <PartnerMap partners={filtered} userLocation={loc.coords} />
            <Text style={[styles.mapHint, { color: c.tertiary }]}>
              Tippe einen Pin an, um das Partnerprofil zu öffnen. Gefüllte Pins
              haben heute ein Match für dich.
            </Text>
            {filtered.slice(0, 3).map((p) => (
              <PartnerCard key={p.id} partner={p} score={score} />
            ))}
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {filtered.map((p) => (
              <PartnerCard key={p.id} partner={p} score={score} />
            ))}
          </View>
        )}

        {/* Recommend a partner (inline) */}
        <Pressable
          onPress={() => {
            tapFeedback();
            setSuggestOpen((v) => !v);
          }}
          style={[styles.suggestCard, { backgroundColor: c.backgroundAlt, borderColor: c.border, borderRadius: c.radiusLg }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.suggestTitle, { color: c.ink }]}>Dein Studio ist nicht dabei?</Text>
            <Text style={[styles.suggestSub, { color: c.tertiary }]}>
              Empfiehl uns einen Partner – wir nehmen ihn auf.
            </Text>
          </View>
          <Feather name={suggestOpen ? "chevron-up" : "plus-circle"} size={20} color={c.ink} />
        </Pressable>
        {suggestOpen ? (
          <View style={{ marginTop: 12 }}>
            <Empfehlen />
          </View>
        ) : null}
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

/* =====================================================================
   GRUPPEN — groups + accountability buddies (people)
   ===================================================================== */
function Gruppen({ score }: { score: ScoreResult }) {
  const c = useColors();
  const { profile, eventFeedback } = useFoodLoop();
  const groups = useMemo(
    () => rankGroups(demoGroups, score, eventFeedback),
    [score, eventFeedback],
  );
  const buddies = useMemo(() => rankBuddies(demoBuddies, profile), [profile]);

  return (
    <View>
      <PrivacyBanner text="Privacy-first: geteilt wird nur deine Aktivitäts-Teilnahme — niemals HRV, Schlaf, Stress oder absolute Werte." />

      <SectionLabel label="GRUPPEN FÜR DEINEN TAG" />
      <View style={{ gap: 12 }}>
        {groups.map((g) => (
          <GroupCard key={g.id} group={g} score={score} />
        ))}
      </View>

      <View style={{ marginTop: 28 }}>
        <SectionLabel label="ACCOUNTABILITY-BUDDIES" />
        <View style={{ gap: 12 }}>
          {buddies.map((b) => (
            <BuddyCard key={b.id} buddy={b} />
          ))}
        </View>
        <Text style={[styles.matchHint, { color: c.tertiary }]}>
          Buddies werden nach Ziel, Aktivität und Nähe vorgeschlagen. Du teilst
          nur dein selbst gewähltes Ziel – keine Gesundheitsdaten.
        </Text>
      </View>
    </View>
  );
}

/* =====================================================================
   EVENTS
   ===================================================================== */
function Events({ score }: { score: ScoreResult }) {
  const { eventFeedback } = useFoodLoop();
  const events = useMemo(
    () => rankEvents(demoEvents, score, eventFeedback),
    [score, eventFeedback],
  );
  return (
    <View>
      <PrivacyBanner text="Events zeigen nur, wie viele aus deiner Community teilnehmen – keine personenbezogenen Gesundheitsdaten." />
      <SectionLabel label="PASSEND ZU DEINEM SCORE" />
      <View style={{ gap: 12 }}>
        {events.map((e) => (
          <EventCard key={e.id} ev={e} score={score} />
        ))}
      </View>
    </View>
  );
}

/* =====================================================================
   CHALLENGES — now linked to bookable activity & groups
   ===================================================================== */
function Challenges() {
  const c = useColors();
  const { joinedChallenges, toggleChallenge } = useFoodLoop();
  return (
    <View>
      <PrivacyBanner text="Challenges teilen nur deinen relativen Fortschritt in Prozent – niemals Rohwerte." />
      <View style={{ gap: 14 }}>
        {demoChallenges.map((ch) => (
          <ChallengeCard
            key={ch.id}
            ch={ch}
            joined={joinedChallenges.includes(ch.id)}
            onToggle={() => toggleChallenge(ch.id)}
          />
        ))}
      </View>
    </View>
  );
}

/* ---------------- Privacy banner (monochrome) ------------------------ */
function PrivacyBanner({ text }: { text: string }) {
  const c = useColors();
  return (
    <View style={[styles.privacy, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
      <Feather name="lock" size={15} color={c.ink} />
      <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary, lineHeight: 17 }}>
        {text}
      </Text>
    </View>
  );
}

/* ---------------- Loop feedback row ---------------------------------- */
/* Closes the community loop: a quick Ja/Nein after participation that
   visibly re-tunes future group/event recommendations. */
function LoopFeedbackRow({ refId }: { refId: string }) {
  const c = useColors();
  const { eventFeedback, sendEventFeedback } = useFoodLoop();
  const given = eventFeedback.find((f) => f.refId === refId);

  if (given) {
    return (
      <View style={[styles.feedbackRow, { borderColor: c.border }]}>
        <Feather name="check-circle" size={13} color={c.ink} />
        <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary, lineHeight: 17 }}>
          Danke – das fließt in deine nächsten Empfehlungen ein.
        </Text>
      </View>
    );
  }

  const send = (helped: boolean) => {
    tapFeedback();
    sendEventFeedback({
      refId,
      groupHelped: helped,
      rebook: helped,
      intensityFit: helped ? "Genau richtig" : "Zu intensiv",
    });
  };

  return (
    <View style={[styles.feedbackRow, { borderColor: c.border }]}>
      <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary }}>
        Hat es dir gutgetan?
      </Text>
      <Pressable onPress={() => send(true)} hitSlop={8} style={[styles.feedbackBtn, { borderColor: c.border }]}>
        <Feather name="thumbs-up" size={14} color={c.ink} />
      </Pressable>
      <Pressable onPress={() => send(false)} hitSlop={8} style={[styles.feedbackBtn, { borderColor: c.border }]}>
        <Feather name="thumbs-down" size={14} color={c.ink} />
      </Pressable>
    </View>
  );
}

/* ---------------- Group card ----------------------------------------- */
function GroupCard({ group, score }: { group: CommunityGroup; score: ScoreResult }) {
  const c = useColors();
  const { joinedGroups, toggleGroup } = useFoodLoop();
  const joined = joinedGroups.includes(group.id);
  const meta = PILLAR_META[group.pillar];
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <View style={styles.cardTop}>
        <View style={[styles.thumb, { backgroundColor: c.surfaceSunken }]}>
          <Feather name={meta.icon as any} size={20} color={c.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }} numberOfLines={1}>
            {group.name}
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }} numberOfLines={1}>
            {group.kind} · {group.schedule}
          </Text>
        </View>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 13, color: c.ink }}>
          {group.communityMembers}
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}> dabei</Text>
        </Text>
      </View>

      <View style={[styles.reasonRow, { borderColor: c.border }]}>
        <Feather name="zap" size={13} color={c.ink} />
        <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 12.5, color: c.secondary, lineHeight: 18 }}>
          {groupReason(group, score)}
        </Text>
      </View>

      <View style={styles.privacyLine}>
        <Feather name="lock" size={11} color={c.tertiary} />
        <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, lineHeight: 15 }}>
          {group.privacyNote}
        </Text>
      </View>

      <View style={styles.actionRow}>
        <Pressable
          onPress={() => {
            tapFeedback();
            toggleGroup(group.id);
          }}
          style={[styles.cta, { flex: 1, backgroundColor: joined ? c.surfaceSunken : c.ink }]}
        >
          <Feather name={joined ? "check" : "plus"} size={16} color={joined ? c.secondary : "#fff"} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: joined ? c.secondary : "#fff" }}>
            {joined ? "Beigetreten" : "Beitreten"}
          </Text>
        </Pressable>
        {group.partnerId ? (
          <Pressable
            onPress={() => {
              tapFeedback();
              router.push(`/partner/${group.partnerId}` as never);
            }}
            style={[styles.ctaGhost, { borderColor: c.border }]}
          >
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>Ort</Text>
            <Feather name="arrow-up-right" size={15} color={c.ink} />
          </Pressable>
        ) : null}
      </View>

      {joined ? <LoopFeedbackRow refId={group.id} /> : null}
    </View>
  );
}

/* ---------------- Event card ----------------------------------------- */
function EventCard({ ev, score }: { ev: CommunityEvent; score: ScoreResult }) {
  const c = useColors();
  const { eventRSVPs, toggleEventRSVP } = useFoodLoop();
  const going = eventRSVPs.includes(ev.id);
  const meta = PILLAR_META[ev.pillar];
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <View style={styles.cardTop}>
        <View style={[styles.thumb, { backgroundColor: c.surfaceSunken }]}>
          <Feather name={meta.icon as any} size={20} color={c.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15.5, color: c.ink }} numberOfLines={2}>
            {ev.title}
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
            {sessionDateLabel(ev.dayOffset)} · {ev.time} · {ev.durationMin} Min
          </Text>
        </View>
      </View>

      <View style={styles.metaInline}>
        <View style={styles.metaInlineItem}>
          <Feather name="map-pin" size={12} color={c.tertiary} />
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary }} numberOfLines={1}>
            {ev.location}
          </Text>
        </View>
        <View style={styles.metaInlineItem}>
          <Feather name="users" size={12} color={c.tertiary} />
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
            {ev.friendsAttending} aus deiner Community
          </Text>
        </View>
      </View>

      <View style={[styles.reasonRow, { borderColor: c.border }]}>
        <Feather name="zap" size={13} color={c.ink} />
        <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 12.5, color: c.secondary, lineHeight: 18 }}>
          {eventReason(ev, score)}
        </Text>
      </View>

      <View style={styles.actionRow}>
        <Pressable
          onPress={() => {
            tapFeedback();
            toggleEventRSVP(ev.id);
          }}
          style={[styles.cta, { flex: 1, backgroundColor: going ? c.surfaceSunken : c.ink }]}
        >
          <Feather name={going ? "check" : "calendar"} size={16} color={going ? c.secondary : "#fff"} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: going ? c.secondary : "#fff" }}>
            {going ? "Zugesagt" : "Teilnehmen"}
          </Text>
        </Pressable>
        {ev.partnerId ? (
          <Pressable
            onPress={() => {
              tapFeedback();
              router.push(`/partner/${ev.partnerId}` as never);
            }}
            style={[styles.ctaGhost, { borderColor: c.border }]}
          >
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>Ort</Text>
            <Feather name="arrow-up-right" size={15} color={c.ink} />
          </Pressable>
        ) : null}
      </View>

      {going ? <LoopFeedbackRow refId={ev.id} /> : null}
    </View>
  );
}

/* ---------------- Buddy card ----------------------------------------- */
function BuddyCard({ buddy }: { buddy: Buddy }) {
  const c = useColors();
  const { buddyConnections, requestBuddy } = useFoodLoop();
  const requested = buddyConnections.includes(buddy.id);
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <View style={styles.cardTop}>
        <View style={[styles.avatar, { backgroundColor: c.surfaceSunken }]}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink }}>{buddy.initial}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15.5, color: c.ink }}>{buddy.name}</Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
            {buddy.goal} · {buddy.level} · {buddy.distanceKm.toFixed(1)} km
          </Text>
        </View>
      </View>

      <View style={[styles.reasonRow, { borderColor: c.border }]}>
        <Feather name="zap" size={13} color={c.ink} />
        <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 12.5, color: c.secondary, lineHeight: 18 }}>
          {buddy.matchReason}
        </Text>
      </View>

      <Pressable
        onPress={() => {
          tapFeedback();
          requestBuddy(buddy.id);
        }}
        disabled={requested}
        style={[styles.cta, { backgroundColor: requested ? c.surfaceSunken : c.ink, marginTop: 14 }]}
      >
        <Feather name={requested ? "check" : "user-plus"} size={16} color={requested ? c.secondary : "#fff"} />
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: requested ? c.secondary : "#fff" }}>
          {requested ? "Angefragt" : "Verbinden"}
        </Text>
      </Pressable>
    </View>
  );
}

/* ---------------- Challenge card ------------------------------------- */
function ChallengeCard({
  ch,
  joined,
  onToggle,
}: {
  ch: Challenge;
  joined: boolean;
  onToggle: () => void;
}) {
  const c = useColors();
  const meta = PILLAR_META[ch.pillar];
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <View style={styles.cardTop}>
        <View style={[styles.thumb, { backgroundColor: c.surfaceSunken }]}>
          <Feather name={meta.icon as any} size={20} color={c.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>{ch.title}</Text>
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
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{ch.progress}%</Text>
        </View>
        <ProgressBar value={ch.progress} color={c.ink} />
      </View>

      <View style={styles.actionRow}>
        <Pressable
          onPress={() => {
            tapFeedback();
            onToggle();
          }}
          style={[styles.cta, { flex: 1, backgroundColor: joined ? c.surfaceSunken : c.ink }]}
        >
          <Feather name={joined ? "check" : "plus"} size={16} color={joined ? c.secondary : "#fff"} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: joined ? c.secondary : "#fff" }}>
            {joined ? "Dabei" : "Mitmachen"}
          </Text>
        </Pressable>
        {ch.partnerId ? (
          <Pressable
            onPress={() => {
              tapFeedback();
              router.push(`/partner/${ch.partnerId}` as never);
            }}
            style={[styles.ctaGhost, { borderColor: c.border }]}
          >
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>Aktivität</Text>
            <Feather name="arrow-up-right" size={15} color={c.ink} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/* ---------------- Community feed card (privacy-first) ----------------- */
function FeedCard({
  post,
  liked,
  onLike,
}: {
  post: (typeof demoFeed)[number];
  liked: boolean;
  onLike: () => void;
}) {
  const c = useColors();
  const kudos = post.kudos + (liked ? 1 : 0);
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <View style={styles.postHead}>
        <View style={[styles.avatar, { backgroundColor: c.surfaceSunken }]}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink }}>{post.initial}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>{post.author}</Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>{post.timeAgo}</Text>
        </View>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.secondary }}>
          {PILLAR_META[post.accent].label}
        </Text>
      </View>

      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 12, lineHeight: 20 }}>
        {post.text}
      </Text>

      <View style={[styles.metricPill, { backgroundColor: c.surfaceSunken }]}>
        <Feather name="trending-up" size={13} color={c.ink} />
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{post.metric}</Text>
      </View>

      <Pressable onPress={onLike} style={styles.kudosRow} hitSlop={6}>
        <Feather name="heart" size={17} color={liked ? c.ink : c.tertiary} />
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: liked ? c.ink : c.tertiary }}>
          {kudos} Kudos
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pageTitle: { fontFamily: "Inter_700Bold", fontSize: 32, letterSpacing: -0.6, marginBottom: 6 },
  pageSub: { fontFamily: "Inter_400Regular", fontSize: 14.5, lineHeight: 20 },
  subBar: { flexDirection: "row", gap: 22, paddingHorizontal: 20, marginBottom: 22 },
  subTab: { alignItems: "center", gap: 8 },
  subUnderline: { height: 2.5, width: "100%", borderRadius: 2 },

  /* activity hero */
  actHero: { backgroundColor: "#1D1D1F", borderRadius: 28, padding: 20 },
  actEyebrowRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  actEyebrow: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.1, color: "rgba(255,255,255,0.85)" },
  actTitle: { fontFamily: "Inter_700Bold", fontSize: 24, color: "#fff", letterSpacing: -0.4, marginTop: 12 },
  actWhy: { fontFamily: "Inter_400Regular", fontSize: 14.5, lineHeight: 21, color: "rgba(255,255,255,0.82)", marginTop: 6 },
  actMetaRow: { flexDirection: "row", gap: 18, marginTop: 16 },
  actMetaItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  actMeta: { fontFamily: "Inter_500Medium", fontSize: 13, color: "rgba(255,255,255,0.7)" },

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
  locTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13, maxWidth: 92 },
  locPanel: {
    marginTop: 10,
    padding: 14,
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  locAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 46,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  locActionTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  locSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 46,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  locNote: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17 },
  locReset: { fontFamily: "Inter_500Medium", fontSize: 12.5, paddingTop: 2 },
  listHeadRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  listHeadLabel: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.2 },
  viewToggle: {
    flexDirection: "row",
    gap: 2,
    padding: 2,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  viewToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  mapHint: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17 },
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

  /* shared cards */
  privacy: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 13,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 18,
  },
  card: { padding: 18, borderWidth: StyleSheet.hairlineWidth },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  thumb: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  avatar: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  reasonRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  privacyLine: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 10 },
  actionRow: { flexDirection: "row", gap: 10, marginTop: 16 },
  feedbackRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  feedbackBtn: {
    width: 36,
    height: 32,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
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
  },
  ctaGhost: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  metaInline: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 12 },
  metaInlineItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  postHead: { flexDirection: "row", alignItems: "center", gap: 12 },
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
});
