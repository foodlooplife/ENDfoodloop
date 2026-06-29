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
import type { ConnectPost, ConnectPostType } from "@/lib/types";
import { SharePrivacySheet } from "./SharePrivacySheet";

interface CreateAction {
  id: ConnectPostType;
  label: string;
  icon: string;
  suggestion?: string; // context-aware pre-fill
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
  contextSuggestion?: string; // e.g. "Du hast heute ein Workout abgeschlossen."
  showToast: (msg: string) => void;
}

export function CreatePostSheet({
  visible,
  onClose,
  onCreatePost,
  displayName,
  contextSuggestion,
  showToast,
}: CreatePostSheetProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [pendingType, setPendingType] = useState<ConnectPostType | null>(null);

  const handleAction = (action: CreateAction) => {
    tapFeedback();
    setPendingType(action.id);
    setShowPrivacy(true);
  };

  const handleConfirmPost = (level: any) => {
    if (!pendingType) return;
    const initial = displayName.charAt(0).toUpperCase() || "A";
    const newPost: ConnectPost = {
      id: `user-post-${Date.now()}`,
      type: pendingType,
      authorId: "me",
      authorName: displayName,
      authorUsername: displayName.toLowerCase().replace(/\s+/g, "."),
      initial,
      pillar: pendingType === "recovery" || pendingType === "sleep" ? "recover"
        : pendingType === "run" || pendingType === "workout" || pendingType === "gym_session" ? "move"
        : pendingType === "meal" || pendingType === "recipe" ? "fuel"
        : pendingType === "mind" ? "mind"
        : "recover",
      caption: "Mein heutiger Fortschritt — bleib dran!",
      stats: [],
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

  return (
    <>
      <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: insets.bottom + 16 }]}>
          <View style={[styles.handle, { backgroundColor: c.border }]} />
          <View style={[styles.header, { borderBottomColor: c.border }]}>
            <Text style={[styles.headerTitle, { color: c.ink }]}>Neuer Beitrag</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Feather name="x" size={20} color={c.secondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} showsVerticalScrollIndicator={false}>
            {/* Context-aware suggestion */}
            {contextSuggestion && (
              <View style={[styles.suggestionCard, { backgroundColor: c.surfaceSunken, borderRadius: c.radiusSm }]}>
                <Feather name="zap" size={14} color={c.ink} />
                <Text style={[styles.suggestionTxt, { color: c.ink }]}>{contextSuggestion}</Text>
              </View>
            )}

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
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  headerTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  suggestionCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  suggestionTxt: { fontFamily: "Inter_500Medium", fontSize: 13.5, flex: 1, lineHeight: 19 },
  sectionLabel: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.1 },
  actionRow: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderWidth: StyleSheet.hairlineWidth },
  actionIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  actionLabel: { flex: 1, fontFamily: "Inter_600SemiBold", fontSize: 15 },
  privacyNote: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17, textAlign: "center", paddingHorizontal: 12, marginTop: 4 },
});
