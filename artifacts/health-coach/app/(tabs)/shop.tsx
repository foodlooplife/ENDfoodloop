import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideOutDown,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  useAnimatedStyle,
  Easing,
  runOnJS,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CartSheet } from "@/components/shop/CartSheet";
import { LoopViz } from "@/components/shop/LoopViz";
import { ProductDetailSheet } from "@/components/shop/ProductDetailSheet";
import {
  ProductRow,
  RecommendationCard,
  formatEuro,
} from "@/components/shop/parts";
import { PartnerProfileSheet } from "@/components/connect/PartnerProfileSheet";
import { showToast } from "@/components/StatusToast";
import { SectionHeader, withAlpha } from "@/components/ui";
import { CoreNavBar } from "@/components/CoreNavBar";
import {
  shopBundles,
  useFoodLoop,
} from "@/context/FoodLoopContext";
import { useShopProducts } from "@/hooks/useShopProducts";
import { useEntitlement } from "@/hooks/useEntitlement";
import { demoProducts } from "@/lib/demoData";
import { useColors } from "@/hooks/useColors";
import { usePartners } from "@/hooks/usePartners";
import { shopPersonalizationConsentGranted } from "@/lib/consentGates";
import { getActiveRefillReminders } from "@/lib/refillEngine";
import { PILLAR_META } from "@/lib/scoreEngine";
import {
  PillarKey,
  Product,
  PRODUCT_CATEGORIES,
  ProductCategory,
  ProductTierAccess,
} from "@/lib/types";

// ─── Monochrome konfetti (falling squares, Reanimated) ──────────────────────
const KONFETTI_COLORS = ["#000000", "#555555", "#888888", "#cccccc"];
const N_PIECES = 18;

interface KonfettiPiece {
  x: number;
  color: string;
  size: number;
  delay: number;
}

function KonfettiOverlay({ active, onDone }: { active: boolean; onDone: () => void }) {
  const reduce = useReducedMotion();
  const pieces = useMemo<KonfettiPiece[]>(
    () =>
      Array.from({ length: N_PIECES }, (_, i) => ({
        x: (i / (N_PIECES - 1)) * 100,
        color: KONFETTI_COLORS[i % KONFETTI_COLORS.length],
        size: 6 + (i % 4) * 2,
        delay: (i % 6) * 80,
      })),
    [],
  );
  if (reduce || !active) return null;
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFillObject}
    >
      {pieces.map((p, i) => (
        <FallingPiece key={i} piece={p} onDone={i === 0 ? onDone : undefined} />
      ))}
    </View>
  );
}

function FallingPiece({ piece, onDone }: { piece: KonfettiPiece; onDone?: () => void }) {
  const ty = useSharedValue(-20);
  const op = useSharedValue(0);

  React.useEffect(() => {
    op.value = withDelay(piece.delay, withSequence(
      withTiming(1, { duration: 120 }),
      withDelay(700, withTiming(0, { duration: 300, easing: Easing.in(Easing.quad) }, (done) => {
        if (done && onDone) runOnJS(onDone)();
      })),
    ));
    ty.value = withDelay(piece.delay, withTiming(320, { duration: 900, easing: Easing.in(Easing.quad) }));
  }, []);

  const style = useAnimatedStyle(() => ({
    opacity: op.value,
    transform: [{ translateY: ty.value }],
  }));

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          top: 0,
          left: `${piece.x}%`,
          width: piece.size,
          height: piece.size,
          borderRadius: 2,
          backgroundColor: piece.color,
        },
        style,
      ]}
    />
  );
}

const CATEGORY_LABEL: Record<ProductCategory, string> = {
  fuel: "Fuel",
  move: "Move",
  recover: "Recover",
  mind: "Mind",
  programs: "Programme",
  hardware: "Hardware",
};

const CATEGORY_ICON: Record<
  ProductCategory,
  React.ComponentProps<typeof Feather>["name"]
> = {
  fuel: "coffee",
  move: "activity",
  recover: "moon",
  mind: "wind",
  programs: "layers",
  hardware: "cpu",
};

const TIER_LABEL: Record<ProductTierAccess, string> = {
  free: "Kostenlos",
  athlete: "Athlete",
  longevity: "Longevity",
};

