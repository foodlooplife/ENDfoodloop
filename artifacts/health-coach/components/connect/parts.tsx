import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback } from "@/components/ui";
import { CONNECT_ACCENT } from "@/constants/connectAccent";
import { useColors } from "@/hooks/useColors";
import { partnerImage } from "@/lib/partnerImages";
import type { LoopFactor, PartnerLocation, ScoreResult } from "@/lib/types";
import {
  loopReasonShort,
  partnerMatches,
  sessionDateLabel,
} from "@/lib/loopMatch";

type C = ReturnType<typeof useColors>;

/* ---------------- Section label (uppercase gray header) ---------------- */
export function SectionLabel({
  label,
  action,
  onAction,
}: {
  label: string;
  action?: string;
  onAction?: () => void;
}) {
  const c = useColors();
  return (
    <View style={styles.sectionRow}>
      <Text style={[styles.sectionLabel, { color: c.tertiary }]}>{label}</Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={[styles.sectionAction, { color: c.ink }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ---------------- Monochrome status chip (no hue, never red) ----------- */
export function StatusChip({
  label,
  status,
  dark = false,
}: {
  label: string;
  status: "positive" | "neutral";
  dark?: boolean;
}) {
  const c = useColors();
  let bg: string;
  let fg: string;
  if (dark) {
    bg = status === "positive" ? "#fff" : "rgba(255,255,255,0.16)";
    fg = status === "positive" ? "#000" : "#fff";
  } else {
    bg = status === "positive" ? c.ink : c.surfaceSunken;
    fg = status === "positive" ? "#fff" : c.secondary;
  }
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <Text style={[styles.chipTxt, { color: fg }]}>{label}</Text>
    </View>
  );
}

/* ---------------- Loop-Match factor list (3 data points) -------------- */
export function LoopFactorList({
  factors,
  dark = false,
}: {
  factors: LoopFactor[];
  dark?: boolean;
}) {
  const c = useColors();
  const line = dark ? "rgba(255,255,255,0.14)" : c.border;
  const titleCol = dark ? "#fff" : c.ink;
  const detailCol = dark ? "rgba(255,255,255,0.7)" : c.secondary;
  const iconCol = dark ? "#fff" : c.ink;
  return (
    <View>
      {factors.map((f, i) => (
        <View
          key={f.id}
          style={[
            styles.factorRow,
            i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: line },
          ]}
        >
          <View style={styles.factorHead}>
            <Feather name={f.icon as any} size={15} color={iconCol} />
            <Text style={[styles.factorTitle, { color: titleCol }]} numberOfLines={1}>
              {f.title}
            </Text>
            <StatusChip label={f.statusLabel} status={f.status} dark={dark} />
          </View>
          <Text style={[styles.factorDetail, { color: detailCol }]}>{f.detail}</Text>
        </View>
      ))}
    </View>
  );
}

/* ---------------- Partner list card ----------------------------------- */
export function PartnerCard({
  partner,
  score,
  onPress,
}: {
  partner: PartnerLocation;
  score: ScoreResult;
  onPress?: () => void;
}) {
  const matches = partnerMatches(partner, score);
  const next = partner.sessions[0];
  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        if (onPress) { onPress(); } else { router.push(`/partner/${partner.id}` as never); }
      }}
      style={({ pressed }) => [styles.partnerCard, { opacity: pressed ? 0.97 : 1 }]}
    >
      <Image source={partnerImage(partner)} style={styles.partnerImg} />
      <LinearGradient
        colors={["rgba(0,0,0,0.05)", "rgba(0,0,0,0.66)"]}
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.partnerTopLeft}>
        <View style={styles.partnerRatingBadge}>
          <Feather name="star" size={10} color="#fff" />
          <Text style={styles.partnerRatingTxt}>{partner.quality.toFixed(1)}</Text>
        </View>
        <View style={styles.partnerCatPill}>
          <Text style={styles.partnerCatTxt}>{partner.category}</Text>
        </View>
      </View>
      {matches ? (
        <View style={styles.partnerMatchPill}>
          <Feather name="zap" size={11} color="#fff" />
          <Text style={styles.partnerMatchTxt}>Match</Text>
        </View>
      ) : null}

      <View style={styles.partnerBottom}>
        <View style={styles.partnerLocRow}>
          <Feather name="map-pin" size={11} color="rgba(255,255,255,0.85)" />
          <Text style={styles.partnerLocTxt} numberOfLines={1}>
            {partner.city} · {partner.distanceKm.toFixed(1)} km
          </Text>
        </View>
        <Text style={styles.partnerName} numberOfLines={1}>
          {partner.name}
        </Text>
        <View style={styles.partnerCtaRow}>
          <Text style={styles.partnerPrice}>
            {partner.priceEuro === 0 ? "Gratis" : `€${partner.priceEuro}`}
          </Text>
          {next ? (
            <Text style={styles.partnerSlot} numberOfLines={1}>
              {sessionDateLabel(next.dayOffset)} {next.time}
            </Text>
          ) : null}
          <View style={{ flex: 1 }} />
          <View style={styles.partnerMoreBtn}>
            <Feather name="arrow-right" size={15} color={CONNECT_ACCENT.sageDeep} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

