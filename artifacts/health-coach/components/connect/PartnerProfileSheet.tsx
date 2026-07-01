/**
 * PartnerProfileSheet — reusable bottom-sheet Modal showing partner info,
 * upcoming sessions, and linked shop products.
 *
 * Usage:
 *   const [sheetId, setSheetId] = useState<string | null>(null);
 *   <PartnerProfileSheet
 *     visible={sheetId !== null}
 *     partnerId={sheetId}
 *     onClose={() => setSheetId(null)}
 *   />
 */

import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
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
import { demoPartners } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { demoProducts } from "@/lib/demoData";
import { PILLAR_META } from "@/lib/scoreEngine";
import type { PartnerLocation, PillarKey } from "@/lib/types";

interface Props {
  visible: boolean;
  partnerId: string | null;
  onClose: () => void;
  /** Pass live partners to merge with demoPartners (from usePartners hook). */
  extraPartners?: PartnerLocation[];
  /** Pass live catalog products to merge with demoProducts for linked-product display. */
  extraProducts?: import("@/lib/types").Product[];
}

export function PartnerProfileSheet({
  visible,
  partnerId,
  onClose,
  extraPartners,
  extraProducts,
}: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();

  const allPartners = extraPartners
    ? [...demoPartners, ...extraPartners.filter((lp) => !demoPartners.some((d) => d.id === lp.id))]
    : demoPartners;

  // Normalize "live-" prefix: live partners have "live-{uuid}" IDs but shop products
  // store the raw uuid in partnerId. Try both forms bidirectionally.
  const rawPartnerId = partnerId?.replace(/^live-/, "") ?? null;
  const partner = partnerId
    ? allPartners.find(
        (p) => p.id === partnerId || (rawPartnerId && p.id === `live-${rawPartnerId}`),
      )
    : null;
  const allProducts = extraProducts
    ? [...demoProducts, ...extraProducts.filter((ep) => !demoProducts.some((d) => d.id === ep.id))]
    : demoProducts;
  const linkedProducts = partnerId
    ? allProducts.filter(
        (p) =>
          (p.partnerId === partnerId || p.partnerId === rawPartnerId) &&
          p.active !== false &&
          !p.placeholder,
      )
    : [];

  if (!visible || !partner) return null;

  const pillar = partner.pillar as PillarKey;
  const pillarMeta = PILLAR_META[pillar];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: c.surface,
            paddingBottom: Math.max(insets.bottom, 16) + 8,
          },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: c.border }]} />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap: 18, paddingBottom: 4 }}
          bounces={false}
        >
          {/* ── Header ─────────────────────────────────────────────── */}
          <View style={styles.header}>
            <View
              style={[styles.iconWrap, { backgroundColor: c.surfaceSunken }]}
            >
              <Feather name={partner.icon as never} size={22} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: c.ink }]}>{partner.name}</Text>
              <Text style={[styles.headerMeta, { color: c.tertiary }]}>
                {partner.category}
                {partner.distanceKm > 0
                  ? ` · ${partner.distanceKm.toFixed(1)} km`
                  : ""}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12}>
              <Feather name="x" size={20} color={c.tertiary} />
            </Pressable>
          </View>

          {/* ── Chips ──────────────────────────────────────────────── */}
          <View style={styles.chips}>
            <View style={[styles.chip, { backgroundColor: c.surfaceSunken }]}>
              <Feather
                name={pillarMeta.icon as never}
                size={11}
                color={c.secondary}
              />
              <Text style={[styles.chipTxt, { color: c.secondary }]}>
                {pillarMeta.label}
              </Text>
            </View>
            <View style={[styles.chip, { backgroundColor: c.surfaceSunken }]}>
              <Feather name="star" size={11} color={c.secondary} />
              <Text style={[styles.chipTxt, { color: c.secondary }]}>
                {partner.quality.toFixed(1)}
              </Text>
            </View>
            {partner.priceEuro > 0 ? (
              <View
                style={[styles.chip, { backgroundColor: c.surfaceSunken }]}
              >
                <Feather name="tag" size={11} color={c.secondary} />
                <Text style={[styles.chipTxt, { color: c.secondary }]}>
                  ab {partner.priceEuro} €
                </Text>
              </View>
            ) : null}
          </View>

          {/* ── Bio ────────────────────────────────────────────────── */}
          {partner.bio ? (
            <Text style={[styles.bio, { color: c.secondary }]}>
              {partner.bio}
            </Text>
          ) : null}

          {/* ── Sessions ───────────────────────────────────────────── */}
          {partner.sessions.length > 0 ? (
            <View>
              <Text style={[styles.sectionTitle, { color: c.ink }]}>
                Sessions
              </Text>
              <View style={{ gap: 8, marginTop: 8 }}>
                {partner.sessions.slice(0, 3).map((s) => (
                  <Pressable
                    key={s.id}
                    onPress={() => {
                      tapFeedback();
                      onClose();
                      router.push(
                        `/book?partnerId=${partner.id}&sessionId=${s.id}` as never,
                      );
                    }}
                    style={[
                      styles.sessionRow,
                      {
                        backgroundColor: c.background,
                        borderColor: c.border,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.sessionTitle, { color: c.ink }]}>
                        {s.title}
                      </Text>
                      <Text
                        style={[styles.sessionMeta, { color: c.tertiary }]}
                      >
                        {s.durationMin > 0
                          ? `${s.time} · ${s.durationMin} Min · ${s.intensity}`
                          : s.intensity}
                      </Text>
                    </View>
                    <Feather
                      name="chevron-right"
                      size={15}
                      color={c.tertiary}
                    />
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {/* ── Linked products ────────────────────────────────────── */}
          {linkedProducts.length > 0 ? (
            <View>
              <Text style={[styles.sectionTitle, { color: c.ink }]}>
                Produkte
              </Text>
              <View style={{ gap: 8, marginTop: 8 }}>
                {linkedProducts.map((p) => (
                  <View
                    key={p.id}
                    style={[
                      styles.productRow,
                      { backgroundColor: c.background, borderColor: c.border },
                    ]}
                  >
                    <View
                      style={[
                        styles.productIcon,
                        { backgroundColor: c.surfaceSunken },
                      ]}
                    >
                      <Feather
                        name={PILLAR_META[p.pillar].icon as never}
                        size={14}
                        color={c.ink}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[styles.productName, { color: c.ink }]}
                        numberOfLines={1}
                      >
                        {p.name}
                      </Text>
                      <Text
                        style={[styles.productBlurb, { color: c.tertiary }]}
                        numberOfLines={1}
                      >
                        {p.blurb}
                      </Text>
                    </View>
                    <Text style={[styles.productPrice, { color: c.ink }]}>
                      {(p.priceCents / 100).toLocaleString("de-DE", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}{" "}
                      €
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {/* ── CTA ────────────────────────────────────────────────── */}
          <Pressable
            onPress={() => {
              tapFeedback();
              onClose();
              router.push(`/partner/${partner.id}` as never);
            }}
            style={[styles.cta, { backgroundColor: c.ink }]}
          >
            <Text style={styles.ctaTxt}>Zur Partnerseite</Text>
            <Feather name="arrow-right" size={15} color="#fff" />
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.38)",
  },
  sheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    maxHeight: "85%",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: -8 },
    elevation: 16,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 999,
    alignSelf: "center",
    marginBottom: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    letterSpacing: -0.3,
  },
  headerMeta: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    marginTop: 2,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  chipTxt: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    letterSpacing: 0.1,
  },
  bio: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
  },
  sectionTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    letterSpacing: -0.2,
  },
  sessionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sessionTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
  sessionMeta: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    marginTop: 2,
  },
  productRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  productIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  productName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13.5,
  },
  productBlurb: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    marginTop: 1,
  },
  productPrice: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
    borderRadius: 16,
  },
  ctaTxt: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: "#fff",
  },
});
