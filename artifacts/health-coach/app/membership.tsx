import { Feather } from "@expo/vector-icons";
import {
  getGetBillingPlansQueryKey,
  getGetBillingSubscriptionQueryKey,
  useCreateBillingCheckout,
  useCreateBillingPortal,
  useGetBillingPlans,
  useGetBillingSubscription,
  useSyncBillingEntitlement,
} from "@workspace/api-client-react";
import type {
  BillingPlan,
  BillingPrice,
  EntitlementTier,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge, Card, tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";

const TIER_META: Record<
  EntitlementTier,
  { icon: React.ComponentProps<typeof Feather>["name"]; tagline: string; features: string[] }
> = {
  free: {
    icon: "circle",
    tagline: "Dein Einstieg in den Biological Score",
    features: [
      "Täglicher Biological Score",
      "Vier Säulen-Übersicht",
      "Täglicher Check-in",
    ],
  },
  athlete: {
    icon: "zap",
    tagline: "Für ambitionierte Performance",
    features: [
      "Alles aus Free",
      "Voller AI-Coach mit Tagesplan",
      "Trainings-Kalibrierung & Belastungssteuerung",
      "Detaillierte Säulen-Protokolle",
    ],
  },
  longevity: {
    icon: "award",
    tagline: "Maximale Tiefe für ein langes Leben",
    features: [
      "Alles aus Athlete",
      "Longevity-Protokolle & Biohacking",
      "Vollständige Ernährungsplattform",
      "Priorisierte Coach-Empfehlungen",
    ],
  },
};

function formatPrice(p: BillingPrice): string {
  if (p.unitAmount == null) return "—";
  const amount = (p.unitAmount / 100).toLocaleString("de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const cur = (p.currency ?? "eur").toUpperCase() === "EUR" ? "€" : (p.currency ?? "").toUpperCase();
  const per = p.interval === "year" ? "Jahr" : p.interval === "month" ? "Monat" : p.interval;
  return per ? `${amount} ${cur} / ${per}` : `${amount} ${cur}`;
}

function pickPrice(plan: BillingPlan): BillingPrice | undefined {
  // Prefer monthly, then the cheapest available.
  const monthly = plan.prices.find((p) => p.interval === "month");
  if (monthly) return monthly;
  return plan.prices[0];
}

export default function MembershipScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const plansQuery = useGetBillingPlans();
  const subQuery = useGetBillingSubscription();
  const checkout = useCreateBillingCheckout();
  const portal = useCreateBillingPortal();

  const syncEntitlement = useSyncBillingEntitlement();

  const [busyTier, setBusyTier] = useState<EntitlementTier | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const configured = plansQuery.data?.configured ?? false;
  const currentTier = plansQuery.data?.currentTier ?? "free";
  const plans = plansQuery.data?.plans ?? [];
  const subscription = subQuery.data?.subscription ?? null;
  const invoices = subQuery.data?.invoices ?? [];
  const isPastDue =
    subscription?.status === "past_due" || subscription?.status === "unpaid";

  const refresh = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: getGetBillingPlansQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetBillingSubscriptionQueryKey() });
  }, [queryClient]);

  /**
   * After the checkout browser session closes, we call POST /billing/sync
   * which queries the Stripe API directly (not the webhook-synced local DB).
   * This eliminates the race condition where the webhook hasn't arrived yet,
   * which would leave the user seeing "Free" after a successful payment.
   * We fall back to a plain cache invalidation if the sync call fails.
   */
  const syncAndRefresh = useCallback(async () => {
    setSyncing(true);
    try {
      await syncEntitlement.mutateAsync();
      refresh();
    } catch {
      refresh();
    } finally {
      setSyncing(false);
    }
  }, [syncEntitlement, refresh]);

  const openInBrowser = useCallback(
    async (url: string, returnUrl: string, isCheckout = false) => {
      if (Platform.OS === "web") {
        window.location.href = url;
        return;
      }
      const result = await WebBrowser.openAuthSessionAsync(url, returnUrl);
      // On success the browser was redirected to our custom scheme (the
      // ASWebAuthenticationSession intercepted it). Run the direct-Stripe sync
      // to pick up the new subscription immediately, before the webhook fires.
      // On cancel (user dismissed), just refresh from the local DB cache.
      if (result.type === "success" && isCheckout) {
        await syncAndRefresh();
      } else {
        refresh();
      }
    },
    [refresh, syncAndRefresh],
  );

  const onSubscribe = useCallback(
    async (plan: BillingPlan) => {
      const price = pickPrice(plan);
      if (!price) {
        setError("Für dieses Paket ist aktuell kein Preis verfügbar.");
        return;
      }
      tapFeedback();
      setError(null);
      setBusyTier(plan.tier);
      try {
        const appTarget = Linking.createURL("/membership");
        const { url } = await checkout.mutateAsync({
          data: {
            priceId: price.id,
            successUrl: appTarget,
            cancelUrl: appTarget,
          },
        });
        await openInBrowser(url, appTarget, true);
      } catch {
        setError("Checkout konnte nicht gestartet werden. Bitte erneut versuchen.");
      } finally {
        setBusyTier(null);
      }
    },
    [checkout, openInBrowser],
  );

  const onManage = useCallback(async () => {
    tapFeedback();
    setError(null);
    setBusyTier(currentTier);
    try {
      const appTarget = Linking.createURL("/membership");
      const { url } = await portal.mutateAsync({ data: { returnUrl: appTarget } });
      await openInBrowser(url, appTarget, false);
    } catch {
      setError("Verwaltung konnte nicht geöffnet werden. Bitte erneut versuchen.");
    } finally {
      setBusyTier(null);
    }
  }, [portal, currentTier, openInBrowser]);

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad + 60,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
          Mitgliedschaft
        </Text>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 14,
            color: c.secondary,
            marginTop: 6,
            lineHeight: 20,
          }}
        >
          Wähle den Plan, der zu deinen Zielen passt. Jederzeit kündbar.
        </Text>

        {/* Current plan hero */}
        <Card style={{ marginTop: 18, backgroundColor: c.ink }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: withAlpha("#FFFFFF", 0.7) }}>
            Dein aktueller Plan
          </Text>
          <Text
            style={{
              fontFamily: "Inter_700Bold",
              fontSize: 30,
              color: "#fff",
              letterSpacing: -0.6,
              marginTop: 4,
            }}
          >
            {plans.find((p) => p.tier === currentTier)?.name ??
              (currentTier === "free" ? "Free" : currentTier)}
          </Text>
          {subscription?.currentPeriodEnd ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}>
              <Feather
                name={subscription.cancelAtPeriodEnd ? "alert-circle" : "calendar"}
                size={13}
                color={withAlpha("#FFFFFF", 0.7)}
              />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: withAlpha("#FFFFFF", 0.7) }}>
                {subscription.cancelAtPeriodEnd
                  ? `Läuft aus am ${new Date(subscription.currentPeriodEnd * 1000).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" })}`
                  : `Verlängert sich am ${new Date(subscription.currentPeriodEnd * 1000).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" })}`}
              </Text>
            </View>
          ) : null}
          {currentTier !== "free" ? (
            <Pressable
              onPress={onManage}
              disabled={busyTier != null}
              style={{
                marginTop: 16,
                alignSelf: "flex-start",
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingVertical: 10,
                paddingHorizontal: 16,
                borderRadius: 12,
                backgroundColor: withAlpha("#FFFFFF", 0.12),
              }}
            >
              {busyTier === currentTier ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Feather name="settings" size={15} color="#fff" />
              )}
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>
                Abo verwalten
              </Text>
            </Pressable>
          ) : null}
        </Card>

        {/* Past-due / unpaid payment failure banner */}
        {isPastDue ? (
          <Pressable
            onPress={onManage}
            disabled={busyTier != null}
            style={{ marginTop: 12 }}
          >
            <Card
              style={{
                flexDirection: "row",
                gap: 12,
                alignItems: "flex-start",
                backgroundColor: c.ink,
              }}
            >
              {busyTier === currentTier ? (
                <ActivityIndicator size="small" color="#fff" style={{ marginTop: 2 }} />
              ) : (
                <Feather name="alert-circle" size={18} color="#fff" style={{ marginTop: 2 }} />
              )}
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontFamily: "Inter_600SemiBold",
                    fontSize: 14,
                    color: "#fff",
                    lineHeight: 20,
                  }}
                >
                  Zahlung fehlgeschlagen
                </Text>
                <Text
                  style={{
                    fontFamily: "Inter_400Regular",
                    fontSize: 13,
                    color: withAlpha("#FFFFFF", 0.75),
                    lineHeight: 19,
                    marginTop: 2,
                  }}
                >
                  Deine letzte Zahlung konnte nicht verarbeitet werden. Bitte aktualisiere deine
                  Zahlungsmethode, um den Zugang nicht zu verlieren.
                </Text>
                <Text
                  style={{
                    fontFamily: "Inter_600SemiBold",
                    fontSize: 13,
                    color: "#fff",
                    marginTop: 6,
                    textDecorationLine: "underline",
                  }}
                >
                  Zahlungsmethode aktualisieren →
                </Text>
              </View>
            </Card>
          </Pressable>
        ) : null}

        {syncing ? (
          <Card style={{ marginTop: 12, flexDirection: "row", gap: 12, alignItems: "center" }}>
            <ActivityIndicator size="small" color={c.ink} />
            <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink, lineHeight: 19 }}>
              Abo wird aktualisiert…
            </Text>
          </Card>
        ) : null}

        {!configured ? (
          <Card style={{ marginTop: 12, flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
            <Feather name="info" size={18} color={c.secondary} style={{ marginTop: 2 }} />
            <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 19 }}>
              Die Bezahlung ist in dieser Umgebung noch nicht verbunden. Die Pläne werden zur
              Vorschau angezeigt.
            </Text>
          </Card>
        ) : null}

        {error ? (
          <Card style={{ marginTop: 12, flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
            <Feather name="alert-triangle" size={18} color={c.ink} style={{ marginTop: 2 }} />
            <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink, lineHeight: 19 }}>
              {error}
            </Text>
          </Card>
        ) : null}

        {plansQuery.isLoading ? (
          <View style={{ paddingVertical: 48, alignItems: "center" }}>
            <ActivityIndicator color={c.ink} />
          </View>
        ) : (
          <View style={{ gap: 12, marginTop: 18 }}>
            {plans.map((plan) => {
              const meta = TIER_META[plan.tier];
              const price = pickPrice(plan);
              const isCurrent = plan.tier === currentTier;
              const isFree = plan.tier === "free";
              const busy = busyTier === plan.tier;
              return (
                <Card key={plan.tier} style={{ gap: 14 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <View
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 13,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: withAlpha(c.ink, 0.06),
                      }}
                    >
                      <Feather name={meta.icon} size={20} color={c.ink} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3 }}>
                          {plan.name}
                        </Text>
                        {isCurrent ? <Badge label="Aktiv" color={c.ink} /> : null}
                      </View>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12.5, color: c.secondary, marginTop: 2 }}>
                        {plan.description || meta.tagline}
                      </Text>
                    </View>
                  </View>

                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, letterSpacing: -0.4 }}>
                    {isFree ? "Kostenlos" : price ? formatPrice(price) : "—"}
                  </Text>

                  <View style={{ gap: 8 }}>
                    {meta.features.map((f) => (
                      <View key={f} style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                        <Feather name="check" size={15} color={c.ink} style={{ marginTop: 2 }} />
                        <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 13.5, color: c.secondary, lineHeight: 19 }}>
                          {f}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {isCurrent ? (
                    <View
                      style={{
                        height: 50,
                        borderRadius: 14,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: withAlpha(c.ink, 0.06),
                      }}
                    >
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.secondary }}>
                        Dein aktueller Plan
                      </Text>
                    </View>
                  ) : isFree ? null : (
                    <Pressable
                      onPress={() => onSubscribe(plan)}
                      disabled={busyTier != null}
                      style={({ pressed }) => [
                        styles.subscribeBtn,
                        { backgroundColor: c.ink },
                        busyTier != null && { opacity: 0.6 },
                        pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
                      ]}
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>
                          {currentTier === "free"
                            ? `${plan.name} abonnieren`
                            : `Zu ${plan.name} wechseln`}
                        </Text>
                      )}
                    </Pressable>
                  )}
                </Card>
              );
            })}
          </View>
        )}

        {/* Invoices */}
        {invoices.length > 0 ? (
          <>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink, marginTop: 26, marginBottom: 12 }}>
              Rechnungen
            </Text>
            <Card style={{ paddingVertical: 6 }}>
              {invoices.map((inv, i) => (
                <Pressable
                  key={inv.id}
                  onPress={() => {
                    const link = inv.hostedInvoiceUrl ?? inv.invoicePdf;
                    if (link) {
                      tapFeedback();
                      WebBrowser.openBrowserAsync(link);
                    }
                  }}
                  style={[
                    styles.invoiceRow,
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
                      {inv.number ?? inv.id}
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
                      {inv.created
                        ? new Date(inv.created * 1000).toLocaleDateString("de-DE", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                        : ""}
                      {inv.status ? ` · ${inv.status}` : ""}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink, fontVariant: ["tabular-nums"] }}>
                    {inv.total != null
                      ? `${(inv.total / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${(inv.currency ?? "eur").toUpperCase() === "EUR" ? "€" : (inv.currency ?? "").toUpperCase()}`
                      : ""}
                  </Text>
                  <Feather name="external-link" size={16} color={c.tertiary} style={{ marginLeft: 10 }} />
                </Pressable>
              ))}
            </Card>
          </>
        ) : null}

        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 11,
            color: c.tertiary,
            textAlign: "center",
            marginTop: 20,
            lineHeight: 16,
          }}
        >
          Zahlungen, Rechnungen und Kündigungen werden sicher über Stripe abgewickelt.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  invoiceRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  subscribeBtn: {
    height: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
});