/* ---------------- Loop-Match hero ("Heute für dich") ------------------ */
export function LoopMatchHero({
  partner,
  score,
  factors,
  expanded,
  onToggle,
  onPress,
}: {
  partner: PartnerLocation;
  score: ScoreResult;
  factors: LoopFactor[];
  expanded: boolean;
  onToggle: () => void;
  onPress?: () => void;
}) {
  const c = useColors();
  const next = partner.sessions[0];
  return (
    <View style={[styles.hero, { backgroundColor: c.ink, borderRadius: c.radiusLg }]}>
      <View style={styles.heroEyebrowRow}>
        <Feather name="zap" size={13} color="#fff" />
        <Text style={styles.heroEyebrow}>
          HEUTE FÜR DICH · {partner.category.toUpperCase()}-MATCH
        </Text>
      </View>

      <Text style={styles.heroName}>{partner.name}</Text>
      <Text style={styles.heroReason}>{loopReasonShort(partner, score)}</Text>

      <View style={styles.heroMetaRow}>
        {next ? (
          <Text style={styles.heroMeta}>
            {sessionDateLabel(next.dayOffset)} · {next.time} · {next.durationMin} Min
          </Text>
        ) : null}
        <Text style={styles.heroMeta}>
          {partner.priceEuro === 0 ? "Gratis" : `€${partner.priceEuro}`}
        </Text>
      </View>

      <Pressable
        onPress={() => {
          tapFeedback();
          if (onPress) { onPress(); } else { router.push(`/partner/${partner.id}` as never); }
        }}
        style={styles.heroCta}
      >
        <Text style={styles.heroCtaTxt}>Ansehen</Text>
        <Feather name="arrow-right" size={16} color="#000" />
      </Pressable>

      <Pressable onPress={onToggle} style={styles.warumRow} hitSlop={6}>
        <Text style={styles.warumTxt}>Warum?</Text>
        <Feather name={expanded ? "chevron-up" : "chevron-down"} size={16} color="rgba(255,255,255,0.8)" />
      </Pressable>

      {expanded ? (
        <View style={styles.heroExpanded}>
          <Text style={styles.heroExpandedLabel}>WARUM DIESE EMPFEHLUNG</Text>
          <LoopFactorList factors={factors} dark />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sectionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
  },
  sectionAction: { fontFamily: "Inter_600SemiBold", fontSize: 13 },

  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  chipTxt: { fontFamily: "Inter_600SemiBold", fontSize: 11 },

  factorRow: { paddingVertical: 12 },
  factorHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  factorTitle: { flex: 1, fontFamily: "Inter_600SemiBold", fontSize: 13.5 },
  factorDetail: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 6,
    marginLeft: 23,
  },

  partnerCard: {
    height: 200,
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: "#ECECEE",
  },
  partnerImg: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%" },
  partnerTopLeft: {
    position: "absolute",
    top: 12,
    left: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  partnerRatingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#1D1D1F",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
  },
  partnerRatingTxt: { fontFamily: "Inter_700Bold", fontSize: 10.5, color: "#fff" },
  partnerCatPill: {
    backgroundColor: "rgba(255,255,255,0.92)",
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  partnerCatTxt: { fontFamily: "Inter_600SemiBold", fontSize: 11, color: "#1D1D1F" },
  partnerMatchPill: {
    position: "absolute",
    top: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: CONNECT_ACCENT.sage,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  partnerMatchTxt: { fontFamily: "Inter_600SemiBold", fontSize: 11, color: "#fff" },
  partnerBottom: { position: "absolute", left: 16, right: 16, bottom: 14 },
  partnerLocRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  partnerLocTxt: { fontFamily: "Inter_500Medium", fontSize: 11.5, color: "rgba(255,255,255,0.85)" },
  partnerName: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: "#fff",
    letterSpacing: -0.3,
    marginTop: 4,
  },
  partnerCtaRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 },
  partnerSlot: { fontFamily: "Inter_500Medium", fontSize: 12, color: "rgba(255,255,255,0.8)" },
  partnerPrice: { fontFamily: "Inter_700Bold", fontSize: 15, color: "#fff" },
  partnerMoreBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },

  hero: { padding: 20 },
  heroEyebrowRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  heroEyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.1,
    color: "rgba(255,255,255,0.85)",
  },
  heroName: {
    fontFamily: "Inter_700Bold",
    fontSize: 24,
    color: "#fff",
    letterSpacing: -0.4,
    marginTop: 12,
  },
  heroReason: {
    fontFamily: "Inter_400Regular",
    fontSize: 14.5,
    lineHeight: 21,
    color: "rgba(255,255,255,0.82)",
    marginTop: 6,
  },
  heroMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 16,
  },
  heroMeta: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: "rgba(255,255,255,0.7)",
  },
  heroCta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#fff",
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 16,
  },
  heroCtaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#000" },
  warumRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    marginTop: 14,
  },
  warumTxt: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: "rgba(255,255,255,0.8)",
  },
  heroExpanded: {
    marginTop: 14,
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.14)",
  },
  heroExpandedLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10.5,
    letterSpacing: 1.1,
    color: "rgba(255,255,255,0.5)",
    marginTop: 12,
    marginBottom: 2,
  },
});
