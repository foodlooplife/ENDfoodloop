import { Feather } from "@expo/vector-icons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";

import { SocialShareCard, SOCIAL_CARD_W, SOCIAL_CARD_H } from "@/components/SocialShareCard";
import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { shareCardText, shareTaglineOptions, type ShareCardPayload } from "@/lib/shareStats";
import type { ConnectPost, ConnectStatItem, UserConnectPost, UserConnectPostType } from "@/lib/types";
import { SharePrivacySheet } from "./SharePrivacySheet";

interface CreateAction {
  id: UserConnectPostType;
  label: string;
  icon: string;
  suggestion?: string;
}

// Scaled-down live preview of the story card shown inside the sheet. Renders a
// second (visible) instance of the same component via transform scale — the
// actual share image is still captured only once from the off-screen host.
const PREVIEW_SCALE = 0.35;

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
  /** When set, "Beitrag erstellen" renders this premium story card and opens the native share sheet. */
  prefilledCard?: ShareCardPayload;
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
  prefilledCard,
}: CreatePostSheetProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [pendingType, setPendingType] = useState<UserConnectPostType | null>(null);
  // When true the pending post uses the prefilled payload; when false (user picked a different type) defaults are used.
  const [usePrefill, setUsePrefill] = useState(false);
  const [capturing, setCapturing] = useState(false);
  // User-editable tagline for the story card. Reset to the card's default
  // whenever the sheet opens or a different card payload comes in.
  const [tagline, setTagline] = useState(prefilledCard?.tagline ?? "");
  const cardRef = useRef<View | null>(null);

  useEffect(() => {
    if (visible) setTagline(prefilledCard?.tagline ?? "");
  }, [visible, prefilledCard]);

  const taglineChips = useMemo(
    () => (prefilledCard ? shareTaglineOptions(prefilledCard) : []),
    [prefilledCard],
  );

  // Card actually rendered in the preview and captured for sharing — the
  // prefilled payload with the user's chosen/typed tagline applied.
  const effectiveCard: ShareCardPayload | undefined = useMemo(() => {
    if (!prefilledCard) return undefined;
    const trimmed = tagline.trim();
    return { ...prefilledCard, tagline: trimmed.length > 0 ? trimmed : prefilledCard.tagline };
  }, [prefilledCard, tagline]);

  const handleAction = (action: CreateAction) => {
    tapFeedback();
    setPendingType(action.id);
    setUsePrefill(false); // user chose a different type — don't carry over prefilled data
    setShowPrivacy(true);
  };

  const handleCommunityShare = () => {
    if (!prefilledType) return;
    tapFeedback();
    setPendingType(prefilledType);
    setUsePrefill(true); // user confirmed the prefilled type — use real data
    setShowPrivacy(true);
  };

  // "Beitrag erstellen": capture the off-screen story card and hand it straight
  // to the native share sheet — no extra dialog in between.
  const handleImageShare = async () => {
    if (!effectiveCard || capturing) return;
    tapFeedback();
    setCapturing(true);
    try {
      if (Platform.OS !== "web" && cardRef.current) {
        const uri = await captureRef(cardRef, { format: "png", quality: 1 });
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(uri, {
            mimeType: "image/png",
            dialogTitle: "Beitrag teilen",
            UTI: "public.png",
          });
          setCapturing(false);
          onClose();
          return;
        }
      }
      // Web / no native sharing available → plain-text share fallback.
      await Share.share({ message: shareCardText(effectiveCard) });
      setCapturing(false);
      onClose();
    } catch {
      setCapturing(false);
      showToast("Teilen abgebrochen.");
    }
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
    // If the user customised the story-card tagline, carry it into the
    // community post's caption: prepended before the prefilled caption, or as
    // the caption itself when none exists. Unchanged tagline keeps old behavior.
    const customTagline =
      usePrefill && prefilledCard && effectiveCard && effectiveCard.tagline !== prefilledCard.tagline
        ? effectiveCard.tagline
        : undefined;
    const baseCaption = usePrefill && prefilledCaption ? prefilledCaption : undefined;
    const caption = customTagline
      ? baseCaption
        ? `${customTagline} — ${baseCaption}`
        : customTagline
      : baseCaption ?? "Mein heutiger Fortschritt — bleib dran!";
    const newPost: UserConnectPost = {
      id: `user-post-${Date.now()}`,
      type: pendingType,
      authorId: "me",
      authorName: displayName,
      authorUsername: displayName.toLowerCase().replace(/\s+/g, "."),
      initial,
      pillar: pillarForType(pendingType),
      caption,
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

  // Cap the sheet so the header (title + X) never slides under the notch /
  // status bar — long content scrolls inside instead.
  const sheetMaxHeight = Math.min(
    screenHeight * 0.88,
    screenHeight - insets.top - 8,
  );

  return (
    <>
      <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: c.surface, paddingBottom: insets.bottom + 16, maxHeight: sheetMaxHeight },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: c.border }]} />
          <View style={[styles.header, { borderBottomColor: c.border }]}>
            <Text style={[styles.headerTitle, { color: c.ink }]}>Beitrag teilen</Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Schließen">
              <Feather name="x" size={20} color={c.secondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} showsVerticalScrollIndicator={false}>
            {/* Live preview of the story card (scaled transform — no second capture). */}
            {isPrefilled && effectiveCard && (
              <View style={styles.previewWrap} pointerEvents="none">
                <View style={[styles.previewFrame, { borderColor: c.border }]}>
                  <View style={styles.previewScaleBox}>
                    <SocialShareCard card={effectiveCard} />
                  </View>
                </View>
                <Text style={[styles.previewLabel, { color: c.tertiary }]}>VORSCHAU</Text>
              </View>
            )}

            {/* Tagline picker: suggested chips + free-text field, updates the preview live. */}
            {isPrefilled && effectiveCard && (
              <View style={styles.taglineSection}>
                <Text style={[styles.sectionLabel, { color: c.tertiary }]}>TAGLINE ANPASSEN</Text>
                <View style={styles.taglineChips}>
                  {taglineChips.map((line) => {
                    const selected = effectiveCard.tagline === line;
                    return (
                      <Pressable
                        key={line}
                        onPress={() => {
                          tapFeedback();
                          setTagline(line);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Tagline wählen: ${line}`}
                        accessibilityState={{ selected }}
                        style={({ pressed }) => [
                          styles.taglineChip,
                          {
                            backgroundColor: selected ? c.ink : c.surface,
                            borderColor: selected ? c.ink : c.borderStrong,
                            opacity: pressed ? 0.85 : 1,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.taglineChipTxt,
                            { color: selected ? c.primaryForeground : c.ink },
                          ]}
                          numberOfLines={1}
                        >
                          {line}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <TextInput
                  value={tagline}
                  onChangeText={setTagline}
                  placeholder="Eigene Tagline schreiben…"
                  placeholderTextColor={c.tertiary}
                  maxLength={60}
                  accessibilityLabel="Eigene Tagline eingeben"
                  style={[
                    styles.taglineInput,
                    {
                      color: c.ink,
                      borderColor: c.border,
                      backgroundColor: c.surfaceSunken,
                      borderRadius: c.radiusSm,
                    },
                  ]}
                />
              </View>
            )}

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
                {prefilledCard ? (
                  <>
                    <Text style={[styles.sectionLabel, { color: c.tertiary }]}>ALS BILD TEILEN</Text>
                    <Pressable
                      onPress={handleImageShare}
                      disabled={capturing}
                      accessibilityRole="button"
                      accessibilityLabel="Beitrag erstellen und teilen"
                      style={({ pressed }) => [
                        styles.primaryBtn,
                        { backgroundColor: c.ink, borderRadius: c.radiusSm, opacity: pressed || capturing ? 0.85 : 1 },
                      ]}
                    >
                      {capturing ? (
                        <ActivityIndicator size="small" color={c.primaryForeground} />
                      ) : (
                        <Feather name="share-2" size={18} color={c.primaryForeground} />
                      )}
                      <Text style={[styles.primaryBtnTxt, { color: c.primaryForeground }]}>
                        {capturing ? "Wird erstellt…" : "Beitrag erstellen"}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={handleCommunityShare}
                      accessibilityRole="button"
                      accessibilityLabel="In der Community teilen"
                      style={({ pressed }) => [
                        styles.secondaryBtn,
                        { borderColor: c.borderStrong, borderRadius: c.radiusSm, opacity: pressed ? 0.8 : 1 },
                      ]}
                    >
                      <Feather name="users" size={16} color={c.ink} />
                      <Text style={[styles.secondaryBtnTxt, { color: c.ink }]}>In der Community teilen</Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <Text style={[styles.sectionLabel, { color: c.tertiary }]}>DATENSCHUTZ WÄHLEN UND TEILEN</Text>
                    <Pressable
                      onPress={handleCommunityShare}
                      style={({ pressed }) => [
                        styles.primaryBtn,
                        { backgroundColor: c.ink, borderRadius: c.radiusSm, opacity: pressed ? 0.85 : 1 },
                      ]}
                    >
                      <Feather name="share-2" size={18} color={c.primaryForeground} />
                      <Text style={[styles.primaryBtnTxt, { color: c.primaryForeground }]}>Beitrag erstellen</Text>
                    </Pressable>
                  </>
                )}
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

        {/* Off-screen story card rendered for view-shot capture. */}
        {effectiveCard && Platform.OS !== "web" ? (
          <View style={styles.captureHost} pointerEvents="none">
            <SocialShareCard ref={cardRef} card={effectiveCard} />
          </View>
        ) : null}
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
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  secondaryBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  actionRow: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderWidth: StyleSheet.hairlineWidth },
  actionIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  actionLabel: { flex: 1, fontFamily: "Inter_600SemiBold", fontSize: 15 },
  privacyNote: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17, textAlign: "center", paddingHorizontal: 12, marginTop: 4 },
  previewWrap: { alignItems: "center", gap: 8 },
  previewFrame: {
    width: SOCIAL_CARD_W * PREVIEW_SCALE,
    height: SOCIAL_CARD_H * PREVIEW_SCALE,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  previewScaleBox: {
    position: "absolute",
    width: SOCIAL_CARD_W,
    height: SOCIAL_CARD_H,
    left: (SOCIAL_CARD_W * PREVIEW_SCALE - SOCIAL_CARD_W) / 2,
    top: (SOCIAL_CARD_H * PREVIEW_SCALE - SOCIAL_CARD_H) / 2,
    transform: [{ scale: PREVIEW_SCALE }],
  },
  previewLabel: { fontFamily: "Inter_600SemiBold", fontSize: 10, letterSpacing: 1.4 },
  taglineSection: { gap: 10 },
  taglineChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  taglineChip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: "100%",
  },
  taglineChipTxt: { fontFamily: "Inter_500Medium", fontSize: 12.5 },
  taglineInput: {
    fontFamily: "Inter_500Medium",
    fontSize: 13.5,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  captureHost: {
    position: "absolute",
    top: 0,
    left: -SOCIAL_CARD_W - 200,
    opacity: 0.011,
  },
});
