import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { useSocialProofCount } from "@/hooks/useSocialProofCount";
import { PILLAR_META } from "@/lib/scoreEngine";
import {
  EvidenceTier,
  PillarKey,
  Product,
  ProductRecommendation,
} from "@/lib/types";

export function formatEuro(cents: number): string {
  return `${(cents / 100).toLocaleString("de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

const EVIDENCE_LABEL: Record<EvidenceTier, string> = {
  1: "Evidenz stark",
  2: "Evidenz solide",
  3: "Evidenz moderat",
  4: "Evidenz aufkommend",
};

const EVIDENCE_GRAY: Record<EvidenceTier, "g1" | "g3" | "g5" | "g6"> = {
  1: "g1",
  2: "g3",
  3: "g5",
  4: "g6",
};

export function EvidenceBadge({ tier }: { tier: EvidenceTier }) {
  const c = useColors();
  const color = c[EVIDENCE_GRAY[tier]];
  return (
    <View style={[styles.tag, { backgroundColor: withAlpha(color, 0.1) }]}>
      <View style={styles.dots}>
        {[1, 2, 3, 4].map((i) => (
          <View
            key={i}
            style={{
              width: 5,
              height: 5,
              borderRadius: 999,
              backgroundColor: i <= 5 - tier ? color : withAlpha(color, 0.25),
            }}
          />
        ))}
      </View>
      <Text style={[styles.tagTxt, { color }]}>{EVIDENCE_LABEL[tier]}</Text>
    </View>
  );
}

export function PillarChip({
  pillar,
  label,
}: {
  pillar: PillarKey;
  label?: string;
}) {
  const c = useColors();
  return (
    <View style={[styles.tag, { backgroundColor: c.surfaceSunken }]}>
      <Feather
        name={PILLAR_META[pillar].icon as any}
        size={11}
        color={c.secondary}
      />
      <Text style={[styles.tagTxt, { color: c.secondary }]}>
        {label ?? PILLAR_META[pillar].label}
      </Text>
    </View>
  );
}

export function MetaTag({
  icon,
  label,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
}) {
  const c = useColors();
  return (
    <View style={[styles.tag, { backgroundColor: c.surfaceSunken }]}>
      <Feather name={icon} size={11} color={c.secondary} />
      <Text style={[styles.tagTxt, { color: c.secondary }]}>{label}</Text>
    </View>
  );
}

/** The always-present free-alternative line (Recover/Mind show it first). */
export function FreeAltCard({
  title,
  detail,
  onPress,
}: {
  title: string;
  detail: string;
  onPress?: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPress ? tapFeedback : undefined}
      style={({ pressed }) => [
        styles.freeAlt,
        { borderColor: c.borderStrong, backgroundColor: c.backgroundAlt },
        pressed && onPress ? { opacity: 0.85 } : null,
      ]}
    >
      <View
        style={[styles.freeIcon, { backgroundColor: c.surfaceSunken }]}
      >
        <Feather name="gift" size={14} color={c.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.freeTitle, { color: c.ink }]}>
          Kostenlos zuerst · {title}
        </Text>
        <Text style={[styles.freeDetail, { color: c.secondary }]}>{detail}</Text>
      </View>
      {onPress ? (
        <Feather name="chevron-right" size={16} color={c.tertiary} />
      ) : null}
    </Pressable>
  );
}

/** A top "Aus deinem Score empfohlen" card with reason, free-alt, add + dismiss. */
export function RecommendationCard({
  rec,
  inCart,
  onAdd,
  onDismiss,
  onOpen,
  onFreeAlt,
}: {
  rec: ProductRecommendation;
  inCart: boolean;
  onAdd: () => void;
  onDismiss: () => void;
  onOpen: () => void;
  onFreeAlt?: () => void;
}) {
  const c = useColors();
  const p = rec.product;
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
      ]}
    >
      <Pressable onPress={onOpen} onPressIn={tapFeedback}>
        <View style={styles.cardTop}>
          <View style={[styles.thumb, { backgroundColor: c.surfaceSunken }]}>
            <Feather
              name={PILLAR_META[p.pillar].icon as any}
              size={20}
              color={c.ink}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.brand, { color: c.tertiary }]}>{p.brand}</Text>
            <Text style={[styles.name, { color: c.ink }]}>{p.name}</Text>
          </View>
          <Text style={[styles.price, { color: c.ink }]}>
            {formatEuro(p.priceCents)}
          </Text>
        </View>

        <View style={styles.tagRow}>
          <View
            style={[
              styles.tag,
              {
                backgroundColor: rec.optional ? c.surfaceSunken : c.ink,
              },
            ]}
          >
            <Text
              style={[
                styles.tagTxt,
                { color: rec.optional ? c.secondary : "#fff" },
              ]}
            >
              {rec.optional ? "Optional" : "Empfohlen"}
            </Text>
          </View>
          <PillarChip pillar={rec.pillar} />
          <MetaTag icon="target" label={rec.triggerLabel} />
        </View>

        <Text style={[styles.reason, { color: c.secondary }]}>{rec.reason}</Text>

        <View style={styles.observe}>
          <Feather name="eye" size={12} color={c.tertiary} />
          <Text style={[styles.observeTxt, { color: c.tertiary }]}>
            Beobachten: {rec.observe}
          </Text>
        </View>
      </Pressable>

      <View style={{ marginTop: 12 }}>
        <FreeAltCard
          title={p.freeAlternative.title}
          detail={p.freeAlternative.detail}
          onPress={onFreeAlt}
        />
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={() => {
            tapFeedback();
            onAdd();
          }}
          style={[
            styles.addBtn,
            { backgroundColor: inCart ? c.surfaceSunken : c.ink },
          ]}
        >
          <Feather
            name={inCart ? "check" : "shopping-bag"}
            size={15}
            color={inCart ? c.secondary : "#fff"}
          />
          <Text
            style={[
              styles.addTxt,
              { color: inCart ? c.secondary : "#fff" },
            ]}
          >
            {inCart ? "Im Warenkorb" : "In den Warenkorb"}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            tapFeedback();
            onDismiss();
          }}
          style={[styles.dismissBtn, { borderColor: c.border }]}
          hitSlop={6}
        >
          <Feather name="eye-off" size={15} color={c.secondary} />
          <Text style={[styles.dismissTxt, { color: c.secondary }]}>
            Ausblenden
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Fetches + renders the social proof count for a product (API + local fallback). */
function ProductSocialProof({ productId }: { productId: string }) {
  const c = useColors();
  const count = useSocialProofCount(productId);
  if (count < 5) return null;
  return (
    <Text style={[styles.rowSocialProof, { color: c.tertiary }]} numberOfLines={1}>
      {count} FoodLoop-User aktiv
    </Text>
  );
}

/** A compact catalog row used inside category sections. */
export function ProductRow({
  product,
  weakScore,
  inCart,
  onOpen,
  onAdd,
  onPartnerPress,
}: {
  product: Product;
  weakScore: number;
  inCart: boolean;
  onOpen: () => void;
  onAdd: () => void;
  /** Called with the partner's id when the partner badge is tapped. */
  onPartnerPress?: (partnerId: string) => void;
}) {
  const c = useColors();
  const disabled = product.placeholder || !product.active;
  return (
    <Pressable
      onPress={onOpen}
      onPressIn={tapFeedback}
      style={({ pressed }) => [
        styles.row,
        { borderColor: c.border },
        pressed && { opacity: 0.9 },
      ]}
    >
      <View style={[styles.rowThumb, { backgroundColor: c.surfaceSunken }]}>
        <Feather
          name={PILLAR_META[product.pillar].icon as any}
          size={17}
          color={disabled ? c.tertiary : c.ink}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={[styles.rowName, { color: disabled ? c.tertiary : c.ink }]}
          numberOfLines={1}
        >
          {product.name}
        </Text>
        <Text
          style={[styles.rowBlurb, { color: c.tertiary }]}
          numberOfLines={1}
        >
          {disabled ? "Kommt später" : product.blurb}
        </Text>
        {!disabled ? <ProductSocialProof productId={product.id} /> : null}
        {product.partnerId ? (
          <Pressable
            onPress={() => {
              tapFeedback();
              onPartnerPress?.(product.partnerId!);
            }}
            hitSlop={6}
          >
            <Text style={[styles.rowPartner, { color: c.tertiary }]} numberOfLines={1}>
              {product.partner ? `von ${product.partner} ›` : "Partner ›"}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {disabled ? (
        <View style={[styles.tag, { backgroundColor: c.surfaceSunken }]}>
          <Feather name="clock" size={11} color={c.tertiary} />
          <Text style={[styles.tagTxt, { color: c.tertiary }]}>Bald</Text>
        </View>
      ) : (
        <>
          <Text style={[styles.rowPrice, { color: c.ink }]}>
            {formatEuro(product.priceCents)}
          </Text>
          <Pressable
            onPress={() => {
              tapFeedback();
              onAdd();
            }}
            hitSlop={8}
            style={[
              styles.rowAdd,
              { backgroundColor: inCart ? c.surfaceSunken : c.ink },
            ]}
          >
            <Feather
              name={inCart ? "check" : "plus"}
              size={15}
              color={inCart ? c.secondary : "#fff"}
            />
          </Pressable>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  tagTxt: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 0.2 },
  dots: { flexDirection: "row", gap: 2, alignItems: "center" },
  card: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  thumb: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  rowSocialProof: { fontFamily: "Inter_400Regular", fontSize: 11, letterSpacing: 0.1, marginTop: 1 },
  rowPartner: { fontFamily: "Inter_400Regular", fontSize: 11, letterSpacing: 0.1, marginTop: 1 },
  brand: { fontFamily: "Inter_500Medium", fontSize: 11, letterSpacing: 0.3 },
  name: { fontFamily: "Inter_600SemiBold", fontSize: 16, marginTop: 1 },
  price: { fontFamily: "Inter_700Bold", fontSize: 16 },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 13 },
  reason: {
    fontFamily: "Inter_400Regular",
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 12,
  },
  observe: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 },
  observeTxt: { fontFamily: "Inter_500Medium", fontSize: 12, flex: 1 },
  actions: { flexDirection: "row", gap: 10, marginTop: 16 },
  addBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
  },
  addTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  dismissBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dismissTxt: { fontFamily: "Inter_500Medium", fontSize: 13 },
  freeAlt: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  freeIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  freeTitle: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  freeDetail: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
  },
  rowThumb: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  rowName: { fontFamily: "Inter_600SemiBold", fontSize: 14.5 },
  rowBlurb: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 2 },
  rowPrice: { fontFamily: "Inter_700Bold", fontSize: 14 },
  rowAdd: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