// ─── Consent bottom sheet for block K ───────────────────────────────────────
function ConsentSheet({
  visible,
  enabled,
  onToggle,
  onClose,
}: {
  visible: boolean;
  enabled: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      {visible ? (
        <Animated.View
          entering={reduce ? undefined : FadeIn.duration(180)}
          exiting={reduce ? undefined : FadeOut.duration(160)}
          style={[styles.sheetOverlay]}
        >
          <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />
          <Animated.View
            entering={reduce ? undefined : SlideInDown.springify().damping(22).stiffness(260)}
            exiting={reduce ? undefined : SlideOutDown.duration(220)}
            style={[
              styles.sheetContainer,
              {
                backgroundColor: c.background,
                paddingBottom: Math.max(insets.bottom, 24),
              },
            ]}
          >
            <View style={[styles.sheetHandle, { backgroundColor: c.g5 }]} />

            <View style={styles.sheetHeader}>
              <View style={[styles.sheetIconWrap, { backgroundColor: c.surfaceSunken }]}>
                <Feather name="shield" size={20} color={c.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sheetTitle, { color: c.ink }]}>
                  Shop-Personalisierung
                </Text>
                <Text style={[styles.sheetBlock, { color: c.tertiary }]}>
                  Datenschutz-Block K
                </Text>
              </View>
              <Pressable onPress={onClose} hitSlop={12}>
                <Feather name="x" size={20} color={c.secondary} />
              </Pressable>
            </View>

            <Text style={[styles.sheetBody, { color: c.secondary }]}>
              Wenn aktiviert, nutzen wir deinen Biological Score und die Pillar-Werte,
              um Produkte zu empfehlen, die genau zu deinem aktuellen Bedarf passen.
              Deine Rohdaten verlassen das Gerät nicht — nur aggregierte Score-Kategorien
              fließen in die Rangfolge ein.
            </Text>

            <View
              style={[
                styles.sheetToggleRow,
                {
                  backgroundColor: c.surface,
                  borderColor: c.border,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.sheetToggleLabel, { color: c.ink }]}>
                  Personalisierung aktivieren
                </Text>
                <Text style={[styles.sheetToggleSub, { color: c.tertiary }]}>
                  {enabled
                    ? "Empfehlungen basieren auf deinem Score"
                    : "Du siehst generische Empfehlungen"}
                </Text>
              </View>
              <Switch
                value={enabled}
                onValueChange={onToggle}
                trackColor={{ false: c.g5, true: c.ink }}
                thumbColor="#fff"
              />
            </View>

            <Pressable
              onPress={() => {
                onClose();
                router.push("/profile");
              }}
              style={styles.sheetLink}
            >
              <Feather name="external-link" size={13} color={c.tertiary} />
              <Text style={[styles.sheetLinkTxt, { color: c.tertiary }]}>
                Alle Datenschutz-Einstellungen im Privacy Center
              </Text>
            </Pressable>
          </Animated.View>
        </Animated.View>
      ) : null}
    </Modal>
  );
}

