import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import type { ConnectStory } from "@/lib/types";

const STORY_TYPE_ICON: Record<ConnectStory["type"], string> = {
  score: "activity",
  workout: "zap",
  meal: "coffee",
  run: "wind",
  recovery: "moon",
  mind: "cloud",
  challenge: "target",
  event: "calendar",
  coach_tip: "message-circle",
};

interface StoriesRowProps {
  stories: ConnectStory[];
  onSeenStory?: (id: string) => void;
}

export function StoriesRow({ stories, onSeenStory }: StoriesRowProps) {
  const c = useColors();
  const [activeStory, setActiveStory] = useState<ConnectStory | null>(null);
  const [seenIds, setSeenIds] = useState<Set<string>>(new Set());

  const openStory = (story: ConnectStory) => {
    tapFeedback();
    setActiveStory(story);
    setSeenIds((prev) => new Set([...prev, story.id]));
    onSeenStory?.(story.id);
  };

  const closeStory = () => setActiveStory(null);

  const navigateToProfile = (story: ConnectStory) => {
    tapFeedback();
    router.push(`/connect-profile/${story.authorId}` as never);
  };

  return (
    <>
      <FlatList
        data={stories}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.row}
        renderItem={({ item }) => {
          const seen = seenIds.has(item.id) || item.seen;
          return (
            <Pressable
              onPress={() => seen ? navigateToProfile(item) : openStory(item)}
              onLongPress={() => openStory(item)}
              delayLongPress={300}
              style={styles.storyItem}
            >
              <View
                style={[
                  styles.ring,
                  {
                    borderColor: seen ? c.border : c.ink,
                    borderWidth: seen ? StyleSheet.hairlineWidth : 2,
                  },
                ]}
              >
                <View style={[styles.avatarCircle, { backgroundColor: seen ? c.surfaceSunken : c.ink }]}>
                  <Feather
                    name={(STORY_TYPE_ICON[item.type] ?? "circle") as never}
                    size={16}
                    color={seen ? c.tertiary : "#fff"}
                  />
                </View>
              </View>
              <Text style={[styles.storyName, { color: c.secondary }]} numberOfLines={1}>
                {item.authorName.split(" ")[0]}
              </Text>
              <Text style={[styles.storyType, { color: c.tertiary }]} numberOfLines={1}>
                {item.typeLabel}
              </Text>
            </Pressable>
          );
        }}
      />
      {activeStory ? (
        <StoryViewer story={activeStory} onClose={closeStory} />
      ) : null}
    </>
  );
}

