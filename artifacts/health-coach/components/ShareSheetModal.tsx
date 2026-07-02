import React, { useCallback, useRef, useState } from "react";
import { Modal, Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SocialShareCard, SocialShareCardPreview, SOCIAL_CARD_W } from "@/components/SocialShareCard";
import { useColors } from "@/hooks/useColors";
import { captureAndShare } from "@/lib/shareCapture";
import { shareCardText } from "@/lib/shareStats";
import type { ShareCardPayload } from "@/lib/shareStats";

/**
 * Single shared share-sheet modal: scaled 9:16 story-card preview, off-screen
 * full-size capture host (react-native-view-shot + expo-sharing) and a
 * text-only fallback via the native Share API (`shareCardText`).
 *
 * The capture-&-share pipeline itself lives in `lib/shareCapture.ts`
 * (shared with Wrapped and the Connect post composer) — change it there.
 */
export function ShareSheetModal({
  visible,
  onClose,
  card,
  title,
}: {
  visible: boolean;
  onClose: () => void;
  card: ShareCardPayload;
  title: string;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const cardRef = useRef<View | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const doShare = useCallback(async () => {
    try {
      const outcome = await captureAndShare(cardRef, { title, fallbackText: shareCardText(card) });
      if (outcome === "copied") {
        setToast("In Zwischenablage kopiert");
        setTimeout(() => {
          setToast(null);
          onClose();
        }, 1600);
        return;
      }
      onClose();
    } catch {
      setToast("Teilen abgebrochen.");
      setTimeout(() => {
        setToast(null);
        onClose();
      }, 1600);
    }
  }, [card, title, onClose]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" }}
        onPress={onClose}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={{
            backgroundColor: c.background,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            padding: 24,
            paddingBottom: insets.bottom + 24,
            alignItems: "center",
            gap: 20,
          }}
        >
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.border }} />
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3 }}>
            {title}
          </Text>

          {/* Scaled preview — the full-size card below is what gets captured */}
          <SocialShareCardPreview card={card} width={210} />

          {toast ? (
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary }}>
              {toast}
            </Text>
          ) : null}

          <Pressable
            onPress={doShare}
            style={({ pressed }) => ({
              backgroundColor: c.ink,
              borderRadius: 999,
              paddingVertical: 14,
              paddingHorizontal: 48,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>
              Teilen
            </Text>
          </Pressable>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>
              Abbrechen
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>

      {/* Off-screen full-size story card rendered for view-shot capture. */}
      {Platform.OS !== "web" ? (
        <View
          style={{ position: "absolute", top: 0, left: -SOCIAL_CARD_W - 200, opacity: 0.011 }}
          pointerEvents="none"
        >
          <SocialShareCard ref={cardRef} card={card} />
        </View>
      ) : null}
    </Modal>
  );
}
