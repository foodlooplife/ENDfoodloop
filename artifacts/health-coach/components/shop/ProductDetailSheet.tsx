// FoodLoop – Product detail half-modal sheet.
// Opens as a slide-up bottom sheet over the shop, presenting the product's
// mechanism, dosage/timing, FAQ accordion, and a primary CTA.
// Strictly monochrome, Reanimated, reduced-motion aware.

import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  SlideInDown,
  SlideOutDown,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback, withAlpha } from "@/components/ui";
import { showToast } from "@/components/StatusToast";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";
import { Product, PillarKey, EvidenceTier } from "@/lib/types";
import { EvidenceBadge, PillarChip, MetaTag, formatEuro } from "./parts";

interface LinkedArticle {
  id: string;
  title: string;
  category: string;
  readingTimeMin?: number | null;
}

interface ProductDetailSheetProps {
  product: Product | null;
  visible: boolean;
  inCart: boolean;
  isPurchased: boolean;
  onClose: () => void;
  onAddToCart: () => void;
  onActivate: () => void;
  onRequest?: () => void;
  pillarScoreBefore?: number;
  relatedArticles?: LinkedArticle[];
}

const EVIDENCE_LABEL: Record<EvidenceTier, string> = {
  1: "Starke Evidenz",
  2: "Solide Evidenz",
  3: "Moderate Evidenz",
  4: "Aufkommende Evidenz",
};

function ScoreImpactBar({
  pillar,
  score,
}: {
  pillar: PillarKey;
  score: number;
}) {
  const c = useColors();
  const pillarMeta = PILLAR_META[pillar];
  const afterScore = Math.min(100, score + 5);
  const barW = "100%";
  return (
    <View
      style={[
        imp.wrap,
        { backgroundColor: c.surfaceSunken, borderColor: c.border },
      ]}
    >
      <View style={imp.row}>
        <Feather name={pillarMeta.icon as any} size={13} color={c.secondary} />
        <Text style={[imp.label, { color: c.secondary }]}>
          {pillarMeta.label}-Potenzial
        </Text>
        <Text style={[imp.delta, { color: c.ink }]}>
          +{afterScore - score} Pkt. möglich
        </Text>
      </View>
      <View style={imp.track}>
        <View style={[imp.fill, { width: `${score}%`, backgroundColor: c.g5 }]} />
        <View
          style={[
            imp.fill,
            {
              position: "absolute",
              left: `${score}%`,
              width: `${afterScore - score}%`,
              backgroundColor: c.ink,
              borderRadius: 4,
            },
          ]}
        />
      </View>
      <View style={imp.bottomRow}>
        <Text style={[imp.scoreLabel, { color: c.tertiary }]}>
          Jetzt: {Math.round(score)}
        </Text>
        <Text style={[imp.scoreLabel, { color: c.secondary }]}>
          Ziel: {Math.round(afterScore)}+
        </Text>
      </View>
    </View>
  );
}

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        setOpen((v) => !v);
      }}
      style={[faq.wrap, { borderColor: c.border }]}
    >
      <View style={faq.row}>
        <Text style={[faq.question, { color: c.ink }]} numberOfLines={open ? undefined : 2}>
          {q}
        </Text>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={15} color={c.tertiary} />
      </View>
      {open ? (
        <Text style={[faq.answer, { color: c.secondary }]}>{a}</Text>
      ) : null}
    </Pressable>
  );
}

