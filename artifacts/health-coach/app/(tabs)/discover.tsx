import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn, FadeOut, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LogoMark } from "@/components/Logo";
import { CoachMark } from "@/components/CoachMark";
import { Empfehlen } from "@/components/connect/Empfehlen";
import { Gebucht } from "@/components/connect/Gebucht";
import { PartnerMap } from "@/components/connect/PartnerMap";
import { LoopMatchHero, PartnerCard } from "@/components/connect/parts";
import { ClubCard } from "@/components/connect/ClubCard";
import { CreatePostSheet } from "@/components/connect/CreatePostSheet";
import { useConnectStoreContext } from "@/context/ConnectStoreContext";
import { EventCard } from "@/components/connect/EventCard";
import { ExploreGrid } from "@/components/connect/ExploreGrid";
import { PostCard } from "@/components/connect/PostCard";
import { StoriesRow } from "@/components/connect/StoriesRow";
import { ConnectFeedCard } from "@/components/connect/home/ConnectFeedCard";
import { ConnectStories } from "@/components/connect/home/ConnectStories";
import { EmptyState, ErrorState, tapFeedback } from "@/components/ui";
import { CoreNavBar } from "@/components/CoreNavBar";
import { PartnerProfileSheet } from "@/components/connect/PartnerProfileSheet";
import { demoPartners, useFoodLoop } from "@/context/FoodLoopContext";
import {
  getListPartnerRecommendationsQueryKey,
  useGetCommunityFeed,
  useGetMe,
  useListConnectFriendRequests,
  useListPartnerRecommendations,
  type CommunityFeedResponse,
  type CommunityPostItem,
} from "@workspace/api-client-react";
import { useConnectInvalidate } from "@/hooks/useConnectData";
import { useWearableConnect } from "@/hooks/useWearableConnect";
import {
  demoClubs,
  demoConnectEvents,
  demoConnectPosts,
  demoConnectStories,
} from "@/lib/demoData";
import { useColors } from "@/hooks/useColors";
import { useConnectStore } from "@/hooks/useConnectStore";
import { usePartners } from "@/hooks/usePartners";
import { useServerFeed } from "@/hooks/useServerFeed";
import { loopFactors, rankPartners, topLoopMatch } from "@/lib/loopMatch";
import { PILLAR_META } from "@/lib/scoreEngine";
import { SEED_ARTICLES } from "@/lib/seedArticles";
import {
  PARTNER_CATEGORIES,
  type Club,
  type ConnectEvent,
  type ConnectPost,
  type PartnerCategory,
  type PartnerLocation,
  type ScoreResult,
  type UserConnectPost,
} from "@/lib/types";

// ─── Types ─────────────────────────────────────────────────────────────────
type MainTab = "foryou" | "following" | "friends" | "clubs" | "events" | "explore";
type PartnerSubTab = "entdecken" | "gebucht" | "empfehlen";

// ─── Partner recommendation → PartnerLocation mapping ──────────────────────
function pillarToCategory(pillar: string): PartnerCategory {
  switch (pillar) {
    case "move": return "Fitness";
    case "recover": return "Recovery";
    case "mind": return "Yoga";
    case "fuel": return "Fitness";
    default: return "Fitness";
  }
}

function pillarToIcon(pillar: string): string {
  switch (pillar) {
    case "move": return "activity";
    case "recover": return "wind";
    case "mind": return "moon";
    case "fuel": return "zap";
    default: return "star";
  }
}

function recToPartnerLocation(rec: { id: string; partnerId: string; partnerName: string; pillar: string; headline: string; blurb?: string | null; rank: number; active: boolean }): PartnerLocation {
  return {
    id: rec.partnerId,
    name: rec.partnerName,
    category: pillarToCategory(rec.pillar),
    pillar: rec.pillar as PartnerLocation["pillar"],
    quality: Math.min(5, Math.max(3, 5 - rec.rank * 0.2)),
    distanceKm: 1.5,
    lat: 48.1351,
    lng: 11.582,
    city: "München",
    address: "",
    bio: rec.blurb ?? rec.headline,
    priceEuro: 0,
    icon: pillarToIcon(rec.pillar),
    matchToday: rec.active,
    sessions: [],
  };
}
type SortMode = "match" | "distance" | "price";

const MAIN_TABS: { id: MainTab; label: string }[] = [
  { id: "foryou",    label: "Für dich"  },
  { id: "following", label: "Following" },
  { id: "friends",   label: "Freunde"   },
  { id: "clubs",     label: "Clubs"     },
  { id: "events",    label: "Events"    },
  { id: "explore",   label: "Erkunden"  },
];

const CATEGORIES = ["Alle", ...PARTNER_CATEGORIES] as const;

function normalizeSub(raw?: string): MainTab {
  if (
    raw === "foryou" ||
    raw === "following" ||
    raw === "friends" ||
    raw === "clubs" ||
    raw === "events" ||
    raw === "explore"
  )
    return raw;
  return "foryou";
}

// ─── Toast ──────────────────────────────────────────────────────────────────
function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 2200);
  }, []);
  return { msg, show };
}