function StoryViewer({ story, onClose }: { story: ConnectStory; onClose: () => void; }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [slideIdx, setSlideIdx] = useState(0);
  const progressAnim = useSharedValue(0);
  const slides = story.slides;

  const goNext = () => {
    tapFeedback();
    if (slideIdx < slides.length - 1) {
      setSlideIdx((i) => i + 1);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (slideIdx > 0) setSlideIdx((i) => i - 1);
  };

  const slide = slides[slideIdx];

  const progressStyle = useAnimatedStyle(() => {
    const fill = reducedMotion ? (slideIdx + 1) / slides.length : progressAnim.value;
    return { width: `${fill * 100}%` };
  });

  React.useEffect(() => {
    progressAnim.value = 0;
    if (!reducedMotion) {
      progressAnim.value = withTiming((slideIdx + 1) / slides.length, { duration: 300 });
    } else {
      progressAnim.value = (slideIdx + 1) / slides.length;
    }
  }, [slideIdx, slides.length, progressAnim, reducedMotion]);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.viewerBg, { paddingTop: insets.top + 8 }]}>
        {/* Progress bar */}
        <View style={styles.progressRow}>
          {slides.map((sl, i) => (
            <View key={sl.id} style={[styles.progressTrack, { backgroundColor: "rgba(255,255,255,0.3)" }]}>
              {i < slideIdx ? (
                <View style={[styles.progressFill, { width: "100%", backgroundColor: "#fff" }]} />
              ) : i === slideIdx ? (
                <Animated.View style={[styles.progressFill, { backgroundColor: "#fff" }, progressStyle]} />
              ) : null}
            </View>
          ))}
        </View>

        {/* Author row */}
        <View style={styles.viewerAuthorRow}>
          <Pressable
            onPress={() => {
              tapFeedback();
              onClose();
              router.push(`/connect-profile/${story.authorId}` as never);
            }}
            style={styles.viewerAuthorTap}
            hitSlop={4}
          >
            <View style={styles.viewerAvatar}>
              <Text style={styles.viewerAvatarTxt}>{story.initial}</Text>
            </View>
            <View>
              <Text style={styles.viewerAuthorName}>{story.authorName}</Text>
              <Text style={styles.viewerStoryType}>{story.typeLabel} · Profil anzeigen</Text>
            </View>
          </Pressable>
          <Pressable onPress={onClose} hitSlop={12} style={{ marginLeft: "auto" }}>
            <Feather name="x" size={22} color="#fff" />
          </Pressable>
        </View>

        {/* Slide content */}
        <View style={styles.slideContent}>
          <View style={[styles.slideIconWrap, { backgroundColor: "rgba(255,255,255,0.15)" }]}>
            <Feather name={(STORY_TYPE_ICON[story.type] ?? "circle") as never} size={28} color="#fff" />
          </View>
          {slide?.stat ? (
            <Text style={styles.slideStat}>{slide.stat}</Text>
          ) : null}
          <Text style={styles.slideHeadline}>{slide?.headline}</Text>
          <Text style={styles.slideSubtext}>{slide?.subtext}</Text>
        </View>

        {/* Tap zones */}
        <View style={styles.tapZones} pointerEvents="box-none">
          <TouchableWithoutFeedback onPress={goPrev}>
            <View style={styles.tapLeft} />
          </TouchableWithoutFeedback>
          <TouchableWithoutFeedback onPress={goNext}>
            <View style={styles.tapRight} />
          </TouchableWithoutFeedback>
        </View>

        {/* Swipe down hint */}
        <Pressable onPress={onClose} style={styles.swipeHint}>
          <Feather name="chevron-down" size={20} color="rgba(255,255,255,0.7)" />
          <Text style={styles.swipeHintTxt}>Wischen zum Schließen</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 20, gap: 14, paddingVertical: 4 },
  storyItem: { alignItems: "center", width: 64 },
  ring: { width: 60, height: 60, borderRadius: 30, padding: 3, alignItems: "center", justifyContent: "center" },
  avatarCircle: { width: 50, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center" },
  storyName: { fontFamily: "Inter_500Medium", fontSize: 11, marginTop: 5, textAlign: "center", width: 64 },
  storyType: { fontFamily: "Inter_400Regular", fontSize: 10, textAlign: "center", width: 64, marginTop: 1 },

  viewerBg: { flex: 1, backgroundColor: "#1D1D1F" },
  progressRow: { flexDirection: "row", gap: 4, paddingHorizontal: 16, marginBottom: 12 },
  progressTrack: { flex: 1, height: 3, borderRadius: 1.5, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 1.5 },
  viewerAuthorRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16 },
  viewerAuthorTap: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  viewerAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  viewerAvatarTxt: { fontFamily: "Inter_700Bold", fontSize: 14, color: "#fff" },
  viewerAuthorName: { fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" },
  viewerStoryType: { fontFamily: "Inter_400Regular", fontSize: 11, color: "rgba(255,255,255,0.7)" },

  slideContent: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  slideIconWrap: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", marginBottom: 24 },
  slideStat: { fontFamily: "Inter_700Bold", fontSize: 42, color: "#fff", letterSpacing: -1, textAlign: "center", marginBottom: 8 },
  slideHeadline: { fontFamily: "Inter_700Bold", fontSize: 26, color: "#fff", letterSpacing: -0.4, textAlign: "center", marginBottom: 10 },
  slideSubtext: { fontFamily: "Inter_400Regular", fontSize: 16, color: "rgba(255,255,255,0.75)", textAlign: "center", lineHeight: 23 },

  tapZones: { ...StyleSheet.absoluteFillObject, flexDirection: "row" },
  tapLeft: { flex: 1 },
  tapRight: { flex: 1 },

  swipeHint: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 20 },
  swipeHintTxt: { fontFamily: "Inter_400Regular", fontSize: 12, color: "rgba(255,255,255,0.5)" },
});
