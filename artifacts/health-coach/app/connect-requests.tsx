import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  useAcceptConnectFriendRequest,
  useListConnectFriendRequests,
  useRemoveConnectFriendship,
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

export default function ConnectRequestsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const { invalidateFriends } = useConnectInvalidate();

  const requests = useListConnectFriendRequests();
  const acceptReq = useAcceptConnectFriendRequest();
  const removeFriend = useRemoveConnectFriendship();

  const incoming = requests.data?.incoming ?? [];
  const outgoing = requests.data?.outgoing ?? [];

  const openProfile = (id: string) => {
    tapFeedback();
    router.push(`/connect-profile/${id}` as never);
  };

  const onSuccess = (message: string, icon?: React.ComponentProps<typeof Feather>["name"]) => {
    invalidateFriends();
    showToast({ message, icon });
  };

  const handleAccept = (u: ConnectUserSummary) => {
    tapFeedback();
    acceptReq.mutate(
      { userId: u.id },
      { onSuccess: () => onSuccess(`${displayNameOf(u)} ist jetzt dein Freund.`, "user-check") },
    );
  };

  const handleDecline = (u: ConnectUserSummary) => {
    tapFeedback();
    removeFriend.mutate(
      { userId: u.id },
      { onSuccess: () => onSuccess("Anfrage abgelehnt.", "user-x") },
    );
  };

  const handleWithdraw = (u: ConnectUserSummary) => {
    tapFeedback();
    removeFriend.mutate(
      { userId: u.id },
      { onSuccess: () => onSuccess("Anfrage zurückgezogen.", "user-x") },
    );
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
          Anfragen
        </Text>
        <View style={{ width: 22 }} />
      </View>

      {requests.isLoading ? (
        <View style={styles.centerPad}>
          <ActivityIndicator color={c.tertiary} />
        </View>
      ) : requests.isError ? (
        <ErrorState
          message="Anfragen konnten nicht geladen werden."
          onRetry={() => requests.refetch()}
        />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Erhalten */}
          <View style={styles.list}>
            <Text style={[styles.sectionLabel, { color: c.tertiary }]}>ERHALTEN</Text>
            {incoming.length === 0 ? (
              <EmptyState
                icon="inbox"
                title="Keine Anfragen"
                message="Du hast aktuell keine offenen Freundschaftsanfragen."
                compact
              />
            ) : (
              incoming.map((u) => (
                <UserRow
                  key={u.id}
                  user={u}
                  onPress={() => openProfile(u.id)}
                  right={
                    <View style={styles.actions}>
                      <Pressable
                        onPress={() => handleAccept(u)}
                        style={({ pressed }) => [styles.actionBtn, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
                      >
                        <Text style={[styles.actionBtnTxt, { color: "#fff" }]}>Annehmen</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => handleDecline(u)}
                        style={({ pressed }) => [
                          styles.actionBtn,
                          { borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, opacity: pressed ? 0.6 : 1 },
                        ]}
                      >
                        <Text style={[styles.actionBtnTxt, { color: c.ink }]}>Ablehnen</Text>
                      </Pressable>
                    </View>
                  }
                />
              ))
            )}
          </View>

          {/* Gesendet */}
          <View style={[styles.list, { marginTop: 20 }]}>
            <Text style={[styles.sectionLabel, { color: c.tertiary }]}>GESENDET</Text>
            {outgoing.length === 0 ? (
              <EmptyState
                icon="send"
                title="Nichts gesendet"
                message="Du hast keine ausstehenden gesendeten Anfragen."
                compact
              />
            ) : (
              outgoing.map((u) => (
                <UserRow
                  key={u.id}
                  user={u}
                  onPress={() => openProfile(u.id)}
                  right={
                    <View style={styles.actions}>
                      <View
                        style={[
                          styles.pendingPill,
                          { backgroundColor: c.surfaceSunken },
                        ]}
                      >
                        <Text style={[styles.pendingTxt, { color: c.secondary }]}>Angefragt</Text>
                      </View>
                      <Pressable
                        onPress={() => handleWithdraw(u)}
                        style={({ pressed }) => [
                          styles.actionBtn,
                          { borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, opacity: pressed ? 0.6 : 1 },
                        ]}
                      >
                        <Text style={[styles.actionBtnTxt, { color: c.ink }]}>Zurückziehen</Text>
                      </Pressable>
                    </View>
                  }
                />
              ))
            )}
          </View>
        </ScrollView>
      )}
    </View>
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
  centerPad: { paddingVertical: 44, alignItems: "center", justifyContent: "center" },
  list: { paddingHorizontal: 16, paddingTop: 14 },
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
  actions: { flexDirection: "row", alignItems: "center", gap: 8 },
  actionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  actionBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 12.5 },
  pendingPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  pendingTxt: { fontFamily: "Inter_500Medium", fontSize: 12 },
});