// ═══════════════════════════════════════════════════════════════════════════
export default function ConnectScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const params = useLocalSearchParams<{ sub?: string; partnerTab?: string }>();
  const { score, history, bookings, profile } = useFoodLoop();
  const store = useConnectStoreContext();
  const { anyActive: wearableSyncing } = useWearableConnect();
  const toast = useToast();

  // Live partners for partner profile sheet
  const { partners: livePartners } = usePartners();

  // Server-backed feed (authenticated non-demo users)
  const forYouFeed = useServerFeed("foryou");
  const followingFeed = useServerFeed("following");

  // Friends scope (merged from the former standalone Connect screen) — always
  // uses the orval-generated community feed API, scoped server-side.
  const connectInval = useConnectInvalidate();
  const me = useGetMe();
  const friendRequests = useListConnectFriendRequests();
  const friendsFeed = useGetCommunityFeed({ scope: "friends", limit: 40 });
  const hasFriendRequests = (friendRequests.data?.incoming?.length ?? 0) > 0;

  const [mainTab, setMainTab] = useState<MainTab>(normalizeSub(params.sub));
  const [partnerSubTab, setPartnerSubTab] = useState<PartnerSubTab>(
    (params.partnerTab as PartnerSubTab) ?? "entdecken",
  );
  const [showPartnerPanel, setShowPartnerPanel] = useState(false);
  const [showCreatePost, setShowCreatePost] = useState(false);
  const [showReels, setShowReels] = useState(false);
  const [feedSheetPartnerId, setFeedSheetPartnerId] = useState<string | null>(null);

  // Partner discovery state
  const [category, setCategory] = useState<PartnerCategory | "Alle">("Alle");
  const [sortMode, setSortMode] = useState<SortMode>("match");
  const [showMap, setShowMap] = useState(false);
  const [heroExpanded, setHeroExpanded] = useState(false);

  useEffect(() => {
    if (params.sub) setMainTab(normalizeSub(params.sub));
    if (params.partnerTab === "gebucht") { setShowPartnerPanel(true); setPartnerSubTab("gebucht"); }
    if (params.partnerTab === "empfehlen") { setShowPartnerPanel(true); setPartnerSubTab("empfehlen"); }
  }, [params.sub, params.partnerTab]);

  const bottomPad = Platform.OS === "web" ? 34 : 0;

  const upcomingBookings = useMemo(
    () => bookings.filter((b) => new Date(`${b.dateISO}T${b.time}:00`).getTime() >= Date.now()).length,
    [bookings],
  );

  // loopFactors only needs the ScoreResult
  const factors = useMemo(() => (score ? loopFactors(score) : null), [score]);

  // rankPartners: (partners, score, tuning?) — no city arg
  const ranked = useMemo(
    () => (score ? rankPartners(demoPartners, score) : demoPartners),
    [score],
  );

  const filtered = useMemo(() => {
    let list = ranked;
    if (category !== "Alle") list = list.filter((p) => p.category === category);
    if (sortMode === "distance") list = [...list].sort((a, b) => a.distanceKm - b.distanceKm);
    if (sortMode === "price") list = [...list].sort((a, b) => (a.priceEuro ?? 0) - (b.priceEuro ?? 0));
    return list;
  }, [ranked, category, sortMode]);

  // topLoopMatch returns PartnerLocation | undefined (never null)
  const matchedPartner = useMemo(
    () => (score ? topLoopMatch(demoPartners, score) : undefined),
    [score],
  );

  const displayName = profile?.displayName ?? "Anna";

  // Feed data — prefer server posts for authenticated users; fall back to demo posts
  function mapServerPost(sp: import("@/lib/communityClient").ServerPost, isFollowing: boolean): ConnectPost {
    return {
      id: sp.id,
      authorId: sp.userId,
      authorName: sp.authorName,
      authorUsername: sp.authorUsername,
      initial: sp.authorName.charAt(0).toUpperCase(),
      type: sp.type as UserConnectPost["type"],
      caption: sp.caption,
      stats: sp.stats as ConnectPost["stats"],
      privacy: sp.privacy as ConnectPost["privacy"],
      pillar: sp.pillar as ConnectPost["pillar"],
      likeCount: sp.likeCount,
      commentCount: sp.commentCount,
      saveCount: 0,
      timeAgo: new Date(sp.createdAt).toLocaleDateString("de-DE"),
      createdAt: new Date(sp.createdAt).getTime(),
      isFollowing,
    };
  }

  const serverForYouPosts = useMemo<ConnectPost[]>(() => {
    if (!forYouFeed.serverPosts) return [];
    return forYouFeed.serverPosts.map((sp) => mapServerPost(sp, false));
  }, [forYouFeed.serverPosts]);

  const serverFollowingPosts = useMemo<ConnectPost[]>(() => {
    if (!followingFeed.serverPosts) return [];
    return followingFeed.serverPosts.map((sp) => mapServerPost(sp, true));
  }, [followingFeed.serverPosts]);

  // User-created posts always shown locally (optimistic)
  const localUserPosts = useMemo<ConnectPost[]>(
    () => store.userPosts,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store.userPosts],
  );

  const allPosts = useMemo<ConnectPost[]>(() => {
    // Server posts available: merge local user posts (optimistic) + server + no demo
    if (forYouFeed.serverPosts !== null) {
      const serverIds = new Set(serverForYouPosts.map((p) => p.id));
      const localOnly = localUserPosts.filter((p) => !serverIds.has(p.id));
      return [...localOnly, ...serverForYouPosts].filter((p) => !store.isHidden(p.id));
    }
    // Offline / demo fallback
    return [...localUserPosts, ...demoConnectPosts].filter((p) => !store.isHidden(p.id));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localUserPosts, serverForYouPosts, store.hiddenPosts, forYouFeed.serverPosts]);

  const forYouPosts = allPosts;
  const followingPosts = useMemo<ConnectPost[]>(() => {
    if (followingFeed.serverPosts !== null) {
      const serverIds = new Set(serverFollowingPosts.map((p) => p.id));
      const localOnly = localUserPosts.filter((p) => !serverIds.has(p.id));
      return [...localOnly, ...serverFollowingPosts].filter((p) => !store.isHidden(p.id));
    }
    return allPosts.filter(
      (p) => p.authorId === "me" || store.isFollowing(p.authorId) || p.isFollowing,
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localUserPosts, serverFollowingPosts, followingFeed.serverPosts, allPosts, store.hiddenPosts]);

  // Typed club + event arrays
  const clubs = useMemo<Club[]>(
    () => demoClubs.map((cl) => ({ ...cl, joined: store.isClubJoined(cl.id) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store.joinedClubs],
  );

  const events = useMemo<ConnectEvent[]>(
    () => demoConnectEvents.map((ev) => ({ ...ev, joined: store.isEventJoined(ev.id) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store.joinedEvents],
  );

  const handleTabPress = (tab: MainTab) => { tapFeedback(); setMainTab(tab); };

  // ═══════════════════════════════════════════════════════════════════════
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>

      {/* ── Top bar ───────────────────────────────────────────────────── */}
      <View style={[styles.topBar, { paddingTop: (Platform.OS === "web" ? 67 : insets.top) + 10, backgroundColor: c.surface, borderBottomColor: c.border }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <LogoMark size={24} color={c.ink} />
          <Text style={[styles.topBarTitle, { color: c.ink }]}>Community</Text>
        </View>
        <View style={styles.topBarActions}>
          {/* Wearable sync indicator — appears when any sync is in flight */}
          {wearableSyncing && (
            <Animated.View
              entering={reducedMotion ? undefined : FadeIn.duration(200)}
              exiting={reducedMotion ? undefined : FadeOut.duration(200)}
              style={[styles.syncChip, { backgroundColor: c.surfaceSunken }]}
            >
              <ActivityIndicator size="small" color={c.secondary} style={{ transform: [{ scale: 0.7 }] }} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
                Synchronisiert
              </Text>
            </Animated.View>
          )}
          {upcomingBookings > 0 && (
            <Pressable
              onPress={() => { tapFeedback(); setShowPartnerPanel(true); setPartnerSubTab("gebucht"); }}
              style={[styles.topBarIconBtn, { backgroundColor: c.surfaceSunken }]}
            >
              <Feather name="calendar" size={18} color={c.ink} />
              <View style={[styles.notifBadge, { backgroundColor: c.ink }]}>
                <Text style={styles.notifTxt}>{upcomingBookings}</Text>
              </View>
            </Pressable>
          )}
          <Pressable
            onPress={() => { tapFeedback(); router.push("/reels" as any); }}
            style={[styles.topBarIconBtn, { backgroundColor: c.surfaceSunken }]}
          >
            <Feather name="play-circle" size={18} color={c.ink} />
          </Pressable>
          <Pressable
            onPress={() => { tapFeedback(); router.push("/studios" as any); }}
            style={[styles.topBarIconBtn, { backgroundColor: c.surfaceSunken }]}
          >
            <Feather name="map-pin" size={18} color={c.ink} />
          </Pressable>
          {mainTab === "friends" ? (
            <>
              <Pressable
                onPress={() => { tapFeedback(); router.push("/connect-friends" as never); }}
                style={[styles.topBarIconBtn, { backgroundColor: c.surfaceSunken }]}
              >
                <Feather name="user-plus" size={18} color={c.ink} />
                {hasFriendRequests ? (
                  <View style={[styles.notifBadge, { backgroundColor: c.ink }]} />
                ) : null}
              </Pressable>
              <Pressable
                onPress={() => { tapFeedback(); router.push("/connect-settings" as never); }}
                style={[styles.topBarIconBtn, { backgroundColor: c.surfaceSunken }]}
              >
                <Feather name="settings" size={18} color={c.ink} />
              </Pressable>
            </>
          ) : null}
        </View>
      </View>

      <CoachMark guidanceId="tour:discover" />

      {/* ── Tab strip ─────────────────────────────────────────────────── */}
      <View style={[styles.tabStrip, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabScrollContent}>
          {MAIN_TABS.map((tab) => {
            const active = mainTab === tab.id;
            return (
              <Pressable key={tab.id} onPress={() => handleTabPress(tab.id)} style={styles.tabItem}>
                <Text style={[styles.tabLabel, { color: active ? c.ink : c.tertiary, fontFamily: active ? "Inter_600SemiBold" : "Inter_400Regular" }]}>
                  {tab.label}
                </Text>
                {active && <View style={[styles.tabIndicator, { backgroundColor: c.ink }]} />}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* ── Content ───────────────────────────────────────────────────── */}
      {(mainTab === "foryou" || mainTab === "following") ? (
        <FeedTab
          posts={mainTab === "foryou" ? forYouPosts : followingPosts}
          tab={mainTab}
          store={store}
          displayName={displayName}
          showToast={toast.show}
          bottomPad={bottomPad}
          onOpenPartners={() => { setShowPartnerPanel(true); setPartnerSubTab("entdecken"); }}
          onPartnerPress={setFeedSheetPartnerId}
        />
      ) : mainTab === "friends" ? (
        <FriendsTab
          feed={friendsFeed}
          myUserId={me.data?.id}
          myName={me.data?.name || me.data?.username || displayName}
          bottomPad={bottomPad}
          onInvalidate={() => { connectInval.invalidateFeed(); connectInval.invalidateStories(); }}
        />
      ) : mainTab === "clubs" ? (
        <ClubsTab clubs={clubs} store={store} displayName={displayName} allPosts={allPosts} showToast={toast.show} bottomPad={bottomPad} />
      ) : mainTab === "events" ? (
        <EventsTab events={events} store={store} showToast={toast.show} bottomPad={bottomPad} />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.tabContent, { paddingBottom: bottomPad + 120 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <ExploreGrid
            posts={demoConnectPosts}
            clubs={demoClubs}
            events={demoConnectEvents}
            onSelectCategory={(catId) => {
              switch (catId) {
                case "run-clubs":
                  handleTabPress("clubs"); break;
                case "challenges":
                case "events-nearby":
                  handleTabPress("events"); break;
                case "mind-sessions":
                  router.push("/breathwork" as any); break;
                case "coach-tips":
                  router.push("/(tabs)/coach" as any); break;
                case "healthy-meals":
                  router.push("/pillar/fuel" as any); break;
                case "recovery-tips":
                  router.push("/pillar/recover" as any); break;
                case "trending-workouts":
                case "gym-sessions":
                  router.push("/pillar/move" as any); break;
                case "partner-offers":
                  router.push("/pillar/move" as any); break;
                default:
                  handleTabPress("foryou"); break;
              }
            }}
            onNavigateReels={() => router.push("/reels" as any)}
          />
        </ScrollView>
      )}

      <View style={{ paddingHorizontal: 16, paddingBottom: bottomPad, paddingTop: 4 }}>
        <CoreNavBar variant="inline" />
      </View>

      {/* ── FAB ───────────────────────────────────────────────────────── */}
      {(mainTab === "foryou" || mainTab === "following") && (
        <Pressable
          onPress={() => { tapFeedback(); setShowCreatePost(true); }}
          style={[styles.fab, { backgroundColor: c.ink }]}
        >
          <Feather name="edit-3" size={20} color="#fff" />
        </Pressable>
      )}
      {mainTab === "friends" && (
        <Pressable
          onPress={() => { tapFeedback(); router.push("/connect-compose" as never); }}
          style={[styles.fab, { backgroundColor: c.ink }]}
        >
          <Feather name="edit-2" size={20} color="#fff" />
        </Pressable>
      )}

      {/* ── Toast ─────────────────────────────────────────────────────── */}
      {toast.msg ? (
        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.duration(160)}
          style={[styles.toast, { backgroundColor: c.ink, bottom: bottomPad + 110 }]}
        >
          <Text style={styles.toastTxt}>{toast.msg}</Text>
        </Animated.View>
      ) : null}

      {/* ── Partner Panel ─────────────────────────────────────────────── */}
      <PartnerPanelModal
        visible={showPartnerPanel}
        onClose={() => setShowPartnerPanel(false)}
        partnerSubTab={partnerSubTab}
        setPartnerSubTab={setPartnerSubTab}
        matchedPartner={matchedPartner}
        factors={factors}
        heroExpanded={heroExpanded}
        onHeroToggle={() => setHeroExpanded((v) => !v)}
        filtered={filtered}
        category={category}
        setCategory={(v) => setCategory(v as PartnerCategory | "Alle")}
        sortMode={sortMode}
        setSortMode={setSortMode}
        showMap={showMap}
        setShowMap={setShowMap}
        score={score ?? null}
        insets={insets}
        showToast={toast.show}
        onPartnerPress={setFeedSheetPartnerId}
      />

      {/* ── Reels modal ───────────────────────────────────────────────── */}
      {showReels && (
        <Modal visible animationType="slide" onRequestClose={() => setShowReels(false)}>
          <ReelsPlaceholder insets={insets} onClose={() => setShowReels(false)} />
        </Modal>
      )}

      {/* ── Create post sheet ─────────────────────────────────────────── */}
      <CreatePostSheet
        visible={showCreatePost}
        onClose={() => setShowCreatePost(false)}
        onCreatePost={async (post) => {
          // For non-user-created posts, just add locally
          if (post.type === "partner_post" || post.type === "event") {
            store.addUserPost(post);
            return;
          }
          const p = post as UserConnectPost;
          await store.createPost(
            {
              type: p.type,
              caption: p.caption,
              stats: p.stats,
              privacy: p.privacy,
              pillar: p.pillar,
              authorName: p.authorName,
              authorUsername: p.authorUsername,
            },
            p,
          );
        }}
        displayName={displayName}
        showToast={toast.show}
      />

      {/* ── Partner profile sheet (feed + partner panel cards) ───────── */}
      <PartnerProfileSheet
        visible={feedSheetPartnerId !== null}
        partnerId={feedSheetPartnerId}
        onClose={() => setFeedSheetPartnerId(null)}
        extraPartners={livePartners}
      />
    </View>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// Friends Tab — merged from the former standalone Connect (`/connect`) screen.
// Friend-scoped feed via the orval-generated community feed API (server is
// the source of truth for the `friends` scope); friend requests / search /
// settings remain reachable as dedicated subpages.
// ══════════════════════════════════════════════════════════════════════════
interface FriendsTabProps {
  feed: ReturnType<typeof useGetCommunityFeed<CommunityFeedResponse>>;
  myUserId: string | undefined;
  myName: string;
  bottomPad: number;
  onInvalidate: () => void;
}

function FriendsTab({ feed, myUserId, myName, bottomPad, onInvalidate }: FriendsTabProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const posts = feed.data?.posts ?? [];

  const renderHeader = () => (
    <View style={{ paddingTop: 10, paddingBottom: 4 }}>
      <ConnectStories />
    </View>
  );

  const renderEmpty = () => {
    if (feed.isError) {
      return (
        <View style={styles.friendsStateWrap}>
          <ErrorState message="Feed konnte nicht geladen werden." onRetry={() => feed.refetch()} />
        </View>
      );
    }
    if (!feed.isLoading && posts.length === 0) {
      return (
        <View style={styles.friendsStateWrap}>
          <EmptyState
            icon="users"
            title="Noch ruhig hier"
            message="Füge Freunde hinzu oder teile deinen ersten Beitrag."
          />
          <Pressable
            onPress={() => { tapFeedback(); router.push("/connect-friends" as never); }}
            style={[styles.friendsEmptyCta, { backgroundColor: c.ink }]}
          >
            <Feather name="user-plus" size={15} color="#fff" />
            <Text style={styles.friendsEmptyCtaTxt}>Freunde finden</Text>
          </Pressable>
        </View>
      );
    }
    return null;
  };

  return (
    <FlatList
      data={posts}
      keyExtractor={(item: CommunityPostItem) => item.id}
      renderItem={({ item }) => (
        <ConnectFeedCard post={item} myUserId={myUserId} myName={myName} />
      )}
      ListHeaderComponent={renderHeader}
      ListEmptyComponent={renderEmpty}
      contentContainerStyle={{ paddingBottom: bottomPad + insets.bottom + 96 }}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={feed.isFetching && !feed.isLoading}
          onRefresh={onInvalidate}
          tintColor={c.ink}
        />
      }
    />
  );
}

// ══════════════════════════════════════════════════════════════════════════
// Feed Tab
// ══════════════════════════════════════════════════════════════════════════
interface FeedTabProps {
  posts: ConnectPost[];
  tab: "foryou" | "following";
  store: ReturnType<typeof useConnectStore>;
  displayName: string;
  showToast: (msg: string) => void;
  bottomPad: number;
  onPartnerPress: (id: string) => void;
  onOpenPartners?: () => void;
}

const PARTNER_CAT_FILTERS = ["Alle", ...PARTNER_CATEGORIES] as const;

function FeedTab({ posts, tab, store, displayName, showToast, bottomPad, onPartnerPress, onOpenPartners }: FeedTabProps) {
  const c = useColors();
  const { partners } = usePartners();
  const { score, shopRecommendations } = useFoodLoop();
  const [partnerCat, setPartnerCat] = useState<"Alle" | PartnerCategory>("Alle");

  // Weakest pillar — derived deterministically from score.
  const weakestPillarKey = useMemo(() => {
    if (!score) return null;
    const entries = Object.entries(score.pillars) as Array<[string, { score: number }]>;
    if (entries.length === 0) return null;
    return entries.reduce(
      (worst, [key, val]) =>
        val.score < (score.pillars[worst as keyof typeof score.pillars]?.score ?? 100) ? key : worst,
      entries[0]![0],
    );
  }, [score]);

  // Flywheel article — fetched from DB via API keyed to the weakest pillar.
  const [flywheelArticle, setFlywheelArticle] = useState<{
    id: string;
    title: string;
    readingTimeMin: number;
  } | null>(null);

  useEffect(() => {
    if (tab !== "foryou" || !weakestPillarKey) return;
    const BASE_URL = (process.env["EXPO_PUBLIC_API_BASE_URL"] ?? "").replace(/\/$/, "");
    setFlywheelArticle(null);
    void (async () => {
      try {
        const res = await fetch(`${BASE_URL}/api/articles/today?pillar=${weakestPillarKey}`, {
          signal: AbortSignal.timeout(4000),
        });
        if (res.ok) {
          const data = (await res.json()) as Record<string, unknown>;
          if (data?.id && data?.title) {
            setFlywheelArticle({
              id: data.id as string,
              title: data.title as string,
              readingTimeMin: (data.readingTimeMin as number | undefined) ?? 5,
            });
            return;
          }
        }
      } catch { /* falls back to seed article in render */ }
      // Seed fallback — pillar-matched
      const PILLAR_CATEGORY: Record<string, string> = {
        recover: "Regeneration",
        mind: "Stress",
        move: "Training",
        fuel: "Ernährung",
      };
      const targetCat = PILLAR_CATEGORY[weakestPillarKey] ?? "Regeneration";
      const seed = SEED_ARTICLES.find((a) => a.category === targetCat) ?? SEED_ARTICLES[0]!;
      setFlywheelArticle({ id: seed.id, title: seed.title, readingTimeMin: seed.readingTimeMin });
    })();
  }, [tab, weakestPillarKey]);

  const fallbackScore = (score ?? {
    total: 0, pillarScores: {}, drivers: [], confidence: 0, category: "Low",
  }) as unknown as ScoreResult;

  const { data: apiRecs } = useListPartnerRecommendations({
    query: { queryKey: getListPartnerRecommendationsQueryKey(), staleTime: 5 * 60 * 1000, retry: false },
  });

  const allPartners: PartnerLocation[] = useMemo(() => {
    const recs = apiRecs?.filter((r) => r.active) ?? [];
    if (recs.length > 0) return recs.map(recToPartnerLocation);
    return demoPartners;
  }, [apiRecs]);

  const displayPartners = useMemo(() => {
    const base = partnerCat === "Alle"
      ? allPartners
      : allPartners.filter((p) => p.category === partnerCat);
    return base.slice(0, 8);
  }, [partnerCat, allPartners]);

  return (
    <FlatList
      data={posts}
      keyExtractor={(p) => p.id}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: bottomPad + 120, gap: 12 }}
      ListHeaderComponent={
        <View>
          {/* Für dich heute — combined article+product card, only in foryou tab */}
          {tab === "foryou" && weakestPillarKey && (() => {
            const meta = PILLAR_META[weakestPillarKey as keyof typeof PILLAR_META];
            if (!meta) return null;
            // Article: API-fetched pillar-keyed article (set in useEffect), seed while loading.
            const PILLAR_CATEGORY: Record<string, string> = {
              recover: "Regeneration",
              mind: "Stress",
              move: "Training",
              fuel: "Ernährung",
            };
            const targetCategory = PILLAR_CATEGORY[weakestPillarKey] ?? "Regeneration";
            const seedArticle = SEED_ARTICLES.find((a) => a.category === targetCategory) ?? SEED_ARTICLES[0]!;
            const articleForCard = flywheelArticle ?? {
              id: seedArticle.id,
              title: seedArticle.title,
              readingTimeMin: seedArticle.readingTimeMin,
            };
            // Concrete matched product — first shop recommendation for the weakest pillar.
            const matchedRec = shopRecommendations.find((r) => r.pillar === weakestPillarKey)
              ?? shopRecommendations[0]
              ?? null;
            return (
              <View
                style={{
                  marginHorizontal: 16,
                  marginBottom: 4,
                  marginTop: 12,
                  backgroundColor: c.surface,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: c.border,
                  overflow: "hidden",
                }}
              >
                {/* Header label */}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 8 }}>
                  <Feather name={meta.icon as any} size={13} color={c.secondary} />
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.secondary, letterSpacing: 0.5, textTransform: "uppercase" }}>
                    Für dich heute · {meta.label}
                  </Text>
                </View>
                {/* Article row */}
                <Pressable
                  onPress={() => { tapFeedback(); router.push(`/article/${articleForCard.id}` as any); }}
                  style={({ pressed }) => ({
                    opacity: pressed ? 0.88 : 1,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    paddingHorizontal: 14,
                    paddingBottom: 10,
                  })}
                >
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 10,
                      backgroundColor: c.surfaceSunken,
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Feather name="book-open" size={18} color={c.ink} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink, letterSpacing: -0.2 }} numberOfLines={2}>
                      {articleForCard.title}
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 1 }}>
                      {articleForCard.readingTimeMin} Min. lesen
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={16} color={c.tertiary} />
                </Pressable>
                {/* Divider */}
                <View style={{ height: 1, backgroundColor: c.border, marginHorizontal: 14 }} />
                {/* Matched product row — concrete product with direct deep-link */}
                {matchedRec ? (
                  <Pressable
                    onPress={() => {
                      tapFeedback();
                      router.push({ pathname: "/(tabs)/shop", params: { openProduct: matchedRec.product.id } } as any);
                    }}
                    style={({ pressed }) => ({
                      opacity: pressed ? 0.88 : 1,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                    })}
                  >
                    <Feather name="shopping-bag" size={14} color={c.secondary} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink }} numberOfLines={1}>
                        {matchedRec.product.name}
                      </Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>
                        {matchedRec.triggerLabel}
                      </Text>
                    </View>
                    <Feather name="chevron-right" size={14} color={c.tertiary} />
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={() => { tapFeedback(); router.push("/(tabs)/shop" as any); }}
                    style={({ pressed }) => ({
                      opacity: pressed ? 0.88 : 1,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                    })}
                  >
                    <Feather name="shopping-bag" size={14} color={c.secondary} />
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary, flex: 1 }}>
                      Passende Produkte entdecken
                    </Text>
                    <Feather name="chevron-right" size={14} color={c.tertiary} />
                  </Pressable>
                )}
              </View>
            );
          })()}

          {/* Stories */}
          <View style={{ paddingVertical: 16 }}>
            <StoriesRow stories={demoConnectStories} />
          </View>

          {/* Partner tiles — only in foryou tab */}
          {tab === "foryou" && displayPartners.length > 0 && (
            <View style={{ gap: 10, paddingBottom: 4 }}>
              {/* Section header */}
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16 }}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink, letterSpacing: -0.2 }}>
                  Partner in deiner Nähe
                </Text>
                <Pressable onPress={() => { tapFeedback(); onOpenPartners?.(); }}>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.secondary }}>
                    Alle →
                  </Text>
                </Pressable>
              </View>

              {/* Category filter chips */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
              >
                {PARTNER_CAT_FILTERS.map((cat) => {
                  const active = partnerCat === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => { tapFeedback(); setPartnerCat(cat as "Alle" | PartnerCategory); }}
                      style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: active ? c.ink : c.surfaceSunken }}
                    >
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: active ? "#fff" : c.secondary }}>{cat}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Horizontal partner card scroll */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}
              >
                {displayPartners.map((partner) => (
                  <View key={partner.id} style={{ width: 200 }}>
                    <PartnerCard partner={partner} score={fallbackScore} />
                  </View>
                ))}
              </ScrollView>
            </View>
          )}


          {tab === "following" && posts.length === 0 && (
            <View style={{ padding: 20 }}>
              <EmptyState
                icon="user-plus"
                title="Noch niemanden gefolgt"
                message="Wechsle zum Entdecken-Tab und folge anderen Nutzern — ihre Beiträge erscheinen dann hier."
              />
            </View>
          )}
        </View>
      }
      renderItem={({ item }) => (
        <View style={{ paddingHorizontal: 14 }}>
          <PostCard post={item} store={store} displayName={displayName} showToast={showToast} />
        </View>
      )}
    />
  );
}

