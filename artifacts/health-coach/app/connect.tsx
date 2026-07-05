import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  useGetCommunityFeed,
  useGetMe,
  useListConnectFriendRequests,
  type CommunityPostItem,
  type GetCommunityFeedScope,
} from "@workspace/api-client-react";

import { ConnectFeedCard } from "@/components/connect/home/ConnectFeedCard";
import { ConnectStories } from "@/components/connect/home/ConnectStories";
import { EmptyState, ErrorState, tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { useConnectInvalidate } from "@/hooks/useConnectData";

const SCOPES: { id: GetCommunityFeedScope; label: string }[] = [
  { id: "friends", label: "Freunde" },
  { id: "for-you", label: "Für dich" },
  { id: "creators", label: "Creator" },
  { id: "challenges", label: "Challenges" },
];

export default function ConnectHomeScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const inval = useConnectInvalidate();

  const [scope, setScope] = useState<GetCommunityFeedScope>("friends");
  const me = useGetMe();
  const requests = useListConnectFriendRequests();
  const feed = useGetCommunityFeed({ scope, limit: 40 });

  const posts = feed.data?.posts ?? [];
  const hasRequests = (requests.data?.incoming?.length ?? 0) > 0;
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const myName = me.data?.name || me.data?.username || "Du";

  const renderHeader = () => (
    <View style={{ gap: 8, paddingBottom: 4 }}>
      <View style={{ paddingTop: 10 }}>
        <ConnectStories />
      </View>
      <View style={[styles.scopeRow, { borderBottomColor: c.border }]}>
        {SCOPES.map((s) => {
          const active = scope === s.id;
          return (
            <Pressable
              key={s.id}
              onPress={() => { tapFeedback(); setScope(s.id); }}
              style={styles.scopeTab}
            >
              <Text style={[styles.scopeTxt, { color: active ? c.ink : c.tertiary }]}>{s.label}</Text>
              <View style={[styles.scopeUnderline, { backgroundColor: active ? c.ink : "transparent" }]} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const renderBody = () => {
    if (feed.isError) {
      return <View style={styles.stateWrap}><ErrorState message="Feed konnte nicht geladen werden." onRetry={() => feed.refetch()} /></View>;
    }
    if (!feed.isLoading && posts.length === 0) {
      return (
        <View style={styles.stateWrap}>
          <EmptyState
            icon="users"
            title={scope === "friends" ? "Noch ruhig hier" : "Nichts gefunden"}
            message={
              scope === "friends"
                ? "Füge Freunde hinzu oder teile deinen ersten Beitrag."
                : "Es gibt aktuell keine Beiträge in dieser Ansicht."
            }
          />
          {scope === "friends" ? (
            <Pressable
              onPress={() => { tapFeedback(); router.push("/connect-friends" as never); }}
              style={[styles.emptyCta, { backgroundColor: c.ink }]}
            >
              <Feather name="user-plus" size={15} color="#fff" />
              <Text style={styles.emptyCtaTxt}>Freunde finden</Text>
            </Pressable>
          ) : null}
        </View>
      );
    }
    return null;
  };

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      {/* Nav bar */}
      <View style={[styles.navBar, { paddingTop: topPad + 8, backgroundColor: c.surface, borderBottomColor: c.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Feather name="chevron-left" size={22} color={c.ink} />
        </Pressable>
        <Text style={[styles.navTitle, { color: c.ink }]}>Connect</Text>
        <View style={styles.navActions}>
          <Pressable onPress={() => { tapFeedback(); router.push("/connect-friends" as never); }} hitSlop={8}>
            <View>
              <Feather name="users" size={20} color={c.ink} />
              {hasRequests ? <View style={[styles.dot, { backgroundColor: c.ink, borderColor: c.surface }]} /> : null}
            </View>
          </Pressable>
          <Pressable onPress={() => { tapFeedback(); router.push("/connect-settings" as never); }} hitSlop={8}>
            <Feather name="settings" size={20} color={c.ink} />
          </Pressable>
        </View>
      </View>

      <FlatList
        data={posts}
        keyExtractor={(item: CommunityPostItem) => item.id}
        renderItem={({ item }) => (
          <ConnectFeedCard post={item} myUserId={me.data?.id} myName={myName} />
        )}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderBody}
        contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={feed.isFetching && !feed.isLoading}
            onRefresh={() => { inval.invalidateFeed(); inval.invalidateStories(); }}
            tintColor={c.ink}
          />
        }
      />

      {/* Compose FAB */}
      <Pressable
        onPress={() => { tapFeedback(); router.push("/connect-compose" as never); }}
        style={[styles.fab, { backgroundColor: c.ink, bottom: insets.bottom + 24 }]}
      >
        <Feather name="edit-2" size={20} color="#fff" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  navBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  navTitle: { fontFamily: "Inter_700Bold", fontSize: 17, letterSpacing: -0.3 },
  navActions: { flexDirection: "row", alignItems: "center", gap: 18 },
  dot: { position: "absolute", top: -2, right: -2, width: 9, height: 9, borderRadius: 5, borderWidth: 1.5 },
  scopeRow: { flexDirection: "row", paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  scopeTab: { flex: 1, alignItems: "center", paddingTop: 10, gap: 8 },
  scopeTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13.5 },
  scopeUnderline: { height: 2, width: "60%", borderRadius: 2 },
  stateWrap: { paddingTop: 60, paddingHorizontal: 24, alignItems: "center", gap: 18 },
  emptyCta: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 999 },
  emptyCtaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" },
  fab: {
    position: "absolute",
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
});
