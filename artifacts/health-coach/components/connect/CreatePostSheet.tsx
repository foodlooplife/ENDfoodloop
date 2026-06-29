import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import {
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
import type { ConnectPost, ConnectStatItem, UserConnectPost, UserConnectPostType } from "@/lib/types";
import { SharePrivacySheet } from "./SharePrivacySheet";

interface CreateAction {
  id: UserConnectPostType;
  label: string;
  icon: string;
  suggestion?: string;
}

const CREATE_ACTIONS: CreateAction[] = [
  { id: "workout", label: "Workout teilen", icon: "zap" },
  { id: "run", label: "Lauf teilen", icon: "wind" },
  { id: "meal", label: "Mahlzeit teilen", icon: "coffee" },
  { id: "biological_score", label: "Score-Update", icon: "activity" },
  { id: "recovery", label: "Recovery-Moment", icon: "moon" },
  { id: "mind", label: "Mind-Session", icon: "cloud" },
  { id: "challenge", label: "Challenge-Update", icon: "target" },
  { id: "progress", label: "Fortschritt teilen", icon: "trending-up" },
];

interface CreatePostSheetProps {
  visible: boolean;
  onClose: () => void;
  onCreatePost: (post: ConnectPost) => void;
  displayName: string;
  contextSuggestion?: string;
  showToast: (msg: string) => void;
  /** Pre-select a post type and skip the action picker. Only user-creatable types (not partner_post or event). */
  prefilledType?: UserConnectPostType;
  /** Stats to embed in the post (from real pillar data). */
  prefilledStats?: ConnectStatItem[];
  /** Caption hint pre-filled in the post. */
  prefilledCaption?: string;
}

export function CreatePostSheet({
  visible,
  onClose,
  onCreatePost,
  displayName,
  contextSuggestion,
  showToast,
  prefilledType,
  prefilledStats,
  prefilledCaption,
}: CreatePostSheetProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [pendingType, setPendingType] = useState<UserConnectPostType | null>(null);
  // When true the pending post uses the prefilled payload; when false (user picked a different type) defaults are used.
  const [usePrefill, setUsePrefill] = useState(false);

  const handleAction = (action: CreateAction) => {
    tapFeedback();
    setPendingType(action.id);
    setUsePrefill(false); // user chose a different type — don't carry over prefilled data
    setShowPrivacy(true);
  };

  const handleDirectShare = () => {
    if (!prefilledType) return;
    tapFeedback();
    setPendingType(prefilledType);
    setUsePrefill(true); // user confirmed the prefilled type — use real data
    setShowPrivacy(true);
  };

  const pillarForType = (type: UserConnectPostType): UserConnectPost["pillar"] => {
    if (type === "recovery" || type === "sleep") return "recover";
    if (type === "run" || type === "workout" || type === "gym_session") return "move";
    if (type === "meal" || type === "recipe") return "fuel";
    if (type === "mind") return "mind";
    return "recover";
  };

  const handleConfirmPost = (level: any) => {
    if (!pendingType) return;
    const initial = displayName.charAt(0).toUpperCase() || "A";
    const newPost: UserConnectPost = {
      id: `user-post-${Date.now()}`,
      type: pendingType,
      authorId: "me",
      authorName: displayName,
      authorUsername: displayName.toLowerCase().replace(/\s+/g, "."),
      initial,
      pillar: pillarForType(pendingType),
      caption: usePrefill && prefilledCaption ? prefilledCaption : "Mein heutiger Fortschritt — bleib dran!",
      stats: usePrefill && prefilledStats ? prefilledStats : [],
      privacy: level,
      likeCount: 0,
      commentCount: 0,
      saveCount: 0,
      timeAgo: "gerade eben",
      createdAt: Date.now(),
      isDemo: false,
    };
    onCreatePost(newPost);
    showToast("Beitrag veröffentlicht!");
    setPendingType(null);
    onClose();
  };

  const isPrefilled = !!prefilledType;

  return (
    <>
      <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: insets.bottom + 16 }]}>
          <View style={[styles.handle, { backgroundColor: c.border }]} />
          <View style={[styles.header, { borderBottomColor: c.border }]}>
            <Text style={[styles.headerTitle, { color: c.ink }]}>Beitrag teilen</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Feather name="x" size={20} color={c.secondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} showsVerticalScrollIndicator={false}>
            {/* Context suggestion */}
            {contextSuggestion && (
              <View style={[styles.suggestionCard, { backgroundColor: c.surfaceSunken, borderRadius: c.radiusSm }]}>
                <Feather name="zap" size={14} color={c.ink} />
                <Text style={[styles.suggestionTxt, { color: c.ink }]}>{contextSuggestion}</Text>
              </View>
            )}

            {/* Pre-filled stats preview */}
            {isPrefilled && prefilledStats && prefilledStats.length > 0 && (
              <View style={[styles.statsCard, { backgroundColor: c.surfaceSunken, borderColor: c.border, borderRadius: c.radiusSm }]}>
                <Text style={[styles.statsTitle, { color: c.tertiary }]}>DEINE ECHTEN DATEN</Text>
                <View style={styles.statsGrid}>
                  {prefilledStats.map((s, i) => (
                    <View key={i} style={styles.statItem}>
                      <Feather name={s.icon as never} size={13} color={c.secondary} />
                      <Text style={[styles.statValue, { color: c.ink }]}>{s.value}</Text>
                      <Text style={[styles.statLabel, { color: c.tertiary }]}>{s.label}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {isPrefilled ? (
              /* Quick-share path: single CTA when type is pre-selected */
              <>
                <Text style={[styles.sectionLabel, { color: c.tertiary }]}>DATENSCHUTZ WÄHLEN UND TEILEN</Text>
                <Pressable
                  onPress={handleDirectShare}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    { backgroundColor: c.ink, borderRadius: c.radiusSm, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Feather name="share-2" size={18} color={c.primaryForeground} />
                  <Text style={[styles.primaryBtnTxt, { color: c.primaryForeground }]}>Beitrag erstellen</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    tapFeedback();
                    setPendingType(null);
                  }}
                  style={{ alignItems: "center", paddingVertical: 6 }}
                >
                  <Text style={[styles.privacyNote, { color: c.tertiary }]}>
                    Anderen Typ wählen ↓
                  </Text>
                </Pressable>
                <Text style={[styles.sectionLabel, { color: c.tertiary, marginTop: 4 }]}>ODER ANDEREN TYP WÄHLEN</Text>
                {CREATE_ACTIONS.map((action) => (
                  <Pressable
                    key={action.id}
                    onPress={() => handleAction(action)}
                    style={({ pressed }) => [
                      styles.actionRow,
                      { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusSm, opacity: pressed ? 0.9 : 1 },
                    ]}
                  >
                    <View style={[styles.actionIcon, { backgroundColor: c.surfaceSunken }]}>
                      <Feather name={action.icon as never} size={18} color={c.ink} />
                    </View>
                    <Text style={[styles.actionLabel, { color: c.ink }]}>{action.label}</Text>
                    <Feather name="chevron-right" size={18} color={c.tertiary} />
                  </Pressable>
                ))}
              </>
            ) : (
              /* Generic path: show the action picker */
              <>
                <Text style={[styles.sectionLabel, { color: c.tertiary }]}>WAS MÖCHTEST DU TEILEN?</Text>
                {CREATE_ACTIONS.map((action) => (
                  <Pressable
                    key={action.id}
                    onPress={() => handleAction(action)}
                    style={({ pressed }) => [
                      styles.actionRow,
                      { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusSm, opacity: pressed ? 0.9 : 1 },
                    ]}
                  >
                    <View style={[styles.actionIcon, { backgroundColor: c.surfaceSunken }]}>
                      <Feather name={action.icon as never} size={18} color={c.ink} />
                    </View>
                    <Text style={[styles.actionLabel, { color: c.ink }]}>{action.label}</Text>
                    <Feather name="chevron-right" size={18} color={c.tertiary} />
                  </Pressable>
                ))}
              </>
            )}

            <Text style={[styles.privacyNote, { color: c.tertiary }]}>
              Bevor dein Beitrag veröffentlicht wird, kannst du einstellen, welche Daten du teilst.
            </Text>
          </ScrollView>
        </View>
      </Modal>

      <SharePrivacySheet
        visible={showPrivacy}
        onClose={() => setShowPrivacy(false)}
        onConfirm={handleConfirmPost}
        showLocationToggles={pendingType === "run"}
      />
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: "center", marginTop: 10 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  suggestionCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  suggestionTxt: { fontFamily: "Inter_500Medium", fontSize: 13.5, flex: 1, lineHeight: 19 },
  statsCard: { borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  statsTitle: { fontFamily: "Inter_600SemiBold", fontSize: 10, letterSpacing: 1 },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  statItem: { alignItems: "center", gap: 3, minWidth: 70 },
  statValue: { fontFamily: "Inter_700Bold", fontSize: 14, letterSpacing: -0.2 },
  statLabel: { fontFamily: "Inter_400Regular", fontSize: 10.5, textAlign: "center" },
  sectionLabel: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.1 },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 16,
    paddingHorizontal: 20,
  },
  primaryBtnTxt: { fontFamily: "Inter_700Bold", fontSize: 15 },
  actionRow: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderWidth: StyleSheet.hairlineWidth },
  actionIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  actionLabel: { flex: 1, fontFamily: "Inter_600SemiBold", fontSize: 15 },
  privacyNote: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17, textAlign: "center", paddingHorizontal: 12, marginTop: 4 },
});
