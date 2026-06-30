import { Feather } from "@expo/vector-icons";
import * as Sharing from "expo-sharing";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useRef, useState } from "react";
import {
  Dimensions,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { captureRef } from "react-native-view-shot";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import {
  useServerWrapped,
  type ServerWrapped,
} from "@/hooks/useServerWrapped";
import type { WrappedCard, WrappedPeriodKind } from "@workspace/wrapped";

type FeatherName = React.ComponentProps<typeof Feather>["name"];

function kindFromPeriodKey(key: string): WrappedPeriodKind {
  return /^\d{4}-\d{2}$/.test(key) ? "month" : "year";
}

/** A single fullscreen colored story card. */
function StoryCard({
  card,
  name,
  index,
  total,
  topPad,
  bottomPad,
}: {
  card: WrappedCard;
  name: string;
  index: number;
  total: number;
  topPad: number;
  bottomPad: number;
}) {
  return (
    <View style={[styles.card, { backgroundColor: card.accent }]}>
      {/* subtle top→bottom scrim for legibility */}
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: withAlpha("#000000", 0.12) },
        ]}
      />
      <View
        style={{
          flex: 1,
          paddingTop: topPad + 56,
          paddingBottom: bottomPad + 96,
          paddingHorizontal: 28,
          justifyContent: "space-between",
        }}
      >
        <View>
          <Text style={styles.eyebrow}>{card.eyebrow.toUpperCase()}</Text>
        </View>

        <View style={{ gap: 14 }}>
          <View style={styles.cardIcon}>
            <Feather name={card.icon as FeatherName} size={26} color="#fff" />
          </View>
          <Text style={styles.cardValue}>{card.value}</Text>
          <Text style={styles.cardTitle}>{card.title}</Text>
          <Text style={styles.cardCaption}>{card.caption}</Text>
        </View>

        <Text style={styles.cardFooter}>
          {name} · FoodLoop Wrapped · {index + 1}/{total}
        </Text>
      </View>
    </View>
  );
}

