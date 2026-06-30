/**
 * WatchCheckinBanner — bestätigt einen von der Apple Watch übernommenen
 * Quick Check-in direkt auf dem Today-Screen.
 *
 * Erscheint kurz, nachdem die App einen ausstehenden Watch-Check-in konsumiert
 * hat (context.watchCheckin). Zeigt, dass die Handgelenk-Eingabe heute den
 * Biological Score bewegt hat — inklusive animiertem Score-Delta — und blendet
 * sich nach wenigen Sekunden selbst wieder aus. Streng monochrom.
 */

import { Feather } from "@expo/vector-icons";
import React, { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  useReducedMotion,
} from "react-native-reanimated";

import { tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";

const AUTO_DISMISS_MS = 6000;

export function WatchCheckinBanner() {
  const c = useColors();
  const reduce = useReducedMotion();
  const { watchCheckin, clearWatchCheckin } = useFoodLoop();

  const at = watchCheckin?.at ?? null;
  useEffect(() => {
    if (at == null) return;
    const t = setTimeout(() => clearWatchCheckin(), AUTO_DISMISS_MS);
    return () => clearTimeout(t);
  }, [at, clearWatchCheckin]);

  if (!watchCheckin) return null;

  const delta = watchCheckin.scoreDelta;
  const deltaLabel =
    delta > 0 ? `+${delta}` : delta < 0 ? `${delta}` : "±0";
  const deltaCaption =
    delta > 0
      ? "Dein Biological Score ist gestiegen."
      : delta < 0
        ? "Dein Biological Score hat sich angepasst."
        : "Dein Biological Score ist bestätigt.";

  const entering = reduce
    ? FadeIn.duration(100)
    : FadeInDown.duration(420).easing(Easing.out(Easing.cubic));
  const exiting = reduce ? FadeOut.duration(80) : FadeOut.duration(220);
  const chipEntering = reduce
    ? FadeIn.duration(100)
    : FadeIn.delay(220).duration(360).easing(Easing.out(Easing.cubic));

  return (
    <Animated.View entering={entering} exiting={exiting} style={styles.wrap}>
      <View style={[styles.card, { backgroundColor: c.ink }]}>
        <View style={[styles.iconWrap, { backgroundColor: "rgba(255,255,255,0.12)" }]}>
          <Feather name="watch" size={16} color="#fff" />
        </View>
        <View style={styles.textBlock}>
          <Text style={styles.title} numberOfLines={1}>
            Von deiner Apple Watch aktualisiert
          </Text>
          <Text style={styles.body} numberOfLines={2}>
            {deltaCaption}
          </Text>
        </View>
        <Animated.View
          entering={chipEntering}
          style={[styles.deltaChip, { backgroundColor: "rgba(255,255,255,0.14)" }]}
        >
          <Text style={styles.deltaValue}>{deltaLabel}</Text>
          <Text style={styles.deltaUnit}>Score</Text>
        </Animated.View>
        <Pressable
          onPress={() => {
            tapFeedback();
            clearWatchCheckin();
          }}
          onPressIn={tapFeedback}
          accessibilityRole="button"
          accessibilityLabel="Hinweis schließen"
          hitSlop={10}
          style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.6 }]}
        >
          <Feather name="x" size={15} color="rgba(255,255,255,0.7)" />
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 14,
  },
  card: {
    borderRadius: 16,
    padding: 12,
    paddingRight: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  textBlock: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 13.5,
    color: "#fff",
    letterSpacing: -0.1,
  },
  body: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: "rgba(255,255,255,0.72)",
    lineHeight: 16,
  },
  deltaChip: {
    minWidth: 52,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    alignItems: "center",
  },
  deltaValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    color: "#fff",
    letterSpacing: -0.3,
  },
  deltaUnit: {
    fontFamily: "Inter_500Medium",
    fontSize: 9.5,
    color: "rgba(255,255,255,0.6)",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  closeBtn: {
    padding: 4,
  },
});
