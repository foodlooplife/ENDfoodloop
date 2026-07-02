import { Feather } from "@expo/vector-icons";
import {
  getGetBillingPlansQueryKey,
  getGetBillingSubscriptionQueryKey,
  getGetCoachSummaryQueryKey,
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
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/expo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Linking from "expo-linking";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge, Card, tapFeedback, withAlpha } from "@/components/ui";
import { showToast } from "@/components/StatusToast";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  billingActionForResult,
  CHECKOUT_TIMEOUT_MS,
  shouldArmUnlockAfterCheckout,
  shouldForegroundSync,
  shouldShowCheckoutTimeoutUI,
  shouldSurfaceSyncFailure,
} from "@/lib/billingSync";
import {
  TEST_PHASE_FREE_PLANS,
  FUTURE_PRICE_CENTS,
} from "@/lib/featureAccess";
import {
  UNLOCK_DISMISS_MS,
  parseSuccessParam,
  shouldRenderUnlockCard,
  shouldShowUnlockOnTierChange,
  unlockFeaturesFor,
} from "@/lib/unlockCard";
import { resolveOfflineEntitlement } from "@/lib/entitlementUtils";
import {
  isUnavailablePlanError,
  PAYMENT_WARNING_DISMISS_KEY,
  shouldShowPaymentFailedWarning,
  shouldShowPortalErrorToast,
} from "@/lib/warningLifecycle";
import {
  useSubscription,
  isRevenueCatConfigured,
  REVENUECAT_ENTITLEMENT_IDENTIFIER,
} from "@/lib/revenuecat";
import { track } from "@/lib/analytics";

const TIER_META: Record<
  EntitlementTier,
  { icon: React.ComponentProps<typeof Feather>["name"]; tagline: string; features: string[] }
> = {
  free: {
    icon: "circle",
    tagline: "Dein Einstieg in den Biological Score",
    features: [
      "Täglicher Biological Score (4 Säulen)",
      "7-Tage Score-Verlauf & täglicher Check-in",
      "5 Coach-Nachrichten pro Woche",
    ],
  },
  athlete: {
    icon: "zap",
    tagline: "Für ambitionierte Performance",
    features: [
      "Alles aus Free",
      "Voller AI-Coach — unbegrenzte Nachrichten",
      "30-Tage Score-Verlauf & HRV-Analyse",
      "Trainings-Kalibrierung & ACWR",
    ],
  },
  longevity: {
    icon: "award",
    tagline: "Maximale Tiefe für ein langes Leben",
    features: [
      "Alles aus Athlete",
      "90-Tage Score-Verlauf & Longevity-Protokolle",
      "Metabolismus-Fingerprint & Foto-Analyse",
      "Coach-Rollen & Laufpläne",
    ],
  },
  demo: {
    icon: "star",
    tagline: "Vollständiger Zugriff — Demo-Konto",
    features: [
      "Alle Features freigeschaltet",
      "Kein echtes Abonnement nötig",
      "Nur für Testzwecke",
    ],
  },
};

/**
 * Persisted marker that a Stripe checkout/portal browser session was opened
 * but the resulting entitlement sync has not yet completed. It survives an app
 * force-quit, so on the next launch (or whenever the membership screen regains
 * focus) we can re-run the sync and never leave the user stuck on a stale tier.
 */
const CHECKOUT_PENDING_KEY = "foodloop_checkout_pending_v1";

/**
 * Per-price persisted checkout session. When the user taps Subscribe we store
 * the Stripe checkout URL (namespaced by priceId) BEFORE opening the in-app
 * browser. If the app is force-quit while the browser is open, the in-memory
 * `busyTier` lock is lost — so on the next launch we surface a "Checkout
 * fortsetzen" card for that exact plan instead of a fresh Subscribe button,
 * re-opening the same session rather than risking a second checkout. The
 * server-side idempotency key already prevents a duplicate subscription; this
 * is the belt-and-suspenders client guard. Sessions older than 24 h are
 * treated as stale and discarded. The key is namespaced by priceId so an
 * upgrade from one plan to another tracks the right session.
 */
const CHECKOUT_SESSION_PREFIX = "foodloop_checkout_session_v1:";
const CHECKOUT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Persisted count of *consecutive* failed recovery syncs while a pending
 * checkout marker is still set. Survives relaunches so transient failures that
 * keep recurring across cold starts accumulate rather than resetting to zero on
 * every launch. Cleared the moment a sync succeeds. Once it crosses
 * `MAX_SILENT_SYNC_FAILS` the membership screen surfaces a dismissible
 * stale-tier notice instead of silently showing the old plan.
 */
const SYNC_FAIL_COUNT_KEY = "foodloop_checkout_sync_fails_v1";

const CACHED_TIER_KEY = "foodloop_billing_cached_tier_v1";
/**
 * Boolean flag: set to "1" the first time a server response confirms a premium
 * (athlete/longevity) tier. Never cleared — used as the server-authoritative
 * `hasEverBeenPremium` argument to `resolveOfflineEntitlement` so offline
 * graceful fallback is not inferred from a possibly-stale `cachedTier` alone.
 */
const EVER_PREMIUM_KEY = "foodloop_ever_premium_v1";

type PersistedCheckout = { url: string; returnUrl: string; ts: number };

const sessionKeyFor = (priceId: string) => `${CHECKOUT_SESSION_PREFIX}${priceId}`;