export default function ShopScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const nav = useRouter();
  const canGoBack = nav.canGoBack();
  const { openProduct: openProductId, filter: filterParam } = useLocalSearchParams<{ openProduct?: string; filter?: string }>();
  const gutFilter = filterParam === "gut_health";
  const {
    cart,
    addToCart,
    dismissProduct,
    shopRecommendations,
    score,
    purchases,
    consents,
    toggleConsent,
    today,
    checkout,
    shopRequests,
    requestShopItem,
    withdrawShopRequest,
  } = useFoodLoop();
  const shopProductsResult = useShopProducts();
  const catalogProducts =
    shopProductsResult.status === "loading" ? demoProducts : shopProductsResult.products;

  const { status: entitlementStatus } = useEntitlement();
  const [cartOpen, setCartOpen] = useState(false);
  const [consentSheetOpen, setConsentSheetOpen] = useState(false);
  const [activeCat, setActiveCat] = useState<ProductCategory | "all">("all");
  const [activeTab, setActiveTab] = useState<"recs" | "bundles" | "catalog">("recs");
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [detailArticles, setDetailArticles] = useState<{
    id: string;
    title: string;
    category: string;
    readingTimeMin?: number | null;
  }[]>([]);
  const [konfettiActive, setKonfettiActive] = useState(false);
  const [partnerSheetId, setPartnerSheetId] = useState<string | null>(null);

  // Fetch linked articles whenever a product detail sheet opens.
  useEffect(() => {
    if (!detailProduct) { setDetailArticles([]); return; }
    const BASE_URL = (process.env["EXPO_PUBLIC_API_BASE_URL"] ?? "").replace(/\/$/, "");
    void (async () => {
      try {
        const res = await fetch(`${BASE_URL}/api/shop/products/${detailProduct.id}/articles`, {
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) setDetailArticles(await res.json());
        else setDetailArticles([]);
      } catch { setDetailArticles([]); }
    })();
  }, [detailProduct?.id]);

  const isProductLocked = useCallback(
    (p: Product) => {
      const isFreeUser = entitlementStatus === "free" || entitlementStatus === "loading";
      return isFreeUser && !!p.tierAccess && p.tierAccess !== "free";
    },
    [entitlementStatus],
  );

  const handleOpenProduct = useCallback(
    (p: Product) => {
      if (isProductLocked(p)) {
        router.push("/membership");
        showToast({ message: "Dieses Produkt erfordert Athlete oder h\u00f6her", icon: "lock" });
        return;
      }
      setDetailProduct(p);
    },
    [isProductLocked],
  );

  const handleAddProduct = useCallback(
    (p: Product, afterAdd?: () => void) => {
      if (isProductLocked(p)) {
        router.push("/membership");
        showToast({ message: "Dieses Produkt erfordert Athlete oder h\u00f6her", icon: "lock" });
        return;
      }
      addToCart(p.id);
      afterAdd?.();
    },
    [isProductLocked, addToCart],
  );

  // Open a specific product when navigated here with ?openProduct=<id>
  useEffect(() => {
    if (!openProductId) return;
    const product = catalogProducts.find((p) => p.id === openProductId);
    if (product) handleOpenProduct(product);
  }, [openProductId, catalogProducts, handleOpenProduct]);

  // Navigated here with ?filter=gut_health (gut-health feedback loop):
  // jump straight into the catalog with gut-relevant products sorted first.
  useEffect(() => {
    if (gutFilter) {
      setActiveTab("catalog");
      setActiveCat("all");
    }
  }, [gutFilter]);

  const { partners: livePartners } = usePartners();

  const cartCount = useMemo(
    () => cart.reduce((s, l) => s + l.qty, 0),
    [cart],
  );
  const inCart = (id: string) => cart.some((l) => l.productId === id);

  const topRecs = shopRecommendations.slice(0, 3);
  const personalized = shopPersonalizationConsentGranted(consents);

  const weakScore = useMemo(
    () =>
      Math.min(
        ...(["recover", "move", "fuel", "mind"] as PillarKey[]).map(
          (k) => score.pillars[k].score,
        ),
      ),
    [score],
  );

  const catProducts = useMemo(() => {
    const list = catalogProducts.filter((p) =>
      activeCat === "all" ? true : p.category === activeCat,
    );
    const isGut = (p: Product) => p.triggerTags.includes("gut_health");
    return [...list].sort((a, b) => {
      if (a.placeholder !== b.placeholder) return a.placeholder ? 1 : -1;
      // Gut-health context: gut-tagged products first, then existing relevance.
      if (gutFilter && isGut(a) !== isGut(b)) return isGut(a) ? -1 : 1;
      return score.pillars[a.pillar].score - score.pillars[b.pillar].score;
    });
  }, [activeCat, score, catalogProducts, gutFilter]);

  const refillReminders = useMemo(
    () => getActiveRefillReminders({ purchases, products: catalogProducts, todayDate: today.date }),
    [purchases, today.date, catalogProducts],
  );

  const topPad = Platform.OS === "web" ? 20 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  const isPurchased = useCallback(
    (id: string) => purchases.some((p) => p.productId === id),
    [purchases],
  );

  const quickActivate = useCallback(
    (product: Product) => {
      addToCart(product.id);
      const newPurchases = checkout(false);
      setDetailProduct(null);
      if (newPurchases.length > 0) {
        setKonfettiActive(true);
        showToast({
          message: `${product.name} aktiviert`,
          detail: product.takingTime ? `Dein Plan: ${product.takingTime}` : "Im Tagesablauf hinterlegt",
          icon: "check-circle",
        });
      }
    },
    [addToCart, checkout],
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <KonfettiOverlay active={konfettiActive} onDone={() => setKonfettiActive(false)} />
      <PartnerProfileSheet
        visible={partnerSheetId !== null}
        partnerId={partnerSheetId}
        onClose={() => setPartnerSheetId(null)}
        extraPartners={livePartners}
        extraProducts={catalogProducts}
      />
      <ProductDetailSheet
        product={detailProduct}
        visible={detailProduct !== null}
        inCart={detailProduct ? inCart(detailProduct.id) : false}
        isPurchased={detailProduct ? isPurchased(detailProduct.id) : false}
        onClose={() => setDetailProduct(null)}
        onAddToCart={() => {
          if (detailProduct) {
            handleAddProduct(detailProduct, () => setDetailProduct(null));
          }
        }}
        onRequest={detailProduct ? () => {
          requestShopItem(detailProduct.id, detailProduct.name);
          setDetailProduct(null);
        } : undefined}
        onActivate={() => {
          if (detailProduct) quickActivate(detailProduct);
        }}
        relatedArticles={detailArticles}
        pillarScoreBefore={
          detailProduct ? Math.round(score.pillars[detailProduct.pillar].score) : 62
        }
      />
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad + 80,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Top bar */}
        <View style={styles.topBar}>
          {canGoBack ? (
            <Pressable
              onPress={() => nav.back()}
              hitSlop={10}
              style={styles.back}
            >
              <Feather name="chevron-left" size={22} color={c.ink} />
              <Text style={[styles.backTxt, { color: c.ink }]}>Zurück</Text>
            </Pressable>
          ) : (
            <View />
          )}
          <Pressable
            onPress={() => setCartOpen(true)}
            hitSlop={10}
            style={[styles.cartBtn, { borderColor: c.border }]}
            accessibilityRole="button"
            accessibilityLabel={cartCount > 0 ? `Warenkorb, ${cartCount} Artikel` : "Warenkorb öffnen"}
          >
            <Feather name="shopping-bag" size={18} color={c.ink} />
            {cartCount > 0 ? (
              <View style={[styles.badge, { backgroundColor: c.ink }]}>
                <Text style={styles.badgeTxt}>{cartCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        <Text style={[styles.title, { color: c.ink }]}>Shop</Text>
        <Text style={[styles.subtitle, { color: c.secondary }]}>
          Jede Empfehlung leitet sich aus deinem Biological Score ab — mit Grund,
          kostenloser Alternative und echtem Feedback-Loop.
        </Text>

        {/* Consent notice for personalization */}
        {!personalized ? (
          <Pressable
            onPress={() => setConsentSheetOpen(true)}
            style={[
              styles.consentBanner,
              { backgroundColor: c.surfaceSunken, borderColor: c.border },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Shop-Personalisierung aktivieren"
          >
            <Feather name="shield" size={14} color={c.secondary} />
            <Text style={[styles.consentTxt, { color: c.secondary }]}>
              Shop-Personalisierung (K) ist deaktiviert — tippen zum Aktivieren.
            </Text>
            <Feather name="chevron-right" size={14} color={c.tertiary} />
          </Pressable>
        ) : null}

        {/* Refill reminders */}
        {refillReminders.length > 0 ? (
          <>
            <View style={{ height: 20 }} />
            <SectionHeader title="Vorrat prüfen" />
            {refillReminders.map((r) => (
              <Pressable
                key={r.product.id}
                onPress={() => addToCart(r.product.id)}
                style={[
                  styles.refillCard,
                  { backgroundColor: c.surface, borderColor: c.border },
                ]}
              >
                <Feather name="refresh-cw" size={16} color={c.secondary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.refillName, { color: c.ink }]}>{r.product.name}</Text>
                  <Text style={[styles.refillSub, { color: c.tertiary }]}>
                    {r.daysOverdue > 0
                      ? `${r.daysOverdue} Tage überfällig`
                      : "Fällig heute — jetzt nachbestellen"}
                    {" · "}{formatEuro(r.product.priceCents)}
                  </Text>
                </View>
                <View style={[styles.refillBtn, { backgroundColor: c.ink }]}>
                  <Text style={styles.refillBtnTxt}>+ Warenkorb</Text>
                </View>
              </Pressable>
            ))}
          </>
        ) : null}

        {/* Tab switcher */}
        <View style={{ height: 22 }} />
        <View style={[styles.tabs, { backgroundColor: c.surface, borderColor: c.border }]}>
          {(["recs", "bundles", "catalog"] as const).map((tab) => {
            const active = activeTab === tab;
            const label = tab === "recs" ? "Empfohlen" : tab === "bundles" ? "Bundles" : "Katalog";
            return (
              <Pressable
                key={tab}
                onPress={() => setActiveTab(tab)}
                style={[
                  styles.tab,
                  { backgroundColor: active ? c.ink : "transparent" },
                ]}
              >
                <Text style={[styles.tabTxt, { color: active ? "#fff" : c.secondary }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Tab: Recommendations */}
        {activeTab === "recs" ? (
          <>
            {topRecs.length > 0 ? (
              <View style={{ gap: 14, marginTop: 16 }}>
                {topRecs.map((rec) => (
                  <Animated.View key={rec.id} entering={FadeIn.duration(260)}>
                    <RecommendationCard
                      rec={rec}
                      inCart={inCart(rec.product.id)}
                      onAdd={() => handleAddProduct(rec.product, () => setDetailProduct(rec.product))}
                      onDismiss={() => dismissProduct(rec.product.id)}
                      onOpen={() => handleOpenProduct(rec.product)}
                      onFreeAlt={
                        rec.product.freeAlternative.route
                          ? () =>
                              router.push(
                                rec.product.freeAlternative.route as never,
                              )
                          : undefined
                      }
                    />
                  </Animated.View>
                ))}
              </View>
            ) : (
              <View
                style={[
                  styles.noReco,
                  { backgroundColor: c.surface, borderColor: c.border },
                ]}
              >
                <Feather name="shield" size={18} color={c.secondary} />
                <Text style={[styles.noRecoTxt, { color: c.secondary }]}>
                  Aktuell keine Empfehlung — deine Datenqualität ist zu niedrig oder
                  alle Säulen sind stabil. Wir empfehlen nur, wenn es wirklich passt.
                </Text>
              </View>
            )}

            {/* Feedback-loop viz */}
            <View
              style={[
                styles.loopCard,
                { backgroundColor: c.surface, borderColor: c.border },
              ]}
            >
              <Text style={[styles.loopTitle, { color: c.ink }]}>
                So schließt sich der Loop
              </Text>
              <Text style={[styles.loopSub, { color: c.tertiary }]}>
                Ein Kauf allein bewegt den Score nicht — Nutzung und Ergebnis zählen.
              </Text>
              <View style={{ height: 14 }} />
              <LoopViz />
            </View>
          </>
        ) : null}

        {/* Tab: Bundles */}
        {activeTab === "bundles" ? (
          <View style={{ gap: 14, marginTop: 16 }}>
            {shopBundles.map((b) => {
              const savings = b.originalPriceCents - b.bundlePriceCents;
              const savingsPct = Math.round((savings / b.originalPriceCents) * 100);
              const locked = b.tierAccess !== "free";
              const allPillars: PillarKey[] = ["recover", "move", "fuel", "mind"];
              return (
                <Pressable
                  key={b.id}
                  onPress={() => router.push(`/bundle/${b.id}`)}
                  style={({ pressed }) => [
                    styles.bundleCard,
                    { backgroundColor: c.surface, borderColor: c.border },
                    pressed && { opacity: 0.88 },
                  ]}
                >
                  {b.highlight ? (
                    <View style={[styles.bundleHighlight, { backgroundColor: c.ink }]}>
                      <Text style={styles.bundleHighlightTxt}>{b.highlight}</Text>
                    </View>
                  ) : null}

                  {locked ? (
                    <View
                      style={[
                        styles.tierBadge,
                        { backgroundColor: c.surfaceSunken, borderColor: c.border },
                      ]}
                    >
                      <Feather name="lock" size={11} color={c.secondary} />
                      <Text style={[styles.tierBadgeTxt, { color: c.secondary }]}>
                        {TIER_LABEL[b.tierAccess ?? "free"]}
                      </Text>
                    </View>
                  ) : null}

                  <Text style={[styles.bundleName, { color: locked ? c.secondary : c.ink }]}>
                    {b.name}
                  </Text>
                  <Text style={[styles.bundleAudience, { color: c.tertiary }]}>
                    {b.targetAudience}
                  </Text>
                  <Text
                    numberOfLines={2}
                    style={[styles.bundleDesc, { color: c.secondary }]}
                  >
                    {b.description}
                  </Text>

                  {/* Pillar visualization bars */}
                  <View style={[styles.pillarBarsWrap, { borderColor: c.border }]}>
                    {allPillars.map((pk) => {
                      const active = b.pillars.includes(pk);
                      const pillarScore = Math.round(score.pillars[pk].score);
                      const meta = PILLAR_META[pk];
                      return (
                        <View key={pk} style={styles.pillarBarRow}>
                          <Feather
                            name={meta.icon as any}
                            size={11}
                            color={active ? c.ink : c.g5}
                          />
                          <Text style={[styles.pillarBarLabel, { color: active ? c.secondary : c.g5 }]}>
                            {meta.label.slice(0, 4)}
                          </Text>
                          <View style={[styles.pillarBarTrack, { backgroundColor: c.surfaceSunken }]}>
                            <View
                              style={[
                                styles.pillarBarFill,
                                {
                                  width: `${pillarScore}%`,
                                  backgroundColor: active ? c.ink : c.g5,
                                },
                              ]}
                            />
                            {active ? (
                              <View
                                style={[
                                  styles.pillarBarBoost,
                                  {
                                    left: `${pillarScore}%`,
                                    backgroundColor: withAlpha(c.ink, 0.3),
                                    width: `${Math.min(10, 100 - pillarScore)}%`,
                                  },
                                ]}
                              />
                            ) : null}
                          </View>
                          <Text style={[styles.pillarBarScore, { color: active ? c.secondary : c.g5 }]}>
                            {pillarScore}
                          </Text>
                        </View>
                      );
                    })}
                  </View>

                  <View style={styles.bundlePillars}>
                    <Text style={[styles.bundleCount, { color: c.tertiary }]}>
                      {b.productIds.length} Produkte · {b.pillars.length} Pillars
                    </Text>
                  </View>

                  <View style={[styles.bundlePriceRow, { borderColor: c.border }]}>
                    <View>
                      <Text style={[styles.originalPrice, { color: c.tertiary }]}>
                        {formatEuro(b.originalPriceCents)}
                      </Text>
                      <Text style={[styles.bundlePrice, { color: locked ? c.secondary : c.ink }]}>
                        {formatEuro(b.bundlePriceCents)}
                      </Text>
                    </View>
                    <View style={styles.savingsRow}>
                      <View style={[styles.savingsBadge, { backgroundColor: withAlpha(c.ink, 0.08) }]}>
                        <Text style={[styles.savingsBadgeTxt, { color: c.ink }]}>
                          − {savingsPct} %
                        </Text>
                      </View>
                      <Text style={[styles.savingsAmt, { color: c.secondary }]}>
                        Du sparst {formatEuro(savings)}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Tab: Catalog */}
        {activeTab === "catalog" ? (
          <>
            {gutFilter ? (
              <View
                style={[
                  styles.listCard,
                  {
                    backgroundColor: c.surfaceSunken,
                    borderColor: c.border,
                    marginTop: 16,
                    padding: 12,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  },
                ]}
              >
                <Feather name="activity" size={15} color={c.ink} />
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12.5, color: c.ink, flex: 1, lineHeight: 18 }}>
                  Darmgesundheits-Sortiment: passende Produkte werden zuerst angezeigt.
                </Text>
              </View>
            ) : null}
            <View style={{ height: 16 }} />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
            >
              {(["all", ...PRODUCT_CATEGORIES] as const).map((cat) => {
                const active = activeCat === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setActiveCat(cat)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? c.ink : c.surface,
                        borderColor: active ? c.ink : c.border,
                      },
                    ]}
                  >
                    {cat !== "all" ? (
                      <Feather
                        name={CATEGORY_ICON[cat]}
                        size={13}
                        color={active ? "#fff" : c.secondary}
                      />
                    ) : null}
                    <Text
                      style={[
                        styles.chipTxt,
                        { color: active ? "#fff" : c.secondary },
                      ]}
                    >
                      {cat === "all" ? "Alle" : CATEGORY_LABEL[cat]}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View
              style={[
                styles.listCard,
                { backgroundColor: c.surface, borderColor: c.border },
              ]}
            >
              {catProducts.map((p, i) => (
                <View
                  key={p.id}
                  style={
                    i > 0
                      ? {
                          borderTopWidth: StyleSheet.hairlineWidth,
                          borderTopColor: c.border,
                        }
                      : undefined
                  }
                >
                  {p.tierAccess && p.tierAccess !== "free" ? (
                    <View style={[styles.rowTierBadge, { backgroundColor: c.surfaceSunken }]}>
                      <Feather name="lock" size={10} color={c.tertiary} />
                      <Text style={[styles.rowTierTxt, { color: c.tertiary }]}>
                        {TIER_LABEL[p.tierAccess ?? "free"]}
                      </Text>
                    </View>
                  ) : null}
                  <ProductRow
                    product={p}
                    weakScore={weakScore}
                    inCart={inCart(p.id)}
                    onOpen={() => handleOpenProduct(p)}
                    onAdd={() => handleAddProduct(p)}
                    onPartnerPress={(id) => setPartnerSheetId(id)}
                  />
                </View>
              ))}
            </View>
          </>
        ) : null}

        {/* Meine Anfragen */}
        {shopRequests.length > 0 ? (
          <>
            <Text style={{
              fontFamily: "Inter_700Bold",
              fontSize: 18,
              color: c.ink,
              marginTop: 32,
              marginBottom: 4,
              letterSpacing: -0.3,
            }}>
              Meine Anfragen
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginBottom: 14, lineHeight: 18 }}>
              Produkte, die du angefragt hast. Wir melden uns bei Verfügbarkeit.
            </Text>
            <View style={[styles.listCard, { backgroundColor: c.surface, borderColor: c.border }]}>
              {shopRequests.map((req, i) => (
                <View
                  key={req.id}
                  style={[
                    {
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                      paddingHorizontal: 14,
                      paddingVertical: 14,
                    },
                    i > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: c.border,
                    },
                  ]}
                >
                  <View style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    backgroundColor: c.surfaceSunken,
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}>
                    <Feather
                      name={
                        req.status === "approved" ? "check-circle" :
                        req.status === "rejected" ? "x-circle" : "clock"
                      }
                      size={16}
                      color={c.secondary}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
                      {req.productName}
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
                      {req.status === "approved" ? "Genehmigt" :
                       req.status === "rejected" ? "Nicht verfügbar" : "Ausstehend"}
                      {" · "}
                      {new Date(req.requestedAt).toLocaleDateString("de-DE", { day: "2-digit", month: "short" })}
                    </Text>
                  </View>
                  {req.status === "pending" ? (
                    <Pressable
                      onPress={() => withdrawShopRequest(req.id)}
                      hitSlop={8}
                      style={({ pressed }) => [{ opacity: pressed ? 0.5 : 1 }]}
                    >
                      <Feather name="x" size={18} color={c.tertiary} />
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
          </>
        ) : null}

        <Text style={[styles.disclaimer, { color: c.tertiary }]}>
          Empfehlungen sind kein medizinischer Rat. Evidence-Tiers zeigen die
          Studienlage; Hardware/Tests folgen später.
        </Text>

        <View style={{ marginTop: 20 }}>
          <CoreNavBar variant="inline" />
        </View>
      </ScrollView>

      <CartSheet visible={cartOpen} onClose={() => setCartOpen(false)} />
      <ConsentSheet
        visible={consentSheetOpen}
        enabled={personalized}
        onToggle={() => toggleConsent("K")}
        onClose={() => setConsentSheetOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  back: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginLeft: -6,
  },
  backTxt: { fontFamily: "Inter_500Medium", fontSize: 16 },
  cartBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 999,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeTxt: { fontFamily: "Inter_700Bold", fontSize: 11, color: "#fff" },
  title: { fontFamily: "Inter_700Bold", fontSize: 32, letterSpacing: -0.6 },
  subtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 14.5,
    marginTop: 6,
    lineHeight: 21,
  },
  consentBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 14,
  },
  consentTxt: { fontFamily: "Inter_500Medium", fontSize: 12.5, flex: 1, lineHeight: 17 },
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  sheetContainer: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 20,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  sheetIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetTitle: { fontFamily: "Inter_700Bold", fontSize: 17, letterSpacing: -0.3 },
  sheetBlock: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 2 },
  sheetBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 20,
  },
  sheetToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    padding: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 16,
  },
  sheetToggleLabel: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  sheetToggleSub: { fontFamily: "Inter_400Regular", fontSize: 12.5, marginTop: 3 },
  sheetLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
    alignSelf: "flex-start",
  },
  sheetLinkTxt: { fontFamily: "Inter_400Regular", fontSize: 13 },
  refillCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
  },
  refillName: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  refillSub: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 2 },
  refillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  refillBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#fff" },
  tabs: {
    flexDirection: "row",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 9,
    borderRadius: 12,
  },
  tabTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13.5 },
  noReco: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    marginTop: 16,
    padding: 16,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  noRecoTxt: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    lineHeight: 19,
  },
  loopCard: {
    marginTop: 18,
    padding: 18,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
  },
  loopTitle: { fontFamily: "Inter_700Bold", fontSize: 16 },
  loopSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    marginTop: 4,
    lineHeight: 18,
  },
  bundleCard: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 6,
  },
  bundleHighlight: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 6,
  },
  bundleHighlightTxt: {
    fontFamily: "Inter_700Bold",
    fontSize: 11,
    color: "#fff",
    letterSpacing: 0.3,
  },
  tierBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 6,
  },
  tierBadgeTxt: { fontFamily: "Inter_500Medium", fontSize: 11 },
  bundleName: { fontFamily: "Inter_700Bold", fontSize: 18, letterSpacing: -0.3 },
  bundleAudience: { fontFamily: "Inter_500Medium", fontSize: 12.5 },
  bundleDesc: { fontFamily: "Inter_400Regular", fontSize: 13.5, lineHeight: 20 },
  bundlePillars: { flexDirection: "row", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 4 },
  pillarPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillarPillTxt: { fontFamily: "Inter_500Medium", fontSize: 11 },
  bundleCount: { fontFamily: "Inter_400Regular", fontSize: 12, marginLeft: 2 },
  pillarBarsWrap: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  pillarBarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pillarBarLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 10,
    width: 28,
  },
  pillarBarTrack: {
    flex: 1,
    height: 4,
    borderRadius: 3,
    overflow: "hidden",
    position: "relative",
  },
  pillarBarFill: {
    position: "absolute",
    left: 0,
    top: 0,
    height: "100%",
    borderRadius: 3,
  },
  pillarBarBoost: {
    position: "absolute",
    top: 0,
    height: "100%",
    borderRadius: 3,
  },
  pillarBarScore: {
    fontFamily: "Inter_500Medium",
    fontSize: 10,
    width: 24,
    textAlign: "right",
  },
  bundlePriceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  originalPrice: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    textDecorationLine: "line-through",
  },
  bundlePrice: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    letterSpacing: -0.3,
    fontVariant: ["tabular-nums"],
  },
  savingsRow: { alignItems: "flex-end", gap: 4 },
  savingsBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  savingsBadgeTxt: { fontFamily: "Inter_700Bold", fontSize: 12 },
  savingsAmt: { fontFamily: "Inter_400Regular", fontSize: 11 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13.5 },
  listCard: {
    marginTop: 12,
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rowTierBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    alignSelf: "flex-start",
    marginLeft: 14,
    marginTop: 10,
  },
  rowTierTxt: { fontFamily: "Inter_500Medium", fontSize: 10 },
  disclaimer: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    textAlign: "center",
    marginTop: 16,
    lineHeight: 16,
  },
});