// ══════════════════════════════════════════════════════════════════════════
// Clubs Tab
// ══════════════════════════════════════════════════════════════════════════
const CLUB_CATS = ["Alle", "Laufen", "Fitness", "Recovery", "Yoga", "Mind", "Nutrition"] as const;

interface ClubsTabProps {
  clubs: Club[];
  store: ReturnType<typeof useConnectStore>;
  displayName: string;
  allPosts: ConnectPost[];
  showToast: (msg: string) => void;
  bottomPad: number;
}

function ClubsTab({ clubs, store, displayName, allPosts, showToast, bottomPad }: ClubsTabProps) {
  const c = useColors();
  const [categoryFilter, setCategoryFilter] = useState<string>("Alle");

  const filteredClubs = categoryFilter === "Alle" ? clubs : clubs.filter((cl) => cl.category === categoryFilter);

  return (
    <ScrollView contentContainerStyle={[styles.tabContent, { paddingBottom: bottomPad + 120 }]} showsVerticalScrollIndicator={false}>
      <View style={{ gap: 4 }}>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, letterSpacing: -0.3 }}>Clubs</Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary }}>
          Tritt Gruppen bei, die zu deinen Gesundheitszielen passen.
        </Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
        {CLUB_CATS.map((cat) => {
          const active = categoryFilter === cat;
          return (
            <Pressable key={cat} onPress={() => { tapFeedback(); setCategoryFilter(cat); }} style={[styles.chipPill, { backgroundColor: active ? c.ink : c.surfaceSunken }]}>
              <Text style={[styles.chipPillTxt, { color: active ? "#fff" : c.secondary }]}>{cat}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {filteredClubs.map((cl) => (
        <ClubCard
          key={cl.id}
          club={cl}
          joined={store.isClubJoined(cl.id)}
          onToggleJoin={() => {
            const wasJoined = store.isClubJoined(cl.id);
            store.toggleClub(cl.id);
            showToast(wasJoined ? `${cl.name} verlassen.` : `${cl.name} beigetreten!`);
          }}
          allPosts={allPosts}
          store={store}
          displayName={displayName}
          showToast={showToast}
        />
      ))}
      {filteredClubs.length === 0 && (
        <EmptyState
          icon="users"
          title="Keine Clubs"
          message="In dieser Kategorie gibt es noch keine Clubs. Wechsle die Kategorie oder komm später wieder."
        />
      )}
    </ScrollView>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// Events Tab
// ══════════════════════════════════════════════════════════════════════════
const EVENT_CATS = ["Alle", "Laufen", "Yoga", "Fitness", "Recovery", "Mind", "Nutrition"] as const;

interface EventsTabProps {
  events: ConnectEvent[];
  store: ReturnType<typeof useConnectStore>;
  showToast: (msg: string) => void;
  bottomPad: number;
}

function EventsTab({ events, store, showToast, bottomPad }: EventsTabProps) {
  const c = useColors();
  const [catFilter, setCatFilter] = useState<string>("Alle");

  const today = new Date().toISOString().slice(0, 10);
  const filtered = catFilter === "Alle" ? events : events.filter((e) => e.category === catFilter);
  const upcoming = filtered.filter((e) => e.dateISO >= today);
  const past = filtered.filter((e) => e.dateISO < today);

  return (
    <ScrollView contentContainerStyle={[styles.tabContent, { paddingBottom: bottomPad + 120 }]} showsVerticalScrollIndicator={false}>
      <View style={{ gap: 4 }}>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, letterSpacing: -0.3 }}>Events</Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary }}>
          Bevorstehende Sessions & Workshops in deiner Nähe.
        </Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
        {EVENT_CATS.map((cat) => {
          const active = catFilter === cat;
          return (
            <Pressable key={cat} onPress={() => { tapFeedback(); setCatFilter(cat); }} style={[styles.chipPill, { backgroundColor: active ? c.ink : c.surfaceSunken }]}>
              <Text style={[styles.chipPillTxt, { color: active ? "#fff" : c.secondary }]}>{cat}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {upcoming.length > 0 && (
        <>
          <Text style={[styles.sectionLabel, { color: c.tertiary }]}>BEVORSTEHEND</Text>
          {upcoming.map((ev) => (
            <EventCard
              key={ev.id}
              event={ev}
              joined={store.isEventJoined(ev.id)}
              onToggleJoin={() => {
                const wasJoined = store.isEventJoined(ev.id);
                store.toggleEvent(ev.id);
                showToast(wasJoined ? "Abgemeldet." : "Angemeldet! Event gespeichert.");
              }}
              saved={store.isEventSaved(ev.id)}
              onToggleSave={() => store.toggleSaveEvent(ev.id)}
              showToast={showToast}
            />
          ))}
        </>
      )}
      {past.length > 0 && (
        <>
          <Text style={[styles.sectionLabel, { color: c.tertiary, marginTop: 8 }]}>VERGANGEN</Text>
          {past.map((ev) => (
            <EventCard
              key={ev.id}
              event={ev}
              joined={store.isEventJoined(ev.id)}
              onToggleJoin={() => store.toggleEvent(ev.id)}
              saved={store.isEventSaved(ev.id)}
              onToggleSave={() => store.toggleSaveEvent(ev.id)}
              showToast={showToast}
            />
          ))}
        </>
      )}
      {filtered.length === 0 && (
        <EmptyState
          icon="calendar"
          title="Keine Events"
          message="In dieser Kategorie sind noch keine Events geplant. Schau später wieder vorbei."
        />
      )}
    </ScrollView>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// Partner Panel Modal  (preserves Loop-Match / Gebucht / Empfehlen)
// ══════════════════════════════════════════════════════════════════════════
const PARTNER_SUBS: { id: PartnerSubTab; label: string }[] = [
  { id: "entdecken", label: "Entdecken" },
  { id: "gebucht",   label: "Gebucht"   },
  { id: "empfehlen", label: "Empfehlen" },
];

interface PartnerPanelModalProps {
  visible: boolean;
  onClose: () => void;
  partnerSubTab: PartnerSubTab;
  setPartnerSubTab: (v: PartnerSubTab) => void;
  matchedPartner: ReturnType<typeof topLoopMatch>;
  factors: ReturnType<typeof loopFactors> | null;
  heroExpanded: boolean;
  onHeroToggle: () => void;
  filtered: typeof demoPartners;
  category: PartnerCategory | "Alle";
  setCategory: (v: string) => void;
  sortMode: SortMode;
  setSortMode: (v: SortMode) => void;
  showMap: boolean;
  setShowMap: (v: boolean) => void;
  score: ScoreResult | null;
  insets: { top: number; bottom: number };
  showToast: (msg: string) => void;
  onPartnerPress?: (id: string) => void;
}

function PartnerPanelModal({
  visible, onClose,
  partnerSubTab, setPartnerSubTab,
  matchedPartner, factors, heroExpanded, onHeroToggle,
  filtered, category, setCategory,
  sortMode, setSortMode,
  showMap, setShowMap,
  score, insets,
  onPartnerPress,
}: PartnerPanelModalProps) {
  const c = useColors();
  const { userLocation, healthProfile } = useFoodLoop();
  const locationFallbackCity = healthProfile?.city || userLocation.label || "München";

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.modalContainer, { backgroundColor: c.background }]}>
        {/* Header */}
        <View style={[styles.modalHeader, { paddingTop: (Platform.OS === "ios" ? insets.top : 0) + 14, backgroundColor: c.surface, borderBottomColor: c.border }]}>
          <Pressable onPress={onClose} hitSlop={8}>
            <Feather name="x" size={22} color={c.ink} />
          </Pressable>
          <Text style={[styles.modalTitle, { color: c.ink }]}>Partner</Text>
          <Pressable onPress={() => { tapFeedback(); setShowMap(!showMap); }} style={[styles.mapToggle, { backgroundColor: c.surfaceSunken }]}>
            <Feather name={showMap ? "list" : "map"} size={16} color={c.ink} />
          </Pressable>
        </View>

        {/* Sub-tabs */}
        <View style={[styles.partnerSubTabs, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
          {PARTNER_SUBS.map((s) => {
            const active = partnerSubTab === s.id;
            return (
              <Pressable key={s.id} onPress={() => { tapFeedback(); setPartnerSubTab(s.id); }} style={styles.partnerSubTab}>
                <Text style={[styles.partnerSubTabTxt, { color: active ? c.ink : c.tertiary, fontFamily: active ? "Inter_600SemiBold" : "Inter_400Regular" }]}>
                  {s.label}
                </Text>
                {active && <View style={[styles.tabIndicator, { backgroundColor: c.ink }]} />}
              </Pressable>
            );
          })}
        </View>

        {partnerSubTab === "entdecken" && (
          showMap ? (
            <PartnerMap
              partners={demoPartners}
              userLocation={userLocation.coords}
              locationDenied={userLocation.status === "denied"}
              fallbackCity={locationFallbackCity}
            />
          ) : (
            <ScrollView contentContainerStyle={styles.partnerContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* Category chips */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
                {CATEGORIES.map((cat) => {
                  const active = category === cat;
                  return (
                    <Pressable key={cat} onPress={() => { tapFeedback(); setCategory(cat); }} style={[styles.chipPill, { backgroundColor: active ? c.ink : c.surfaceSunken }]}>
                      <Text style={[styles.chipPillTxt, { color: active ? "#fff" : c.secondary }]}>{cat}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Sort */}
              <View style={styles.sortRow}>
                {(["match", "distance", "price"] as SortMode[]).map((m) => {
                  const LABEL: Record<SortMode, string> = { match: "Loop-Match", distance: "Entfernung", price: "Preis" };
                  const active = sortMode === m;
                  return (
                    <Pressable key={m} onPress={() => { tapFeedback(); setSortMode(m); }} style={[styles.sortChip, { backgroundColor: active ? c.ink : "transparent", borderColor: active ? c.ink : c.border }]}>
                      <Text style={[styles.sortChipTxt, { color: active ? "#fff" : c.secondary }]}>{LABEL[m]}</Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Loop-Match hero */}
              {matchedPartner && factors && score && (
                <LoopMatchHero
                  partner={matchedPartner}
                  score={score}
                  factors={factors}
                  expanded={heroExpanded}
                  onToggle={onHeroToggle}
                  onPress={onPartnerPress ? () => onPartnerPress(matchedPartner.id) : undefined}
                />
              )}

              {/* Partner list */}
              {filtered.map((partner) => (
                <PartnerCard
                  key={partner.id}
                  partner={partner}
                  score={score ?? { total: 0, pillarScores: {}, drivers: [], confidence: 0, category: "Low" } as unknown as ScoreResult}
                  onPress={onPartnerPress ? () => onPartnerPress(partner.id) : undefined}
                />
              ))}

              {filtered.length === 0 && (
                <EmptyState
                  icon="map-pin"
                  title="Keine Partner"
                  message="Keine Partner in dieser Kategorie. Ändere die Kategorie oder den Sortierfilter, um passende Studios zu finden."
                />
              )}
            </ScrollView>
          )
        )}

        {partnerSubTab === "gebucht" && <Gebucht />}
        {partnerSubTab === "empfehlen" && <Empfehlen />}
      </View>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// Reels Placeholder
// ══════════════════════════════════════════════════════════════════════════
const DEMO_REELS = [
  { title: "HRV verstehen in 60 Sek.", author: "FoodLoop Coach", icon: "heart", cat: "Recovery" },
  { title: "Zone-2-Training", author: "Tobias R.", icon: "wind", cat: "Move" },
  { title: "Meal Prep 30 Min", author: "Mira S.", icon: "coffee", cat: "Fuel" },
  { title: "Box Breathing Live", author: "Jonas K.", icon: "cloud", cat: "Mind" },
  { title: "Yin Yoga für Sportler", author: "Prana Yoga Haus", icon: "moon", cat: "Recovery" },
] as const;

function ReelsPlaceholder({ insets, onClose }: { insets: { top: number; bottom: number }; onClose: () => void }) {
  const [idx, setIdx] = useState(0);
  const item = DEMO_REELS[idx % DEMO_REELS.length];

  return (
    <View style={{ flex: 1, backgroundColor: "#1D1D1F" }}>
      <Pressable onPress={onClose} style={[styles.reelsCloseBtn, { top: insets.top + 12 }]}>
        <Feather name="x" size={22} color="#fff" />
      </Pressable>
      <Text style={[styles.reelsTitle, { top: insets.top + 15 }]}>Loop Reels</Text>

      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 20, paddingHorizontal: 40 }}>
        <View style={styles.reelsIconWrap}>
          <Feather name={item.icon as never} size={44} color="#fff" />
        </View>
        <Text style={styles.reelsItemTitle}>{item.title}</Text>
        <Text style={styles.reelsItemAuthor}>@{item.author}</Text>
        <View style={styles.reelsCatPill}>
          <Text style={styles.reelsCatTxt}>{item.cat}</Text>
        </View>
      </View>

      <View style={{ flexDirection: "row", justifyContent: "space-between", padding: 24, paddingBottom: insets.bottom + 24, alignItems: "center" }}>
        <Pressable onPress={() => setIdx((i) => Math.max(0, i - 1))} style={{ alignItems: "center", gap: 4, opacity: idx === 0 ? 0.3 : 1 }}>
          <Feather name="chevron-up" size={20} color="#fff" />
          <Text style={{ color: "#fff", fontFamily: "Inter_500Medium", fontSize: 13 }}>Vorheriges</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push("/reels" as never)}
          style={{ backgroundColor: "#fff", paddingHorizontal: 20, paddingVertical: 12, borderRadius: 22, flexDirection: "row", gap: 8, alignItems: "center" }}
        >
          <Feather name="play" size={16} color="#000" />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#000" }}>Alle Reels</Text>
        </Pressable>
        <Pressable onPress={() => setIdx((i) => (i + 1) % DEMO_REELS.length)} style={{ alignItems: "center", gap: 4 }}>
          <Feather name="chevron-down" size={20} color="#fff" />
          <Text style={{ color: "#fff", fontFamily: "Inter_500Medium", fontSize: 13 }}>Nächstes</Text>
        </Pressable>
      </View>
    </View>
  );
}

// ══════════════════════════════════════════════════════════════════════════
const styles = StyleSheet.create({
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  topBarTitle: { fontFamily: "Inter_700Bold", fontSize: 22, letterSpacing: -0.3 },
  topBarActions: { flexDirection: "row", gap: 8, alignItems: "center" },
  topBarIconBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  syncChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  notifBadge: { position: "absolute", top: -2, right: -2, width: 15, height: 15, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  notifTxt: { fontFamily: "Inter_700Bold", fontSize: 9, color: "#fff" },
  tabStrip: { borderBottomWidth: StyleSheet.hairlineWidth },
  tabScrollContent: { paddingHorizontal: 16 },
  tabItem: { paddingHorizontal: 14, paddingVertical: 12, alignItems: "center" },
  tabLabel: { fontSize: 14 },
  tabIndicator: { position: "absolute", bottom: 0, left: 14, right: 14, height: 2, borderRadius: 1 },
  tabContent: { padding: 20, gap: 14 },
  fab: { position: "absolute", right: 20, bottom: 100, width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  friendsStateWrap: { paddingTop: 60, paddingHorizontal: 24, alignItems: "center", gap: 18 },
  friendsEmptyCta: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 999 },
  friendsEmptyCtaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" },
  toast: { position: "absolute", left: 24, right: 24, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 14, alignItems: "center" },
  toastTxt: { fontFamily: "Inter_500Medium", fontSize: 13.5, color: "#fff" },
  modalContainer: { flex: 1 },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  modalTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  mapToggle: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  partnerSubTabs: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth },
  partnerSubTab: { flex: 1, paddingVertical: 12, alignItems: "center" },
  partnerSubTabTxt: { fontSize: 14 },
  partnerContent: { padding: 20, gap: 14, paddingBottom: 120 },
  sortRow: { flexDirection: "row", gap: 8 },
  sortChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  sortChipTxt: { fontFamily: "Inter_500Medium", fontSize: 13 },
  chipPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  chipPillTxt: { fontFamily: "Inter_500Medium", fontSize: 13 },
  sectionLabel: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.1 },
  reelsCloseBtn: { position: "absolute", right: 16, zIndex: 10, width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  reelsTitle: { position: "absolute", left: 0, right: 0, textAlign: "center", fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff", zIndex: 5 },
  reelsIconWrap: { width: 100, height: 100, borderRadius: 50, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" },
  reelsItemTitle: { fontFamily: "Inter_700Bold", fontSize: 24, color: "#fff", letterSpacing: -0.4, textAlign: "center" },
  reelsItemAuthor: { fontFamily: "Inter_400Regular", fontSize: 15, color: "rgba(255,255,255,0.7)", textAlign: "center" },
  reelsCatPill: { backgroundColor: "rgba(255,255,255,0.12)", paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999 },
  reelsCatTxt: { fontFamily: "Inter_600SemiBold", fontSize: 12, color: "rgba(255,255,255,0.8)" },
});