function UnlockCard({
  tier,
  planName,
  onDismiss,
}: {
  tier: EntitlementTier;
  planName: string;
  onDismiss: () => void;
}) {
  const c = useColors();
  const opacity = useRef(new Animated.Value(0)).current;
  const features = unlockFeaturesFor(tier);

  useEffect(() => {
    Animated.timing(opacity, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();

    const timer = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }).start(onDismiss);
    }, UNLOCK_DISMISS_MS);

    return () => clearTimeout(timer);
  }, [opacity, onDismiss]);

  return (
    <Animated.View style={{ opacity, marginBottom: 16 }}>
      <Pressable
        onPress={() => {
          tapFeedback();
          Animated.timing(opacity, {
            toValue: 0,
            duration: 200,
            useNativeDriver: true,
          }).start(onDismiss);
        }}
      >
        <View
          style={{
            backgroundColor: c.ink,
            borderRadius: 18,
            padding: 20,
            gap: 12,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                backgroundColor: withAlpha("#FFFFFF", 0.15),
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Feather name="unlock" size={18} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontFamily: "Inter_700Bold",
                  fontSize: 16,
                  color: "#fff",
                  letterSpacing: -0.3,
                }}
              >
                Willkommen bei {planName}!
              </Text>
              <Text
                style={{
                  fontFamily: "Inter_400Regular",
                  fontSize: 12,
                  color: withAlpha("#FFFFFF", 0.65),
                  marginTop: 2,
                }}
              >
                Diese Features sind jetzt freigeschaltet:
              </Text>
            </View>
            <Feather name="x" size={16} color={withAlpha("#FFFFFF", 0.5)} />
          </View>

          <View style={{ gap: 8 }}>
            {features.map((f) => (
              <View
                key={f}
                style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}
              >
                <View
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 6,
                    backgroundColor: withAlpha("#FFFFFF", 0.15),
                    alignItems: "center",
                    justifyContent: "center",
                    marginTop: 1,
                  }}
                >
                  <Feather name="check" size={12} color="#fff" />
                </View>
                <Text
                  style={{
                    flex: 1,
                    fontFamily: "Inter_500Medium",
                    fontSize: 13.5,
                    color: withAlpha("#FFFFFF", 0.9),
                    lineHeight: 20,
                  }}
                >
                  {f}
                </Text>
              </View>
            ))}
          </View>

          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 11,
              color: withAlpha("#FFFFFF", 0.4),
              textAlign: "center",
              marginTop: 2,
            }}
          >
            Tippe zum Schließen
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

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
  const monthly = plan.prices.find((p) => p.interval === "month");
  if (monthly) return monthly;
  return plan.prices[0];
}

/**
 * POST /api/billing/iap/sync — call this after a RevenueCat native purchase
 * to eagerly reconcile the entitlement without waiting for the webhook.
 * Uses `customFetch` from api-client-react so the base URL and auth header
 * are applied automatically.
 */
function useIapSync() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();
  return useMutation({
    mutationFn: async () => {
      const base = process.env.EXPO_PUBLIC_DOMAIN
        ? `https://${process.env.EXPO_PUBLIC_DOMAIN}`
        : "";
      const token = await getToken();
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const resp = await fetch(`${base}/api/billing/iap/sync`, {
        method: "POST",
        headers,
      });
      if (!resp.ok) throw new Error("iap_sync_failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getGetBillingPlansQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetBillingSubscriptionQueryKey() });
    },
  });
}

