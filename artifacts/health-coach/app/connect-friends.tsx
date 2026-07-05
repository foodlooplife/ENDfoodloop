import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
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

import {
  getSearchConnectUsersQueryKey,
  useAcceptConnectFriendRequest,
  useBlockConnectUser,
  useListConnectFriendRequests,
  useListConnectFriends,
  useRemoveConnectFriendship,
  useSearchConnectUsers,
  useSendConnectFriendRequest,
  useUnblockConnectUser,
  type ConnectUserSummary,
} from "@workspace/api-client-react";

import { showToast } from "@/components/StatusToast";
import { EmptyState, ErrorState, tapFeedback } from "@/components/ui";
import { VerificationBadge } from "@/components/connect/VerificationBadge";
import { useColors } from "@/hooks/useColors";
import { useConnectInvalidate } from "@/hooks/useConnectData";

function displayNameOf(u: ConnectUserSummary): string {
  return u.name?.trim() || u.username?.trim() || "Nutzer";
}

function initialOf(u: ConnectUserSummary): string {
  const base = u.name?.trim() || u.username?.trim() || "?";
  return base.charAt(0).toUpperCase();
}

export default function ConnectFriendsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const { invalidateFriends } = useConnectInvalidate();

  const [text, setText] = useState("");
  const [query, setQuery] = useState("");

  // Debounce the raw input into a separate query state to avoid spamming.
  useEffect(() => {
    const t = setTimeout(() => setQuery(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);

  const isSearching = query.length >= 1;

  const search = useSearchConnectUsers(
    { q: query },
    { query: { enabled: isSearching, queryKey: getSearchConnectUsersQueryKey({ q: query }) } },
  );
  const friends = useListConnectFriends();
  const requests = useListConnectFriendRequests();

  const sendReq = useSendConnectFriendRequest();
  const acceptReq = useAcceptConnectFriendRequest();
  const removeFriend = useRemoveConnectFriendship();
  const blockUser = useBlockConnectUser();
  const unblockUser = useUnblockConnectUser();

  const incomingCount = requests.data?.incoming.length ?? 0;

  const searchResults = search.data?.users ?? [];
  const friendsList = friends.data?.friends ?? [];

  const openProfile = (id: string) => {
    tapFeedback();
    router.push(`/connect-profile/${id}` as never);
  };

  const onSuccess = (message: string, icon?: React.ComponentProps<typeof Feather>["name"]) => {
    invalidateFriends();
    showToast({ message, icon });
  };

  const handlePrimaryAction = (u: ConnectUserSummary) => {
    tapFeedback();
    const name = displayNameOf(u);
    switch (u.friendshipStatus) {
      case "none":
        sendReq.mutate(
          { userId: u.id },
          { onSuccess: () => onSuccess("Anfrage gesendet.", "user-plus") },
        );
        break;
      case "pending_incoming":
        acceptReq.mutate(
          { userId: u.id },
          { onSuccess: () => onSuccess(`${name} ist jetzt dein Freund.`, "user-check") },
        );
        break;
      case "friends":
        Alert.alert(
          "Freund entfernen",
          `Möchtest du ${name} aus deinen Freunden entfernen?`,
          [
            { text: "Abbrechen", style: "cancel" },
            {
              text: "Entfernen",
              style: "destructive",
              onPress: () =>
                removeFriend.mutate(
                  { userId: u.id },
                  { onSuccess: () => onSuccess("Freund entfernt.", "user-x") },
                ),
            },
          ],
        );
        break;
      case "blocked":
        unblockUser.mutate(
          { userId: u.id },
          { onSuccess: () => onSuccess(`${name} entsperrt.`, "unlock") },
        );
        break;
      default:
        break;
    }
  };

  const handleOverflow = (u: ConnectUserSummary) => {
    tapFeedback();
    const name = displayNameOf(u);
    Alert.alert(name, "Was möchtest du tun?", [
      {
        text: "Freund entfernen",
        style: "destructive",
        onPress: () =>
          removeFriend.mutate(
            { userId: u.id },
            { onSuccess: () => onSuccess("Freund entfernt.", "user-x") },
          ),
      },
      {
        text: "Blockieren",
        style: "destructive",
        onPress: () =>
          blockUser.mutate(
            { userId: u.id },
            { onSuccess: () => onSuccess(`${name} blockiert.`, "slash") },
          ),
      },
      { text: "Abbrechen", style: "cancel" },
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      {/* Navigation bar */}
      <View
        style={[
          styles.navBar,
          { paddingTop: topPad + 8, backgroundColor: c.surface, borderBottomColor: c.border },
        ]}
      >
        <Pressable onPress={() => { tapFeedback(); router.back(); }} hitSlop={8}>
          <Feather name="chevron-left" size={22} color={c.ink} />
        </Pressable>
        <Text style={[styles.navTitle, { color: c.ink }]} numberOfLines={1}>
          Freunde
        </Text>
        <Pressable
          onPress={() => { tapFeedback(); router.push("/connect-requests" as never); }}
          hitSlop={8}
          style={styles.requestsBtn}
        >
          <Text style={[styles.requestsBtnTxt, { color: c.ink }]}>Anfragen</Text>
          {incomingCount > 0 ? (
            <View style={[styles.dot, { backgroundColor: c.ink, borderColor: c.surface }]} />
          ) : null}
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Search field */}
        <View style={styles.searchWrap}>
          <View
            style={[
              styles.searchField,
              { backgroundColor: c.surfaceSunken, borderColor: c.border },
            ]}
          >
            <Feather name="search" size={16} color={c.tertiary} />
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Nach Namen oder @Nutzername suchen"
              placeholderTextColor={c.tertiary}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              style={[styles.searchInput, { color: c.ink }]}
            />
            {text.length > 0 ? (
              <Pressable onPress={() => { tapFeedback(); setText(""); }} hitSlop={8}>
                <Feather name="x" size={16} color={c.tertiary} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {isSearching ? (
          <SearchSection
            isLoading={search.isLoading}
            isError={search.isError}
            onRetry={() => search.refetch()}
            results={searchResults}
            onOpenProfile={openProfile}
            onPrimaryAction={handlePrimaryAction}
          />
        ) : (
          <FriendsSection
            isLoading={friends.isLoading}
            isError={friends.isError}
            onRetry={() => friends.refetch()}
            friends={friendsList}
            onOpenProfile={openProfile}
            onOverflow={handleOverflow}
          />
        )}
      </ScrollView>
    </View>
  );
}

function SearchSection({
  isLoading,
  isError,
  onRetry,
  results,
  onOpenProfile,
  onPrimaryAction,
}: {
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  results: ConnectUserSummary[];
  onOpenProfile: (id: string) => void;
  onPrimaryAction: (u: ConnectUserSummary) => void;
}) {
  const c = useColors();

  if (isLoading) {
    return (
      <View style={styles.centerPad}>
        <ActivityIndicator color={c.tertiary} />
      </View>
    );
  }
  if (isError) {
    return (
      <ErrorState
        message="Suche fehlgeschlagen. Bitte versuche es erneut."
        onRetry={onRetry}
      />
    );
  }
  if (results.length === 0) {
    return (
      <EmptyState
        icon="search"
        title="Keine Ergebnisse"
        message="Zu deiner Suche haben wir niemanden gefunden."
      />
    );
  }

  return (
    <View style={styles.list}>
      <Text style={[styles.sectionLabel, { color: c.tertiary }]}>SUCHERGEBNISSE</Text>
      {results.map((u) => (
        <UserRow
          key={u.id}
          user={u}
          onPress={() => onOpenProfile(u.id)}
          right={<PrimaryAction user={u} onPress={() => onPrimaryAction(u)} />}
        />
      ))}
    </View>
  );
}

function FriendsSection({
  isLoading,
  isError,
  onRetry,
  friends,
  onOpenProfile,
  onOverflow,
}: {
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  friends: ConnectUserSummary[];
  onOpenProfile: (id: string) => void;
  onOverflow: (u: ConnectUserSummary) => void;
}) {
  const c = useColors();

  if (isLoading) {
    return (
      <View style={styles.centerPad}>
        <ActivityIndicator color={c.tertiary} />
      </View>
    );
  }
  if (isError) {
    return (
      <ErrorState
        message="Deine Freunde konnten nicht geladen werden."
        onRetry={onRetry}
      />
    );
  }

  return (
    <View style={styles.list}>
      <Text style={[styles.sectionLabel, { color: c.tertiary }]}>DEINE FREUNDE</Text>
      {friends.length === 0 ? (
        <EmptyState
          icon="users"
          title="Noch keine Freunde"
          message="Suche oben nach Namen oder @Nutzernamen, um dich zu verbinden."
        />
      ) : (
        friends.map((u) => (
          <UserRow
            key={u.id}
            user={u}
            onPress={() => onOpenProfile(u.id)}
            right={
              <Pressable
                onPress={() => onOverflow(u)}
                hitSlop={8}
                style={styles.overflowBtn}
              >
                <Feather name="more-horizontal" size={20} color={c.tertiary} />
              </Pressable>
            }
          />
        ))
      )}
    </View>
  );
}

function PrimaryAction({
  user,
  onPress,
}: {
  user: ConnectUserSummary;
  onPress: () => void;
}) {
  const c = useColors();
  const cfg = useMemo(() => {
    switch (user.friendshipStatus) {
      case "none":
        return { label: "Anfragen", filled: true, disabled: false };
      case "pending_outgoing":
        return { label: "Angefragt", filled: false, disabled: true };
      case "pending_incoming":
        return { label: "Annehmen", filled: true, disabled: false };
      case "friends":
        return { label: "Freunde", filled: false, disabled: false };
      case "blocked":
        return { label: "Entsperren", filled: false, disabled: false };
      default:
        return { label: "Anfragen", filled: true, disabled: false };
    }
  }, [user.friendshipStatus]);

  return (
    <Pressable
      onPress={cfg.disabled ? undefined : onPress}
      disabled={cfg.disabled}
      style={[
        styles.actionBtn,
        cfg.filled
          ? { backgroundColor: c.ink }
          : { backgroundColor: "transparent", borderWidth: StyleSheet.hairlineWidth, borderColor: c.border },
        cfg.disabled && { opacity: 0.5 },
      ]}
    >
      <Text
        style={[
          styles.actionBtnTxt,
          { color: cfg.filled ? "#fff" : c.ink },
        ]}
      >
        {cfg.label}
      </Text>
    </Pressable>
  );
}

function UserRow({
  user,
  onPress,
  right,
}: {
  user: ConnectUserSummary;
  onPress: () => void;
  right?: React.ReactNode;
}) {
  const c = useColors();
  return (
    <View style={[styles.row, { borderBottomColor: c.border }]}>
      <Pressable onPress={onPress} style={styles.rowMain}>
        <View style={[styles.avatar, { backgroundColor: c.surfaceSunken }]}>
          <Text style={[styles.avatarTxt, { color: c.ink }]}>{initialOf(user)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.nameLine}>
            <Text style={[styles.name, { color: c.ink }]} numberOfLines={1}>
              {displayNameOf(user)}
            </Text>
            {user.isVerified ? <VerificationBadge size={14} /> : null}
          </View>
          {user.username ? (
            <Text style={[styles.username, { color: c.tertiary }]} numberOfLines={1}>
              @{user.username}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {right ? <View style={styles.rowRight}>{right}</View> : null}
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
  navTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15, flex: 1, textAlign: "center" },
  requestsBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  requestsBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13.5 },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchWrap: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 },
  searchField: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 14.5, padding: 0 },
  centerPad: { paddingVertical: 44, alignItems: "center", justifyContent: "center" },
  list: { paddingHorizontal: 16, paddingTop: 12 },
  sectionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.1,
    marginBottom: 6,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  rowRight: { flexShrink: 0 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  avatarTxt: { fontFamily: "Inter_700Bold", fontSize: 16 },
  nameLine: { flexDirection: "row", alignItems: "center", gap: 5 },
  name: { fontFamily: "Inter_600SemiBold", fontSize: 14.5, flexShrink: 1 },
  username: { fontFamily: "Inter_400Regular", fontSize: 12.5, marginTop: 1 },
  actionBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 92,
  },
  actionBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  overflowBtn: { padding: 6 },
});