export function ProductDetailSheet({
  product: p,
  visible,
  inCart,
  isPurchased,
  onClose,
  onAddToCart,
  onActivate,
  onRequest,
  pillarScoreBefore = 62,
  relatedArticles = [],
}: ProductDetailSheetProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const { addGutHealthSourceFromProduct } = useFoodLoop();

  if (!p) return null;

  const isGutProduct = p.triggerTags.includes("gut_health");
  const handleAddToGutTracking = () => {
    tapFeedback();
    const added = addGutHealthSourceFromProduct(p);
    showToast({
      message: added
        ? "Zu deinem Darmgesundheits-Tracking hinzugefügt"
        : "Bereits in deinem Darmgesundheits-Tracking",
    });
  };

  const pillarMeta = PILLAR_META[p.pillar];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable
        style={[sh.backdrop, { backgroundColor: withAlpha(c.ink, 0.35) }]}
        onPress={onClose}
      />
      <Animated.View
        entering={reduce ? undefined : SlideInDown.duration(320).easing(Easing.out(Easing.cubic))}
        exiting={reduce ? undefined : SlideOutDown.duration(240).easing(Easing.in(Easing.cubic))}
        style={[
          sh.sheet,
          { backgroundColor: c.background, paddingBottom: insets.bottom + 16 },
        ]}
      >
        {/* Drag handle */}
        <View style={[sh.handle, { backgroundColor: c.g5 }]} />

        <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
          {/* Header */}
          <View style={sh.header}>
            <View style={[sh.iconWrap, { backgroundColor: c.surfaceSunken }]}>
              <Feather name={pillarMeta.icon as any} size={28} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[sh.brand, { color: c.tertiary }]}>{p.brand}</Text>
              <Text style={[sh.name, { color: c.ink }]}>{p.name}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12} onPressIn={tapFeedback}>
              <Feather name="x" size={20} color={c.secondary} />
            </Pressable>
          </View>

          {/* Tags row */}
          <View style={sh.tagRow}>
            <PillarChip pillar={p.pillar} />
            <EvidenceBadge tier={p.evidenceTier} />
            {p.dosageLabel ? (
              <MetaTag icon="layers" label={p.dosageLabel} />
            ) : null}
            {p.takingTime ? (
              <MetaTag icon="clock" label={p.takingTime} />
            ) : null}
          </View>

          {/* Score impact */}
          <View style={{ paddingHorizontal: 20, marginTop: 16 }}>
            <ScoreImpactBar pillar={p.pillar} score={pillarScoreBefore} />
          </View>

          {/* Mechanism */}
          {p.mechanism && p.mechanism.length > 0 ? (
            <View style={[sh.section, { borderColor: c.border }]}>
              <Text style={[sh.sectionTitle, { color: c.ink }]}>
                Wie es wirkt
              </Text>
              {p.mechanism.map((step, i) => (
                <View key={i} style={sh.mechRow}>
                  <View style={[sh.mechNum, { backgroundColor: c.ink }]}>
                    <Text style={sh.mechNumTxt}>{i + 1}</Text>
                  </View>
                  <Text style={[sh.mechTxt, { color: c.secondary }]}>{step}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {/* Usage & timing */}
          <View style={[sh.section, { borderColor: c.border }]}>
            <Text style={[sh.sectionTitle, { color: c.ink }]}>
              Einnahme & Timing
            </Text>
            <View style={[sh.usageBox, { backgroundColor: c.surfaceSunken }]}>
              <Feather name="info" size={14} color={c.secondary} style={{ marginTop: 2 }} />
              <Text style={[sh.usageTxt, { color: c.secondary }]}>
                {p.usageInstructions}
              </Text>
            </View>
            {p.safetyNotes ? (
              <View style={[sh.safetyBox, { borderColor: c.border }]}>
                <Feather name="alert-circle" size={13} color={c.tertiary} style={{ marginTop: 2 }} />
                <Text style={[sh.safetyTxt, { color: c.tertiary }]}>{p.safetyNotes}</Text>
              </View>
            ) : null}
          </View>

          {/* Personal reason */}
          <View style={[sh.section, { borderColor: c.border }]}>
            <Text style={[sh.sectionTitle, { color: c.ink }]}>Warum für dich?</Text>
            <Text style={[sh.reasonTxt, { color: c.secondary }]}>{p.reason}</Text>
          </View>

          {/* Wissenschaft dahinter */}
          {relatedArticles.length > 0 && (
            <View style={[sh.section, { borderColor: c.border }]}>
              <Text style={[sh.sectionTitle, { color: c.ink }]}>Wissenschaft dahinter</Text>
              <View style={{ gap: 8 }}>
                {relatedArticles.map((a) => (
                  <Pressable
                    key={a.id}
                    onPress={() => {
                      tapFeedback();
                      onClose();
                      router.push(`/article/${a.id}` as any);
                    }}
                    style={({ pressed }) => ({
                      opacity: pressed ? 0.85 : 1,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      padding: 12,
                      borderRadius: c.radius - 2,
                      backgroundColor: c.surfaceSunken,
                    })}
                  >
                    <Feather name="book-open" size={15} color={c.secondary} style={{ flexShrink: 0 }} />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontFamily: "Inter_500Medium",
                          fontSize: 13,
                          color: c.ink,
                          lineHeight: 18,
                        }}
                        numberOfLines={2}
                      >
                        {a.title}
                      </Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
                        {a.category}
                        {a.readingTimeMin ? ` · ${a.readingTimeMin} Min` : ""}
                      </Text>
                    </View>
                    <Feather name="chevron-right" size={14} color={c.tertiary} />
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          {/* FAQ */}
          {p.faqItems && p.faqItems.length > 0 ? (
            <View style={[sh.section, { borderColor: c.border }]}>
              <Text style={[sh.sectionTitle, { color: c.ink }]}>Häufige Fragen</Text>
              {p.faqItems.map((item, i) => (
                <FaqItem key={i} q={item.question} a={item.answer} />
              ))}
            </View>
          ) : null}

          {/* Observe */}
          <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
            <View
              style={[sh.observeBox, { backgroundColor: c.surfaceSunken }]}
            >
              <Feather name="eye" size={13} color={c.tertiary} />
              <Text style={[sh.observeTxt, { color: c.tertiary }]}>
                Beobachte: {p.observe}
              </Text>
            </View>
          </View>
        </ScrollView>

        {/* CTA row */}
        <View
          style={[
            sh.ctaRow,
            { borderTopColor: c.border, backgroundColor: c.background },
          ]}
        >
          <View style={sh.priceCol}>
            <Text style={[sh.priceLabel, { color: c.tertiary }]}>Preis</Text>
            <Text style={[sh.price, { color: c.ink }]}>
              {formatEuro(p.priceCents)}
            </Text>
          </View>
          {isPurchased ? (
            <View
              style={[sh.purchasedChip, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}
            >
              <Feather name="check-circle" size={15} color={c.secondary} />
              <Text style={[sh.purchasedTxt, { color: c.secondary }]}>Im Plan aktiv</Text>
            </View>
          ) : inCart ? (
            <Pressable
              onPress={onActivate}
              onPressIn={tapFeedback}
              style={[sh.ctaBtn, { backgroundColor: c.ink }]}
            >
              <Feather name="check" size={16} color="#fff" />
              <Text style={sh.ctaBtnTxt}>Demo: In Plan aufnehmen</Text>
            </Pressable>
          ) : (
            <>
              <Pressable
                onPress={onAddToCart}
                onPressIn={tapFeedback}
                style={[sh.ctaBtn, { backgroundColor: c.ink }]}
              >
                <Feather name="plus" size={16} color="#fff" />
                <Text style={sh.ctaBtnTxt}>In den Plan aufnehmen</Text>
              </Pressable>
              {onRequest ? (
                <Pressable
                  onPress={() => { tapFeedback(); onRequest(); onClose(); }}
                  style={[sh.ctaBtn, { backgroundColor: "transparent", borderWidth: StyleSheet.hairlineWidth }]}
                >
                  <Feather name="bell" size={16} color={c.ink} />
                  <Text style={[sh.ctaBtnTxt, { color: c.ink }]}>Produkt anfragen</Text>
                </Pressable>
              ) : null}
            </>
          )}
          {isGutProduct ? (
            <Pressable
              onPress={handleAddToGutTracking}
              accessibilityRole="button"
              accessibilityLabel="Zum Darmgesundheitstracking hinzufügen"
              style={[sh.ctaBtn, { backgroundColor: "transparent", borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong }]}
            >
              <Feather name="activity" size={16} color={c.ink} />
              <Text style={[sh.ctaBtnTxt, { color: c.ink }]}>Zum Darmgesundheitstracking hinzufügen</Text>
            </Pressable>
          ) : null}
        </View>
      </Animated.View>
    </Modal>
  );
}

const sh = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  sheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    maxHeight: "90%",
    overflow: "hidden",
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginTop: 10,
    marginBottom: 4,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 4,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: { fontFamily: "Inter_500Medium", fontSize: 11.5, letterSpacing: 0.4 },
  name: { fontFamily: "Inter_700Bold", fontSize: 18, letterSpacing: -0.3, marginTop: 2 },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 20,
    marginTop: 10,
  },
  section: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    marginTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sectionTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    letterSpacing: 0.2,
    marginBottom: 10,
  },
  mechRow: { flexDirection: "row", gap: 10, alignItems: "flex-start", marginBottom: 10 },
  mechNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    marginTop: 1,
  },
  mechNumTxt: { fontFamily: "Inter_700Bold", fontSize: 11, color: "#fff" },
  mechTxt: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 13.5, lineHeight: 20 },
  usageBox: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    borderRadius: 12,
  },
  usageTxt: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19 },
  safetyBox: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  safetyTxt: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17 },
  reasonTxt: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 21 },
  observeBox: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  observeTxt: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17 },
  ctaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  priceCol: { gap: 2 },
  priceLabel: { fontFamily: "Inter_400Regular", fontSize: 11 },
  price: { fontFamily: "Inter_700Bold", fontSize: 18, letterSpacing: -0.3 },
  ctaBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
  },
  ctaBtnTxt: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: "#fff",
    letterSpacing: -0.1,
  },
  purchasedChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  purchasedTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
});

const imp = StyleSheet.create({
  wrap: {
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  label: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 12 },
  delta: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
  track: {
    height: 6,
    borderRadius: 4,
    overflow: "hidden",
    position: "relative",
  },
  fill: { height: "100%", borderRadius: 4, position: "absolute", left: 0 },
  bottomRow: { flexDirection: "row", justifyContent: "space-between" },
  scoreLabel: { fontFamily: "Inter_400Regular", fontSize: 11 },
});

const faq = StyleSheet.create({
  wrap: {
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  question: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 13.5, lineHeight: 20 },
  answer: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
});
