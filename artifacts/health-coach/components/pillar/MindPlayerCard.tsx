import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { tapFeedback } from "@/components/ui";
import { MIND_ACCENT } from "@/constants/mindAccent";

// ============================================================
// "Currently Playing" style compact player card — 1:1 the second reference
// screenshot's composition (cover art, title, mm:ss progress bar, round
// play/pause). Purely a presentational shell over an existing/suggested
// Mind protocol; starting it opens the real ProtocolPlayer session so the
// completion effect still flows through completeProtocol as before. Mind-only,
// sanctioned pastel exception (see constants/mindAccent.ts).
// ============================================================

function fmtClock(totalSec: number) {
  const s = Math.max(0, Math.round(totalSec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

export function MindPlayerCard({
  title,
  subtitle,
  elapsedSec,
  totalSec,
  playing,
  onPressPlay,
}: {
  title: string;
  subtitle: string;
  /** Elapsed seconds into the session; 0 when not yet started. */
  elapsedSec: number;
  totalSec: number;
  playing: boolean;
  onPressPlay: () => void;
}) {
  const pct = totalSec > 0 ? Math.max(0, Math.min(1, elapsedSec / totalSec)) : 0;

  return (
    <View style={[styles.card, { backgroundColor: MIND_ACCENT.surface, borderColor: MIND_ACCENT.border }]}>
      <View style={styles.row}>
        <LinearGradient colors={MIND_ACCENT.coverGradient} style={styles.cover} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrow, { color: MIND_ACCENT.tertiary }]}>CURRENTLY PLAYING</Text>
          <Text style={[styles.title, { color: MIND_ACCENT.ink }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[styles.subtitle, { color: MIND_ACCENT.secondary }]} numberOfLines={1}>
            {subtitle}
          </Text>

          <View style={styles.progressRow}>
            <Text style={[styles.clock, { color: MIND_ACCENT.tertiary }]}>{fmtClock(elapsedSec)}</Text>
            <View style={[styles.track, { backgroundColor: MIND_ACCENT.progressTrack }]}>
              <LinearGradient
                colors={MIND_ACCENT.buttonGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[styles.fill, { width: `${pct * 100}%` }]}
              />
            </View>
            <Text style={[styles.clock, { color: MIND_ACCENT.tertiary }]}>{fmtClock(totalSec)}</Text>
          </View>
        </View>
      </View>

      <Pressable
        onPress={() => {
          tapFeedback();
          onPressPlay();
        }}
        accessibilityRole="button"
        accessibilityLabel={playing ? "Pausieren" : "Sitzung starten"}
        style={({ pressed }) => [styles.playBtnWrap, { opacity: pressed ? 0.85 : 1 }]}
      >
        <LinearGradient colors={MIND_ACCENT.buttonGradient} style={styles.playBtn}>
          <Feather name={playing ? "pause" : "play"} size={18} color="#fff" />
        </LinearGradient>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    flex: 1,
  },
  cover: {
    width: 56,
    height: 56,
    borderRadius: 16,
  },
  eyebrow: {
    fontFamily: "Inter_700Bold",
    fontSize: 9,
    letterSpacing: 1.2,
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    marginTop: 2,
  },
  subtitle: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    marginTop: 1,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  clock: {
    fontFamily: "Inter_500Medium",
    fontSize: 10,
    fontVariant: ["tabular-nums"],
  },
  track: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
  },
  fill: {
    height: 4,
    borderRadius: 2,
  },
  playBtnWrap: {
    borderRadius: 999,
  },
  playBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
});
