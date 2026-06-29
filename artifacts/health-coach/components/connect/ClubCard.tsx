import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import type { Club, ConnectPost } from "@/lib/types";
import { PostCard } from "./PostCard";
import type { ConnectStore } from "@/hooks/useConnectStore";

interface ClubCardProps {
  club: Club;
  joined: boolean;
  onToggleJoin: () => void;
  allPosts: ConnectPost[];
  store: ConnectStore;
  displayName: string;
  showToast: (msg: string) => void;
}

export function ClubCard({ club, joined, onToggleJoin, allPosts, store, displayName, showToast }: ClubCardProps) {
  const c = useColors();
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => { tapFeedback(); setExpanded(true); }}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg, opacity: pressed ? 0.97 : 1 },
        ]}
      >
        <View style={styles.cardHead}>
          <View style={[styles.iconWrap, { backgroundColor: joined ? c.ink : c.surfaceSunken }]}>
            <Feather name={club.icon as never} size={18} color={joined ? "#fff" : c.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.clubName, { color: c.ink }]} numberOfLines={1}>
              {club.name}
            </Text>
            <Text style={[styles.clubMeta, { color: c.tertiary }]} numberOfLines={1}>
              {club.category} · {club.memberCount.toLocaleString("de-DE")} Mitglieder
            </Text>
          </View>
          <View style={[styles.joinPill, { backgroundColor: joined ? c.ink : c.surfaceSunken }]}>
            <Text style={[styles.joinPillTxt, { color: joined ? "#fff" : c.secondary }]}>
              {joined ? "Dabei" : "Beitreten"}
            </Text>
          </View>
        </View>
        <Text style={[styles.clubDesc, { color: c.secondary }]} numberOfLines={2}>
          {club.description}
        </Text>
        <View style={[styles.clubFooter, { borderTopColor: c.border }]}>
          <Feather name="clock" size={12} color={c.tertiary} />
          <Text style={[styles.clubFooterTxt, { color: c.tertiary }]}>{club.schedule}</Text>
          <Feather name="map-pin" size={12} color={c.tertiary} style={{ marginLeft: 10 }} />
          <Text style={[styles.clubFooterTxt, { color: c.tertiary }]} numberOfLines={1}>{club.location}</Text>
        </View>
      </Pressable>

      {expanded && (
        <ClubDetailModal
          club={club}
          joined={joined}
          onToggleJoin={() => { onToggleJoin(); }}
          onClose={() => setExpanded(false)}
          posts={allPosts.filter((p) => p.clubId === club.id)}
          store={store}
          displayName={displayName}
          showToast={showToast}
        />
      )}
    </>
  );
}

function ClubDetailModal({
  club,
  joined,
  onToggleJoin,
  onClose,
  posts,
  store,
  displayName,
  showToast,
}: {
  club: Club;
  joined: boolean;
  onToggleJoin: () => void;
  onClose: () => void;
  posts: ConnectPost[];
  store: ConnectStore;
  displayName: string;
  showToast: (msg: string) => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
        <View style={[styles.modalSheet, { backgroundColor: c.background }]}>
          {/* Header */}
          <View style={[styles.modalHeader, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
            <Pressable onPress={onClose} hitSlop={8}>
              <Feather name="chevron-left" size={22} color={c.ink} />
            </Pressable>
            <Text style={[styles.modalTitle, { color: c.ink }]} numberOfLines={1}>{club.name}</Text>
            <View style={{ width: 22 }} />
          </View>

          <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40, gap: 0 }} showsVerticalScrollIndicator={false}>
            {/* Club hero */}
            <View style={[styles.clubHero, { backgroundColor: c.ink }]}>
              <View style={styles.clubHeroIconWrap}>
                <Feather name={club.icon as never} size={28} color="#fff" />
              </View>
              <Text style={styles.clubHeroName}>{club.name}</Text>
              <Text style={styles.clubHeroMeta}>{club.category} · {club.memberCount.toLocaleString("de-DE")} Mitglieder</Text>
              <Text style={styles.clubHeroDesc}>{club.description}</Text>
              <View style={styles.clubHeroMetas}>
                <View style={styles.clubHeroMetaItem}>
                  <Feather name="clock" size={12} color="rgba(255,255,255,0.7)" />
                  <Text style={styles.clubHeroMetaTxt}>{club.schedule}</Text>
                </View>
                <View style={styles.clubHeroMetaItem}>
                  <Feather name="map-pin" size={12} color="rgba(255,255,255,0.7)" />
                  <Text style={styles.clubHeroMetaTxt}>{club.location}</Text>
                </View>
              </View>
              <Pressable
                onPress={() => { tapFeedback(); onToggleJoin(); }}
                style={[styles.joinBtn, { backgroundColor: joined ? "rgba(255,255,255,0.2)" : "#fff" }]}
              >
                <Text style={[styles.joinBtnTxt, { color: joined ? "#fff" : "#000" }]}>
                  {joined ? "Club verlassen" : "Club beitreten"}
                </Text>
              </Pressable>
            </View>

            {/* Club feed */}
            <View style={{ padding: 20, gap: 14 }}>
              <Text style={[styles.sectionLabel, { color: c.tertiary }]}>CLUB-FEED</Text>
              {posts.length === 0 ? (
                <View style={[styles.emptyFeed, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
                  <Feather name="inbox" size={22} color={c.tertiary} />
                  <Text style={[styles.emptyFeedTxt, { color: c.tertiary }]}>Noch keine Beiträge in diesem Club.</Text>
                </View>
              ) : (
                posts.map((p) => (
                  <PostCard key={p.id} post={p} store={store} displayName={displayName} showToast={showToast} />
                ))
              )}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, borderWidth: StyleSheet.hairlineWidth, gap: 10 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconWrap: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  clubName: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  clubMeta: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 2 },
  joinPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  joinPillTxt: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
  clubDesc: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 18 },
  clubFooter: { flexDirection: "row", alignItems: "center", gap: 5, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  clubFooterTxt: { fontFamily: "Inter_400Regular", fontSize: 12 },

  modalContainer: { flex: 1 },
  modalSheet: { flex: 1 },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  modalTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16, flex: 1, textAlign: "center" },

  clubHero: { padding: 24, alignItems: "flex-start" },
  clubHeroIconWrap: { width: 56, height: 56, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center", marginBottom: 16 },
  clubHeroName: { fontFamily: "Inter_700Bold", fontSize: 22, color: "#fff", letterSpacing: -0.3, marginBottom: 4 },
  clubHeroMeta: { fontFamily: "Inter_400Regular", fontSize: 13, color: "rgba(255,255,255,0.7)", marginBottom: 12 },
  clubHeroDesc: { fontFamily: "Inter_400Regular", fontSize: 14, color: "rgba(255,255,255,0.82)", lineHeight: 21, marginBottom: 14 },
  clubHeroMetas: { gap: 6, marginBottom: 18 },
  clubHeroMetaItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  clubHeroMetaTxt: { fontFamily: "Inter_400Regular", fontSize: 12.5, color: "rgba(255,255,255,0.7)" },
  joinBtn: { paddingVertical: 12, paddingHorizontal: 24, borderRadius: 14, alignSelf: "stretch", alignItems: "center" },
  joinBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 15 },

  sectionLabel: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.1 },
  emptyFeed: { padding: 24, alignItems: "center", gap: 8, borderWidth: StyleSheet.hairlineWidth },
  emptyFeedTxt: { fontFamily: "Inter_400Regular", fontSize: 13, textAlign: "center" },
});