export default function WrappedScreen() {
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const params = useLocalSearchParams<{ kind?: string; period?: string }>();

  const explicitPeriod =
    typeof params.period === "string" && params.period.length
      ? params.period
      : undefined;
  const initialKind: WrappedPeriodKind = explicitPeriod
    ? kindFromPeriodKey(explicitPeriod)
    : params.kind === "month"
      ? "month"
      : "year";

  const [kind, setKind] = useState<WrappedPeriodKind>(initialKind);
  const [idx, setIdx] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const captureArea = useRef<View>(null);

  const wrapped: ServerWrapped = useServerWrapped(kind, explicitPeriod);
  const cards = wrapped.data.cards;
  const safeIdx = Math.min(idx, Math.max(0, cards.length - 1));
  const card = cards[safeIdx];

  const topPad = Platform.OS === "web" ? 16 : insets.top;
  const bottomPad = Platform.OS === "web" ? 28 : insets.bottom;
  const isLast = safeIdx === cards.length - 1;

  const go = (dir: 1 | -1) => {
    tapFeedback();
    setIdx((i) => Math.max(0, Math.min(cards.length - 1, i + dir)));
  };

  const switchKind = (next: WrappedPeriodKind) => {
    if (next === kind) return;
    tapFeedback();
    setKind(next);
    setIdx(0);
  };

  const handleShare = async () => {
    tapFeedback();
    try {
      if (Platform.OS !== "web" && captureArea.current) {
        const uri = await captureRef(captureArea, {
          format: "png",
          quality: 1,
        });
        const canShareImage = await Sharing.isAvailableAsync();
        if (canShareImage) {
          await Sharing.shareAsync(uri, {
            mimeType: "image/png",
            dialogTitle: "FoodLoop Wrapped teilen",
            UTI: "public.png",
          });
          return;
        }
      }
      await Share.share({ message: wrapped.data.shareText });
    } catch {
      setToast("Teilen abgebrochen.");
      setTimeout(() => setToast(null), 2500);
    }
  };

  if (!card) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: c.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text
          style={{
            fontFamily: "Inter_500Medium",
            fontSize: 14,
            color: c.secondary,
          }}
        >
          Wrapped wird vorbereitet …
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      {/* Captured story surface */}
      <View ref={captureArea} collapsable={false} style={{ flex: 1 }}>
        <StoryCard
          card={card}
          name={wrapped.data.name}
          index={safeIdx}
          total={cards.length}
          topPad={topPad}
          bottomPad={bottomPad}
        />
      </View>

      {/* Progress segments */}
      <View
        style={[
          styles.progressRow,
          { top: topPad + 12, paddingHorizontal: 16 },
        ]}
        pointerEvents="none"
      >
        {cards.map((cc, i) => (
          <View
            key={cc.id}
            style={[
              styles.progressSeg,
              {
                backgroundColor:
                  i <= safeIdx
                    ? "#fff"
                    : withAlpha("#FFFFFF", 0.35),
              },
            ]}
          />
        ))}
      </View>

      {/* Top bar: close + period toggle (toggle hidden for deep-linked period) */}
      <View style={[styles.topBar, { top: topPad + 22 }]}>
        <Pressable
          onPress={() => {
            tapFeedback();
            router.back();
          }}
          hitSlop={12}
          style={styles.iconBtn}
        >
          <Feather name="x" size={20} color="#fff" />
        </Pressable>

        {!explicitPeriod ? (
          <View style={styles.toggle}>
            {(
              [
                { key: "month" as const, label: "Monat" },
                { key: "year" as const, label: "Jahr" },
              ]
            ).map((opt) => {
              const active = kind === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => switchKind(opt.key)}
                  style={[
                    styles.toggleBtn,
                    active && { backgroundColor: withAlpha("#FFFFFF", 0.95) },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: "Inter_600SemiBold",
                      fontSize: 12,
                      color: active ? "#111" : "#fff",
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Text style={styles.periodPill}>{wrapped.data.periodLabel}</Text>
        )}
      </View>

      {/* Tap zones for navigation */}
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <View style={{ flex: 1, flexDirection: "row" }}>
          <Pressable
            style={{ width: "32%" }}
            onPress={() => go(-1)}
            disabled={safeIdx === 0}
          />
          <Pressable
            style={{ flex: 1 }}
            onPress={() => (isLast ? handleShare() : go(1))}
          />
        </View>
      </View>

      {/* Bottom action bar */}
      <View
        style={[styles.bottomBar, { paddingBottom: bottomPad + 14 }]}
        pointerEvents="box-none"
      >
        {toast ? (
          <View style={styles.toast}>
            <Feather name="info" size={14} color="#fff" />
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        ) : null}

        <View style={{ flexDirection: "row", gap: 10 }}>
          {card.deepLink ? (
            <Pressable
              onPress={() => {
                tapFeedback();
                router.push(card.deepLink as never);
              }}
              style={[styles.actionBtn, styles.actionGhost]}
            >
              <Feather name="arrow-up-right" size={16} color="#fff" />
              <Text style={styles.actionGhostText}>Mehr ansehen</Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={handleShare}
            style={[styles.actionBtn, styles.actionSolid]}
          >
            <Feather name="share-2" size={16} color="#111" />
            <Text style={styles.actionSolidText}>Teilen</Text>
          </Pressable>
        </View>

        {reduce ? null : (
          <Text style={styles.hint}>
            Tippe rechts zum Weiterblättern · links zurück
          </Text>
        )}
      </View>
    </View>
  );
}

const { width } = Dimensions.get("window");

const styles = StyleSheet.create({
  card: { flex: 1, width },
  eyebrow: {
    fontFamily: "Inter_700Bold",
    fontSize: 12,
    letterSpacing: 1.6,
    color: withAlpha("#FFFFFF", 0.85),
  },
  cardIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: withAlpha("#FFFFFF", 0.18),
  },
  cardValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 56,
    lineHeight: 60,
    letterSpacing: -1.5,
    color: "#fff",
  },
  cardTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 26,
    letterSpacing: -0.5,
    color: "#fff",
  },
  cardCaption: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    lineHeight: 22,
    color: withAlpha("#FFFFFF", 0.9),
  },
  cardFooter: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: withAlpha("#FFFFFF", 0.8),
  },
  progressRow: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    gap: 4,
  },
  progressSeg: { flex: 1, height: 3, borderRadius: 2 },
  topBar: {
    position: "absolute",
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: withAlpha("#000000", 0.22),
  },
  toggle: {
    flexDirection: "row",
    gap: 4,
    backgroundColor: withAlpha("#000000", 0.22),
    borderRadius: 999,
    padding: 3,
  },
  toggleBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  periodPill: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: "#fff",
  },
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    gap: 10,
    alignItems: "center",
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 999,
  },
  actionSolid: { flex: 1, backgroundColor: "#fff" },
  actionSolidText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: "#111",
  },
  actionGhost: {
    flex: 1,
    backgroundColor: withAlpha("#FFFFFF", 0.18),
    borderWidth: 1,
    borderColor: withAlpha("#FFFFFF", 0.4),
  },
  actionGhostText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: "#fff",
  },
  hint: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: withAlpha("#FFFFFF", 0.7),
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: withAlpha("#000000", 0.5),
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
  },
  toastText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "#fff",
  },
});