export default function MembershipScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ success?: string }>();

  const plansQuery = useGetBillingPlans();
  const subQuery = useGetBillingSubscription();
  const checkout = useCreateBillingCheckout();
  const portal = useCreateBillingPortal();
  const syncEntitlement = useSyncBillingEntitlement();
  const iapSync = useIapSync();

  // RevenueCat native IAP hook (no-op when RC not configured).
  const rcSubscription = useSubscription();

  const {
    selectedTier: testSelectedTier,
    isTestPlan,
    setSelectedTier,
  } = useFoodLoop();

  const [busyTier, setBusyTier] = useState<EntitlementTier | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showUnlock, setShowUnlock] = useState(false);
  // Set once the recovery sync has failed enough consecutive times that the
  // user would otherwise be stuck on a stale tier with no explanation. Drives
  // the dismissible stale-tier notice.
  const [syncFailed, setSyncFailed] = useState(false);
  // Once the user explicitly dismisses the stale-tier notice we don't auto
  // re-surface it on the next background recovery failure — only a manual retry
  // (or a success) resets this. Avoids the card flapping back after every
  // foreground resume the user clearly chose to ignore.
  const syncFailDismissedRef = useRef(false);
  // Resumable checkout sessions keyed by priceId — populated from AsyncStorage
  // on mount/resume so an interrupted (force-quit) checkout shows a "Checkout
  // fortsetzen" card instead of a fresh Subscribe button.
  const [resumable, setResumable] = useState<Record<string, PersistedCheckout>>({});
  // Guards the recovery sync so a focus + AppState "active" burst (or repeated
  // resumes) can't fire overlapping syncs.
  const recoveringRef = useRef(false);
  // One-time latch so the unlock card only ever shows once per upgrade. Both
  // the ?success=1 router param and the native checkout sync can trigger it, and
  // navigating away/back re-mounts this screen with the same restored params —
  // this guards against any of those re-showing the card after it was dismissed.
  const unlockShownRef = useRef(false);
  // Tracks the previous AppState value so shouldForegroundSync can detect a
  // genuine background→foreground transition (not just "active" on first mount).
  const prevAppStateRef = useRef<string>(AppState.currentState);
  // Tracks the last server-confirmed tier so shouldShowUnlockOnTierChange can
  // detect an upgrade happening mid-session (e.g. payment completes while the
  // membership screen is open).
  const prevTierRef = useRef<EntitlementTier | null>(null);
  // Last dismissed payment-failed invoice ID, loaded from AsyncStorage on mount
  // and updated when the user dismisses the banner.
  const [paymentWarnDismissedFor, setPaymentWarnDismissedFor] = useState<string | null>(null);
  // Last server-confirmed tier persisted to AsyncStorage so resolveOfflineEntitlement
  // can show a meaningful fallback when the plans query fails offline.
  const [cachedTier, setCachedTier] = useState<string | null>(null);
  // Server-authoritative flag: set permanently once a server response confirms
  // a paid tier. Passed to resolveOfflineEntitlement so never-premium users
  // always fall back to "free" even when cachedTier is somehow non-null.
  const [hasEverBeenPremium, setHasEverBeenPremium] = useState(false);
  // Becomes true after CHECKOUT_TIMEOUT_MS while the checkout browser is open,
  // surfacing a "Zurück" escape hatch. Cleared in the onSubscribe finally block.
  const [checkoutTimedOut, setCheckoutTimedOut] = useState(false);
  // Holds the active checkout timer handle so it can be cancelled on return.
  const checkoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerUnlock = useCallback(() => {
    if (unlockShownRef.current) return;
    unlockShownRef.current = true;
    setShowUnlock(true);
  }, []);

  // Reactively detect the ?success=1 param — it can arrive after mount
  // when the membership screen is already open during checkout.
  useEffect(() => {
    if (parseSuccessParam(params.success)) {
      triggerUnlock();
      // Clear the param immediately so it isn't restored (and re-triggered)
      // when the user navigates away from /membership and back again.
      router.setParams({ success: undefined });
    }
  }, [params.success, triggerUnlock, router]);

  const configured = plansQuery.data?.configured ?? false;
  // When the plans query fails (network down) resolve a graceful offline tier
  // rather than always falling back to "free" and potentially blocking a paying
  // user. resolveOfflineEntitlement honours the last server-confirmed tier from
  // AsyncStorage when hasEverBeenPremium is true.
  const currentTier: EntitlementTier =
    (plansQuery.data?.currentTier ??
    (plansQuery.isError
      ? resolveOfflineEntitlement(cachedTier, hasEverBeenPremium)
      : "free")) as EntitlementTier;
  const plans = plansQuery.data?.plans ?? [];
  const subscription = subQuery.data?.subscription ?? null;
  const invoices = subQuery.data?.invoices ?? [];
  const isPastDue =
    subscription?.status === "past_due" || subscription?.status === "unpaid";

  // Derive the latest open (failed/unpaid) invoice ID so the payment-warning
  // banner can be dismissed per-invoice rather than globally.
  const latestFailedInvoiceId =
    isPastDue
      ? ((invoices.find((inv) => (inv as { status?: string }).status === "open")?.id) ?? null)
      : null;
  // shouldShowPaymentFailedWarning: shows the banner for a new failure, hides
  // it if the user already dismissed the same invoice ID, re-shows for any new
  // invoice that comes in afterwards.
  // When a specific invoice ID is known use per-invoice dismiss (tapping "X"
  // genuinely hides the banner for that invoice even though isPastDue stays
  // true). Only fall back to the raw isPastDue flag when no invoice ID is yet
  // available (e.g. invoices still loading or none returned by the API).
  const showPaymentBanner = latestFailedInvoiceId
    ? shouldShowPaymentFailedWarning(latestFailedInvoiceId, paymentWarnDismissedFor)
    : isPastDue;

  const refresh = useCallback(() => {
    // `refetchType: "all"` forces even *inactive* (currently unmounted) queries
    // to refetch immediately, not just be marked stale. The coach-summary query
    // backs `useEntitlement`, which gates every premium surface across the app
    // (pillar feature locks via UpgradeGate, the AI Coach, etc.). Without this,
    // a mid-cycle downgrade would only refetch the screens that happen to be
    // mounted (the membership screen) and leave the coach/pillar screens showing
    // a stale "Athlete/Longevity" tier until they remount or the app cold-starts.
    queryClient.invalidateQueries({
      queryKey: getGetBillingPlansQueryKey(),
      refetchType: "all",
    });
    queryClient.invalidateQueries({
      queryKey: getGetBillingSubscriptionQueryKey(),
      refetchType: "all",
    });
    queryClient.invalidateQueries({
      queryKey: getGetCoachSummaryQueryKey(),
      refetchType: "all",
    });
  }, [queryClient]);

  /**
   * After the checkout browser session closes, we call POST /billing/sync
   * which queries the Stripe API directly (not the webhook-synced local DB).
   * This eliminates the race condition where the webhook hasn't arrived yet,
   * which would leave the user seeing "Free" after a successful payment.
   * We fall back to a plain cache invalidation if the sync call fails.
   * Also shows the unlock card immediately on the native checkout path,
   * independent of router param timing.
   */
  const syncAndRefresh = useCallback(async () => {
    setSyncing(true);
    let syncSucceeded = false;
    try {
      await syncEntitlement.mutateAsync();
      syncSucceeded = true;
      refresh();
    } catch {
      refresh();
    } finally {
      setSyncing(false);
      if (syncSucceeded) {
        // Sync succeeded — the entitlement is now fresh. Clear the pending
        // marker so we don't re-sync forever on every focus/resume, reset the
        // consecutive-failure count, and dismiss any stale-tier notice.
        await AsyncStorage.removeItem(CHECKOUT_PENDING_KEY).catch(() => {});
        await AsyncStorage.removeItem(SYNC_FAIL_COUNT_KEY).catch(() => {});
        syncFailDismissedRef.current = false;
        setSyncFailed(false);
      } else {
        // Sync failed. Keep the pending marker set so the recovery sync retries
        // on the next relaunch/foreground. Bump the persisted consecutive
        // failure count and, once it crosses the threshold, surface the
        // dismissible stale-tier notice instead of leaving the user stuck on a
        // silent old tier.
        let count = 0;
        try {
          const raw = await AsyncStorage.getItem(SYNC_FAIL_COUNT_KEY);
          const parsed = raw ? parseInt(raw, 10) : 0;
          count = Number.isFinite(parsed) ? parsed : 0;
        } catch {
          count = 0;
        }
        count += 1;
        await AsyncStorage.setItem(SYNC_FAIL_COUNT_KEY, String(count)).catch(
          () => {},
        );
        if (shouldSurfaceSyncFailure(count) && !syncFailDismissedRef.current) {
          setSyncFailed(true);
        }
      }

      // Arm the unlock confirmation as soon as checkout completes. We only reach
      // syncAndRefresh after a confirmed successful checkout return (the "sync"
      // branch of openInBrowser) or a recovered pending checkout — i.e. a real
      // payment — so we pass "success" here. The celebration is armed REGARDLESS
      // of whether the eager sync just succeeded (`syncSucceeded`): a sync error
      // is a read hiccup, not a failed payment, and suppressing the card on it
      // would wrongly hide a genuine upgrade. The render gate
      // `shouldRenderUnlockCard` still keeps the card hidden until `currentTier`
      // is a server-confirmed paid tier. Latched via triggerUnlock so a later
      // focus/resume recovery sync can't re-show it.
      if (shouldArmUnlockAfterCheckout("success", syncSucceeded)) {
        triggerUnlock();
      }
    }
  }, [syncEntitlement, refresh, triggerUnlock]);

  /**
   * Drop a persisted checkout session for a single price (both from storage and
   * the in-memory map). Called once a checkout completes or is cancelled so the
   * "Checkout fortsetzen" card disappears.
   */
  const clearCheckoutSession = useCallback(async (priceId: string) => {
    await AsyncStorage.removeItem(sessionKeyFor(priceId)).catch(() => {});
    setResumable((prev) => {
      if (!(priceId in prev)) return prev;
      const next = { ...prev };
      delete next[priceId];
      return next;
    });
  }, []);

  /**
   * Load all persisted checkout sessions, dropping any that are stale (>24 h)
   * or malformed. Runs on mount and on every foreground transition so a
   * checkout interrupted by a force-quit re-surfaces as a resume card.
   */
  const loadResumableSessions = useCallback(async () => {
    let keys: readonly string[] = [];
    try {
      keys = await AsyncStorage.getAllKeys();
    } catch {
      return;
    }
    const sessionKeys = keys.filter((k) => k.startsWith(CHECKOUT_SESSION_PREFIX));
    if (sessionKeys.length === 0) {
      setResumable((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }
    let entries: readonly [string, string | null][] = [];
    try {
      entries = await AsyncStorage.multiGet(sessionKeys);
    } catch {
      return;
    }
    const now = Date.now();
    const next: Record<string, PersistedCheckout> = {};
    const expired: string[] = [];
    for (const [key, val] of entries) {
      const priceId = key.slice(CHECKOUT_SESSION_PREFIX.length);
      if (!val) {
        expired.push(key);
        continue;
      }
      try {
        const parsed = JSON.parse(val) as PersistedCheckout;
        if (
          parsed &&
          typeof parsed.url === "string" &&
          typeof parsed.ts === "number" &&
          now - parsed.ts < CHECKOUT_SESSION_TTL_MS
        ) {
          next[priceId] = parsed;
        } else {
          expired.push(key);
        }
      } catch {
        expired.push(key);
      }
    }
    if (expired.length) await AsyncStorage.multiRemove(expired).catch(() => {});
    setResumable(next);
  }, []);

  const openInBrowser = useCallback(
    async (url: string, returnUrl: string, priceId?: string) => {
      // Persist that a billing session is in-flight BEFORE handing control to
      // the external browser. If the app is force-quit while Stripe is open or
      // mid-sync, this marker survives and triggers a recovery sync on relaunch.
      await AsyncStorage.setItem(CHECKOUT_PENDING_KEY, "1").catch(() => {});
      if (Platform.OS === "web") {
        window.location.href = url;
        return;
      }
      const result = await WebBrowser.openAuthSessionAsync(url, returnUrl);
      // The browser closed (completed or cancelled), so this checkout session is
      // no longer in-flight — drop its resume card.
      if (priceId) await clearCheckoutSession(priceId);
      // On success (checkout completed OR portal change saved) the browser was
      // redirected to our custom scheme. Run the direct-Stripe sync to pick up
      // the new/changed subscription immediately, before the webhook fires.
      // On cancel/dismiss (user closed without action), just refresh from cache.
      if (billingActionForResult(result.type) === "sync") {
        await syncAndRefresh();
      } else {
        // User dismissed without completing — no pending sync to recover.
        await AsyncStorage.removeItem(CHECKOUT_PENDING_KEY).catch(() => {});
        refresh();
      }
    },
    [refresh, syncAndRefresh, clearCheckoutSession],
  );

  /**
   * Recovery for an interrupted checkout. If the app was force-quit while the
   * Stripe browser was open or while POST /billing/sync was in flight, the
   * in-memory `syncing` state and any optimistic cache update are lost, but the
   * persisted CHECKOUT_PENDING_KEY marker survives. On mount (relaunch) and
   * whenever the app returns to the foreground, re-run the sync so the
   * membership screen never gets stuck showing a stale tier.
   */
  const recoverPendingCheckout = useCallback(async () => {
    if (recoveringRef.current) return;
    let pending: string | null = null;
    try {
      pending = await AsyncStorage.getItem(CHECKOUT_PENDING_KEY);
    } catch {
      pending = null;
    }
    if (pending !== "1") return;
    recoveringRef.current = true;
    try {
      await syncAndRefresh();
    } finally {
      recoveringRef.current = false;
    }
  }, [syncAndRefresh]);

  /**
   * On mount/resume, surface the stale-tier notice immediately if a pending
   * checkout marker is still set AND prior sessions already accumulated enough
   * consecutive failures — so the user gets the explanation right away instead
   * of waiting for the in-flight recovery sync to fail once more first. A
   * concurrent successful recovery clears it again.
   */
  const loadSyncFailureState = useCallback(async () => {
    if (syncFailDismissedRef.current) return;
    let pending: string | null = null;
    let raw: string | null = null;
    try {
      pending = await AsyncStorage.getItem(CHECKOUT_PENDING_KEY);
      raw = await AsyncStorage.getItem(SYNC_FAIL_COUNT_KEY);
    } catch {
      return;
    }
    if (pending !== "1") return;
    const parsed = raw ? parseInt(raw, 10) : 0;
    const count = Number.isFinite(parsed) ? parsed : 0;
    if (shouldSurfaceSyncFailure(count)) setSyncFailed(true);
  }, []);

  useEffect(() => {
    // Run once on mount (covers the relaunch-after-kill case) and again every
    // time the app transitions back to "active".
    loadSyncFailureState();
    recoverPendingCheckout();
    loadResumableSessions();
    const sub = AppState.addEventListener("change", (state) => {
      const wasBackground = prevAppStateRef.current !== "active";
      prevAppStateRef.current = state;
      if (shouldForegroundSync(state, wasBackground)) {
        loadSyncFailureState();
        recoverPendingCheckout();
        loadResumableSessions();
      }
    });
    return () => sub.remove();
  }, [recoverPendingCheckout, loadResumableSessions, loadSyncFailureState]);

  // Load persisted billing state from AsyncStorage on mount:
  // - the last server-confirmed tier (for offline fallback via resolveOfflineEntitlement)
  // - the last dismissed payment-warning invoice ID (for per-invoice dismiss logic)
  useEffect(() => {
    AsyncStorage.multiGet([CACHED_TIER_KEY, PAYMENT_WARNING_DISMISS_KEY, EVER_PREMIUM_KEY])
      .then(([[, tier], [, dismissed], [, everPremium]]) => {
        if (tier) setCachedTier(tier);
        if (dismissed) setPaymentWarnDismissedFor(dismissed);
        if (everPremium === "1") setHasEverBeenPremium(true);
      })
      .catch(() => {});
  }, []);

  // Persist the current tier whenever it changes to a server-confirmed value
  // so resolveOfflineEntitlement has a fresh baseline on the next offline launch.
  // Also fire shouldShowUnlockOnTierChange so an upgrade detected mid-session
  // (while the membership screen is open) triggers the unlock celebration.
  useEffect(() => {
    const newTier = plansQuery.data?.currentTier;
    if (!newTier) return;
    AsyncStorage.setItem(CACHED_TIER_KEY, newTier).catch(() => {});
    setCachedTier(newTier);
    // Persist the server-authoritative "ever been premium" flag the first time
    // the server confirms a paid tier. Never cleared — downgrade syncs update
    // cachedTier to "free" but this flag stays true so offline graceful access
    // is preserved for users who genuinely held a paid tier in the past.
    if (newTier === "athlete" || newTier === "longevity") {
      setHasEverBeenPremium(true);
      AsyncStorage.setItem(EVER_PREMIUM_KEY, "1").catch(() => {});
    }
    if (prevTierRef.current !== null && prevTierRef.current !== newTier) {
      if (shouldShowUnlockOnTierChange(prevTierRef.current, newTier)) {
        triggerUnlock();
      }
    }
    prevTierRef.current = newTier;
  }, [plansQuery.data?.currentTier, triggerUnlock]);

  /**
   * Manual "Erneut versuchen" — re-runs the direct-Stripe recovery sync from the
   * stale-tier notice. Clears the dismissal latch so the notice can re-surface
   * if this attempt also fails.
   */
  const onRetrySync = useCallback(() => {
    if (syncing) return;
    tapFeedback();
    syncFailDismissedRef.current = false;
    syncAndRefresh();
  }, [syncing, syncAndRefresh]);

  /**
   * Dismiss the stale-tier notice. Keeps the pending marker and failure count
   * intact (background recovery still retries) but won't auto-re-surface the
   * card until a manual retry or a successful sync.
   */
  const onDismissSyncFailure = useCallback(() => {
    tapFeedback();
    syncFailDismissedRef.current = true;
    setSyncFailed(false);
  }, []);

  /**
   * Native IAP purchase via RevenueCat (iOS / Android).
   * After purchase succeeds, POST /billing/iap/sync reconciles the server DB
   * so the Biological Score gates and server-side features unlock immediately.
   */
  const onNativePurchase = useCallback(
    async (tier: EntitlementTier) => {
      tapFeedback();
      setError(null);
      setBusyTier(tier);
      try {
        // Find the matching RC package by tier name in the product identifier.
        const pkg = rcSubscription.currentPackages.find((p) => {
          const id = p.product.identifier.toLowerCase();
          return tier === "longevity" ? id.includes("longevity") : id.includes("athlete");
        }) ?? rcSubscription.currentPackages[0];

        if (!pkg) {
          setError("Kein Angebot verfügbar. Bitte erneut versuchen.");
          return;
        }

        await rcSubscription.purchase(pkg);

        // Eagerly sync entitlement to the server.
        setSyncing(true);
        try {
          await iapSync.mutateAsync();
        } catch {
          refresh();
        } finally {
          setSyncing(false);
        }
      } catch (err: unknown) {
        // User cancelled — don't show an error.
        const code = (err as { userCancelled?: boolean })?.userCancelled;
        if (!code) {
          setError("Kauf fehlgeschlagen. Bitte erneut versuchen.");
        }
      } finally {
        setBusyTier(null);
      }
    },
    [rcSubscription, iapSync, refresh],
  );

  const onSubscribe = useCallback(
    async (plan: BillingPlan) => {
      // On native iOS/Android with RC configured, use the native IAP path.
      if (Platform.OS !== "web" && isRevenueCatConfigured()) {
        await onNativePurchase(plan.tier);
        return;
      }

      // Web / no RC → Stripe checkout.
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
        // Persist the session URL (namespaced by priceId) BEFORE opening the
        // browser so a force-quit mid-flow leaves us a resume card on relaunch.
        await AsyncStorage.setItem(
          sessionKeyFor(price.id),
          JSON.stringify({ url, returnUrl: appTarget, ts: Date.now() } satisfies PersistedCheckout),
        ).catch(() => {});
        setResumable((prev) => ({ ...prev, [price.id]: { url, returnUrl: appTarget, ts: Date.now() } }));
        // Start a 30 s watchdog: if the checkout browser is still open after
        // CHECKOUT_TIMEOUT_MS, surface the "Zurück" escape hatch so the user
        // is not permanently blocked by a stuck WebView.
        // shouldShowCheckoutTimeoutUI guards the threshold so it can be adjusted
        // or tested independently of the timer interval.
        const startedAt = Date.now();
        checkoutTimerRef.current = setTimeout(() => {
          if (shouldShowCheckoutTimeoutUI(Date.now() - startedAt)) {
            setCheckoutTimedOut(true);
          }
        }, CHECKOUT_TIMEOUT_MS);
        await openInBrowser(url, appTarget, price.id);
      } catch (err: unknown) {
        // Detect "price_unavailable" errors from the checkout API (the selected
        // price was deactivated in Stripe) and show a specific German-language
        // message rather than the generic retry prompt.
        const apiError = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
        if (isUnavailablePlanError(apiError)) {
          setError("Dieser Plan ist derzeit nicht verfügbar. Bitte kontaktiere uns oder wähle einen anderen Plan.");
        } else {
          setError("Checkout konnte nicht gestartet werden. Bitte erneut versuchen.");
        }
      } finally {
        // Cancel the watchdog and reset its UI state regardless of outcome.
        if (checkoutTimerRef.current !== null) {
          clearTimeout(checkoutTimerRef.current);
          checkoutTimerRef.current = null;
        }
        setCheckoutTimedOut(false);
        setBusyTier(null);
      }
    },
    [checkout, openInBrowser, onNativePurchase],
  );

  /**
   * Re-open a checkout that was interrupted by a force-quit. Reuses the exact
   * same persisted Stripe session URL rather than creating a new checkout, so
   * the user lands back in the original flow (and the server idempotency key
   * still guards against duplicate subscriptions).
   */
  const onResume = useCallback(
    async (plan: BillingPlan, priceId: string, session: PersistedCheckout) => {
      tapFeedback();
      setError(null);
      setBusyTier(plan.tier);
      try {
        await openInBrowser(session.url, session.returnUrl, priceId);
      } catch {
        setError("Checkout konnte nicht fortgesetzt werden. Bitte erneut versuchen.");
      } finally {
        setBusyTier(null);
      }
    },
    [openInBrowser],
  );

  const onDiscardResume = useCallback(
    (priceId: string) => {
      tapFeedback();
      clearCheckoutSession(priceId);
    },
    [clearCheckoutSession],
  );

  /**
   * "Käufe wiederherstellen":
   *  - On native + RC configured: restore via RC SDK → sync to server.
   *  - Elsewhere: re-sync from Stripe directly.
   */
  const onRestore = useCallback(async () => {
    tapFeedback();
    setError(null);
    setRestoring(true);
    try {
      if (Platform.OS !== "web" && isRevenueCatConfigured()) {
        await rcSubscription.restore();
        // Sync the restored entitlement to the server.
        await iapSync.mutateAsync();
      } else {
        await syncEntitlement.mutateAsync();
        refresh();
      }
    } catch {
      setError("Wiederherstellung fehlgeschlagen. Bitte erneut versuchen.");
    } finally {
      setRestoring(false);
    }
  }, [rcSubscription, iapSync, syncEntitlement, refresh]);

  // Dismiss the payment-failure warning banner for the current invoice.
  // Persists the invoice ID so a new invoice (different ID) still re-shows
  // the banner on the next sync, while the same invoice stays hidden.
  const onDismissPaymentWarning = useCallback(async () => {
    if (!latestFailedInvoiceId) return;
    setPaymentWarnDismissedFor(latestFailedInvoiceId);
    await AsyncStorage.setItem(PAYMENT_WARNING_DISMISS_KEY, latestFailedInvoiceId).catch(() => {});
  }, [latestFailedInvoiceId]);

  const onManage = useCallback(async () => {
    tapFeedback();
    setError(null);
    setBusyTier(currentTier);
    try {
      const appTarget = Linking.createURL("/membership");
      const { url } = await portal.mutateAsync({ data: { returnUrl: appTarget } });
      await openInBrowser(url, appTarget);
    } catch (err: unknown) {
      // Use a toast for portal errors (transient, non-blocking) rather than an
      // inline error that persists and looks broken. shouldShowPortalErrorToast
      // returns true whenever an error is present — kept as a decision function
      // so future logic (e.g. retry budget, specific error codes) can be added
      // without changing call sites.
      if (shouldShowPortalErrorToast(err as Error)) {
        showToast({ message: "Verwaltung konnte nicht geöffnet werden. Bitte erneut versuchen." });
      } else {
        setError("Verwaltung konnte nicht geöffnet werden. Bitte erneut versuchen.");
      }
    } finally {
      setBusyTier(null);
    }
  }, [portal, currentTier, openInBrowser]);

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const isNativeIap = Platform.OS !== "web" && isRevenueCatConfigured();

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
          {isTestPlan && TEST_PHASE_FREE_PLANS
            ? "Alle Pläne sind während der Testphase kostenlos — wechsle jederzeit."
            : "Wähle den Plan, der zu deinen Zielen passt. Jederzeit kündbar."}
        </Text>

        {isTestPlan && TEST_PHASE_FREE_PLANS ? (
          <Card style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                backgroundColor: c.ink,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Feather name="gift" size={18} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
                Testphase · €0 / Monat
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 2, lineHeight: 17 }}>
                Alle Pläne sind gratis — Preise gelten nach der Testphase.
              </Text>
            </View>
          </Card>
        ) : null}

        {/* Post-upgrade unlock confirmation card */}
        {shouldRenderUnlockCard(showUnlock, currentTier) ? (
          <View style={{ marginTop: 18 }}>
            <UnlockCard
              tier={currentTier}
              planName={
                plans.find((p) => p.tier === currentTier)?.name ??
                (currentTier === "athlete" ? "Athlete" : "Longevity")
              }
              onDismiss={() => setShowUnlock(false)}
            />
          </View>
        ) : null}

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
            {isTestPlan && TEST_PHASE_FREE_PLANS
              ? (plans.find((p) => p.tier === testSelectedTier)?.name ??
                  (testSelectedTier === "free" ? "Free" : testSelectedTier === "athlete" ? "Athlete" : "Longevity"))
              : (plans.find((p) => p.tier === currentTier)?.name ??
                  (currentTier === "free" ? "Free" : currentTier))}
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
          {currentTier !== "free" && !isNativeIap ? (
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

        {/* Past-due / unpaid payment failure banner (Stripe only).
            showPaymentBanner uses shouldShowPaymentFailedWarning for per-invoice
            dismiss: tapping "Schließen" hides the banner for THIS invoice ID only;
            a new invoice.payment_failed event (different ID) re-shows the banner
            on the next foreground sync. Falls back to isPastDue when no invoice
            ID is available yet (e.g. invoices still loading). */}
        {showPaymentBanner && !isNativeIap ? (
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
              {latestFailedInvoiceId ? (
                <Pressable
                  onPress={(e) => { e.stopPropagation?.(); void onDismissPaymentWarning(); }}
                  hitSlop={12}
                  style={{ padding: 4 }}
                >
                  <Feather name="x" size={16} color={withAlpha("#FFFFFF", 0.6)} />
                </Pressable>
              ) : null}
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

        {/* Persistent recovery-sync failure notice. Surfaces only after several
            consecutive failed background syncs so the user understands why the
            tier may look stale, with a manual retry and a dismiss action. */}
        {syncFailed && !syncing ? (
          <Card style={{ marginTop: 12, gap: 12 }}>
            <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
              <Feather name="refresh-cw" size={18} color={c.ink} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontFamily: "Inter_600SemiBold",
                    fontSize: 14,
                    color: c.ink,
                    lineHeight: 20,
                  }}
                >
                  Abo konnte nicht aktualisiert werden
                </Text>
                <Text
                  style={{
                    fontFamily: "Inter_400Regular",
                    fontSize: 13,
                    color: c.secondary,
                    lineHeight: 19,
                    marginTop: 2,
                  }}
                >
                  Wir konnten dein Abo nicht aktualisieren — bitte später erneut versuchen.
                </Text>
              </View>
              <Pressable
                onPress={onDismissSyncFailure}
                hitSlop={8}
                style={{ padding: 2 }}
                accessibilityRole="button"
                accessibilityLabel="Meldung ausblenden"
              >
                <Feather name="x" size={16} color={c.tertiary} />
              </Pressable>
            </View>
            <Pressable
              onPress={onRetrySync}
              disabled={syncing}
              style={({ pressed }) => [
                {
                  alignSelf: "flex-start",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  paddingVertical: 10,
                  paddingHorizontal: 16,
                  borderRadius: 12,
                  backgroundColor: c.ink,
                },
                pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
              ]}
            >
              <Feather name="refresh-cw" size={15} color="#fff" />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>
                Erneut versuchen
              </Text>
            </Pressable>
          </Card>
        ) : null}

        {!configured && !isNativeIap ? (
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
              const isCurrent = isTestPlan && TEST_PHASE_FREE_PLANS
                ? plan.tier === testSelectedTier
                : plan.tier === currentTier;
              const isFree = plan.tier === "free";
              const busy = busyTier === plan.tier;
              const resumeSession = price ? resumable[price.id] : undefined;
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
                    {isFree
                      ? "Kostenlos"
                      : isNativeIap
                        ? (rcSubscription.currentPackages
                            .find((p) => {
                              const id = p.product.identifier.toLowerCase();
                              return plan.tier === "longevity"
                                ? id.includes("longevity")
                                : id.includes("athlete");
                            })
                            ?.product.priceString ?? (price ? formatPrice(price) : "—"))
                        : price
                          ? formatPrice(price)
                          : "—"}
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
                  ) : isFree && !(isTestPlan && TEST_PHASE_FREE_PLANS) ? null : resumeSession && price && !(isTestPlan && TEST_PHASE_FREE_PLANS) ? (
                    <View style={{ gap: 10 }}>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "flex-start",
                          gap: 10,
                          padding: 12,
                          borderRadius: 12,
                          backgroundColor: withAlpha(c.ink, 0.06),
                        }}
                      >
                        <Feather name="clock" size={16} color={c.ink} style={{ marginTop: 1 }} />
                        <Text
                          style={{
                            flex: 1,
                            fontFamily: "Inter_500Medium",
                            fontSize: 12.5,
                            color: c.secondary,
                            lineHeight: 18,
                          }}
                        >
                          Du hast einen Checkout für diesen Plan begonnen. Setze ihn dort fort, wo du
                          aufgehört hast.
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => onResume(plan, price.id, resumeSession)}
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
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                            <Feather name="refresh-cw" size={15} color="#fff" />
                            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>
                              Checkout fortsetzen
                            </Text>
                          </View>
                        )}
                      </Pressable>
                      <Pressable
                        onPress={() => onDiscardResume(price.id)}
                        disabled={busyTier != null}
                        style={{ alignSelf: "center", paddingVertical: 6, paddingHorizontal: 12 }}
                      >
                        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>
                          Neu starten
                        </Text>
                      </Pressable>
                    </View>
                  ) : isTestPlan && TEST_PHASE_FREE_PLANS ? (
                    <Pressable
                      onPress={() => {
                        tapFeedback();
                        setSelectedTier(plan.tier as "free" | "athlete" | "longevity");
                        track("test_plan_switched", { tier: plan.tier });
                        const futureCents = plan.tier !== "free"
                          ? FUTURE_PRICE_CENTS[plan.tier as "athlete" | "longevity"]
                          : null;
                        showToast({
                          message: futureCents
                            ? `${plan.name} aktiviert · €0 Testphase (später €${(futureCents / 100).toFixed(2).replace(".", ",")})`
                            : `${plan.name} aktiviert`,
                          icon: "check-circle",
                        });
                      }}
                      style={({ pressed }) => [
                        styles.subscribeBtn,
                        { backgroundColor: c.ink },
                        pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
                      ]}
                    >
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>
                        Kostenlos wechseln
                      </Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={() => void onSubscribe(plan)}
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
                  {/* Checkout timeout escape hatch: after CHECKOUT_TIMEOUT_MS the
                      browser is considered stuck. The user can tap here to reset
                      the busy lock and return to the plan cards without waiting. */}
                  {checkoutTimedOut && busy ? (
                    <Pressable
                      onPress={() => {
                        if (checkoutTimerRef.current !== null) {
                          clearTimeout(checkoutTimerRef.current);
                          checkoutTimerRef.current = null;
                        }
                        setCheckoutTimedOut(false);
                        setBusyTier(null);
                      }}
                      style={{ alignSelf: "center", paddingVertical: 8, paddingHorizontal: 12 }}
                    >
                      <Text
                        style={{
                          fontFamily: "Inter_400Regular",
                          fontSize: 13,
                          color: c.secondary,
                          textAlign: "center",
                        }}
                      >
                        Checkout scheint zu hängen · Zurück
                      </Text>
                    </Pressable>
                  ) : null}
                </Card>
              );
            })}
          </View>
        )}

        {/* Invoices (Stripe only) */}
        {invoices.length > 0 && !isNativeIap ? (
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

        {/* Restore purchases */}
        {(configured || isNativeIap) ? (
          <Pressable
            onPress={() => void onRestore()}
            disabled={restoring || busyTier != null || syncing}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              marginTop: 24,
              paddingVertical: 14,
              opacity: pressed || restoring ? 0.6 : 1,
            })}
          >
            {restoring ? (
              <ActivityIndicator size="small" color={c.secondary} />
            ) : (
              <Feather name="refresh-cw" size={14} color={c.secondary} />
            )}
            <Text
              style={{
                fontFamily: "Inter_500Medium",
                fontSize: 13,
                color: c.secondary,
              }}
            >
              {restoring ? "Wird wiederhergestellt…" : "Käufe wiederherstellen"}
            </Text>
          </Pressable>
        ) : null}

        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 11,
            color: c.tertiary,
            textAlign: "center",
            marginTop: (configured || isNativeIap) ? 8 : 20,
            lineHeight: 16,
          }}
        >
          {isNativeIap
            ? "Zahlungen werden über den App Store abgewickelt."
            : "Zahlungen, Rechnungen und Kündigungen werden sicher über Stripe abgewickelt."}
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
