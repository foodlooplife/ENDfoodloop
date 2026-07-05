import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import * as Linking from "expo-linking";
import React, { useEffect, useRef } from "react";
import * as Notifications from "expo-notifications";
import { resolveNotificationRoute } from "@/lib/notificationRouting";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ClerkProvider, ClerkLoaded, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { setAuthTokenGetter, setBaseUrl } from "@workspace/api-client-react";
import { buildPendingHref, storePendingRoute } from "@/lib/pendingRoute";
import { useStableGetToken } from "@/hooks/useStableGetToken";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { LaunchSequence } from "@/components/LaunchSequence";
import { ToastHost } from "@/components/StatusToast";
import { TrialBanner } from "@/components/TrialBanner";
import { DemoBanner } from "@/components/DemoBanner";
import { AccountSync } from "@/components/auth/AccountSync";
import { AppStateSyncManager } from "@/components/auth/AppStateSyncManager";
import { useDemoSync } from "@/hooks/useDemoSync";
import { HealthAutoSync } from "@/components/auth/HealthAutoSync";
import { PushRegistration } from "@/components/auth/PushRegistration";
import { LocalDailyReminderScheduler } from "@/components/auth/LocalDailyReminderScheduler";
import { FoodLoopProvider, useFoodLoop } from "@/context/FoodLoopContext";
import { ConnectStoreProvider } from "@/context/ConnectStoreContext";
import { initAnalytics } from "@/lib/analytics";
import {
  installGlobalErrorHandlers,
  reportClientError,
} from "@/lib/clientTelemetry";
import { flushPendingOrders } from "@/lib/orderSyncQueue";
import { AppState } from "react-native";
import {
  initializeRevenueCat,
  SubscriptionProvider,
} from "@/lib/revenuecat";

SplashScreen.preventAutoHideAsync();

// Product analytics (consent-gated downstream) + global crash forwarding are
// wired up once at startup, before the tree renders.
initAnalytics();
installGlobalErrorHandlers();

// Initialize RevenueCat at module load (no-op when keys not configured).
try {
  initializeRevenueCat();
} catch {
  // RevenueCat unavailable — app continues in Stripe-only mode.
}

const queryClient = new QueryClient();

const domain = process.env.EXPO_PUBLIC_DOMAIN;
if (domain) setBaseUrl(`https://${domain}`);

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;
const proxyUrl = process.env.EXPO_PUBLIC_CLERK_PROXY_URL || undefined;

function RootLayoutNav() {
  const { isLoaded, isSignedIn } = useAuth();
  const { demoMode } = useFoodLoop();
  const getToken = useStableGetToken();
  const router = useRouter();
  const authed = !!isSignedIn || demoMode;

  // Keep a ref so deep-link effects can read the current auth state without
  // being re-registered every time isSignedIn changes.
  const isSignedInRef = useRef(isSignedIn);
  useEffect(() => {
    isSignedInRef.current = isSignedIn;
  }, [isSignedIn]);

  // Mobile-only: attach the Clerk bearer token to every generated API request.
  useEffect(() => {
    setAuthTokenGetter(() => getToken());
  }, [getToken]);

  // Sync server-authoritative demoExpiresAt on mount and foreground resume
  // (app-wide so it runs regardless of which tab is active).
  useDemoSync();

  // Flush any orders that failed to POST while offline.
  // Only starts after Clerk has loaded so getToken() can return a valid token.
  // Runs immediately on auth-ready and again every time the app comes to the
  // foreground (covers the network-reconnect case without requiring NetInfo).
  useEffect(() => {
    if (!isLoaded) return;
    const flush = () => void flushPendingOrders(() => getToken().catch(() => null));
    flush();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") flush();
    });
    return () => sub.remove();
  }, [isLoaded, getToken]);

  // Deep-link handler: handles both Clerk password-reset tickets and
  // Siri shortcut invocations via the foodloop:// URL scheme.
  // Also stores protected deep-link paths so handleSuccess() in the auth
  // flow can restore the originally-intended screen after sign-in.
  useEffect(() => {
    function handleUrl({ url }: { url: string }) {
      try {
        const parsed = Linking.parse(url);

        // ── Clerk password-reset ──────────────────────────────────────────
        const ticket = parsed.queryParams?.["__clerk_ticket"];
        if (ticket && typeof ticket === "string") {
          router.push({
            pathname: "/(auth)/reset-password" as any,
            params: { __clerk_ticket: ticket },
          });
          return;
        }

        // ── Protected deep-link pending route storage ─────────────────────
        // When the user is not yet signed in but opens a protected link
        // (e.g. foodloop:///pillar/recover?tab=track), store the full
        // normalized href so the auth flow can navigate there after sign-in.
        // buildPendingHref adds the missing leading slash (Linking.parse
        // returns paths without one) and reconstructs any query params.
        if (!isSignedInRef.current) {
          const href = buildPendingHref(parsed.path, parsed.queryParams as Record<string, string> | null);
          if (href) storePendingRoute(href);
        }

        // ── Siri shortcut deep links ──────────────────────────────────────
        // Siri invokes the foodloop:// scheme with paths matching the
        // expo-router screen hierarchy directly (set in lib/siriIntents.ts
        // and plugins/withSiriShortcuts.js deepLinks map):
        //   foodloop:///score-detail
        //   foodloop:///breathwork
        //   foodloop:///checkin
        //   foodloop:///pillar/fuel?tab=track
        // expo-router resolves these automatically via the Linking config
        // in app.json; no manual routing is needed here.
      } catch {
        // Malformed URL — ignore
      }
    }

    // Handle URLs received while the app is already running
    const subscription = Linking.addEventListener("url", handleUrl);

    // Handle the URL that launched the app (cold start from a deep link)
    Linking.getInitialURL().then((url) => {
      if (url) handleUrl({ url });
    });

    return () => subscription.remove();
  }, [router]);

  // Notification tap → navigate to the screen indicated by the payload.
  //
  // Two payload shapes are supported:
  //   data.route  — general reminder deep-link (e.g. "/checkin", "/")
  //   data.screen — legacy Loopy twin deep-link (screen="twin", tab=...)
  //
  // Cold-start (app killed): getLastNotificationResponseAsync() fires once on
  // mount.  Backgrounded: addNotificationResponseReceivedListener fires live.
  useEffect(() => {
    function handleNotificationResponse(
      response: Notifications.NotificationResponse,
    ) {
      const data = response.notification.request.content.data as
        | Record<string, string>
        | undefined;

      const resolved = resolveNotificationRoute(data);

      if (resolved.kind === "tabs") {
        router.push("/(tabs)" as any);
      } else if (resolved.kind === "checkin") {
        router.push("/checkin" as any);
      } else if (resolved.kind === "path") {
        try {
          router.push(resolved.path as any);
        } catch {
          router.push("/(tabs)" as any);
        }
      } else if (resolved.kind === "twin") {
        router.push({
          pathname: "/(tabs)/twin",
          params: { tab: resolved.tab },
        } as any);
      }
    }

    // Handle taps while the app is backgrounded.
    const responseListener =
      Notifications.addNotificationResponseReceivedListener(
        handleNotificationResponse,
      );

    // Handle the tap that cold-started the app (killed → opened via push).
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) handleNotificationResponse(response);
      })
      .catch(() => {});

    return () => responseListener.remove();
  }, [router]);

  if (!isLoaded) return null;

  return (
    <Stack screenOptions={{ headerBackTitle: "Zurück" }}>
      <Stack.Protected guard={!authed}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={authed}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="onboarding"
          options={{ headerShown: false, gestureEnabled: false }}
        />
        <Stack.Screen
          name="score-detail"
          options={{ title: "Biological Score", presentation: "card" }}
        />
        <Stack.Screen
          name="pillar/[key]"
          options={{ title: "Pillar", presentation: "card" }}
        />
        <Stack.Screen
          name="investor"
          options={{ title: "Investor-Demo", presentation: "card" }}
        />
        <Stack.Screen
          name="demo-settings"
          options={{ headerShown: false, presentation: "card" }}
        />
        <Stack.Screen
          name="checkin"
          options={{ title: "Check-in", presentation: "modal" }}
        />
        <Stack.Screen
          name="notifications"
          options={{ title: "Benachrichtigungen", presentation: "card" }}
        />
        <Stack.Screen
          name="breathwork"
          options={{ title: "Atem-Player", presentation: "modal" }}
        />
        <Stack.Screen
          name="focus"
          options={{ title: "Fokus", presentation: "modal" }}
        />
        <Stack.Screen
          name="rewards"
          options={{ title: "Rewards", presentation: "card" }}
        />
        <Stack.Screen
          name="community"
          options={{ title: "Community", presentation: "card" }}
        />
        <Stack.Screen
          name="challenge/[id]"
          options={{ title: "Challenge", presentation: "card" }}
        />
        <Stack.Screen
          name="wrapped"
          options={{ title: "Wrapped", presentation: "card" }}
        />
        <Stack.Screen
          name="membership"
          options={{ title: "Mitgliedschaft", presentation: "card" }}
        />
        <Stack.Screen
          name="pricing"
          options={{ title: "Pläne & Preise", presentation: "card" }}
        />
        <Stack.Screen
          name="wallet"
          options={{ title: "Wallet", presentation: "card" }}
        />
        <Stack.Screen
          name="lab-timeline"
          options={{ title: "Lab Timeline", presentation: "card" }}
        />
        <Stack.Screen
          name="travel"
          options={{ title: "Travel Mode", presentation: "card" }}
        />
        <Stack.Screen
          name="rehab"
          options={{ title: "Reha-Modus", presentation: "card" }}
        />
        <Stack.Screen
          name="rehab-entry"
          options={{ title: "Reha-Tageslog", presentation: "modal" }}
        />
        <Stack.Screen
          name="rehab-report"
          options={{ title: "Reha-Bericht", presentation: "card" }}
        />
        <Stack.Screen
          name="recovery"
          options={{ title: "Recovery Mode", presentation: "card" }}
        />
        <Stack.Screen name="connected-apps" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="imported-data/[provider]" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="autopilot" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="profile" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="profile-edit" options={{ headerShown: false, presentation: "modal" }} />
        <Stack.Screen name="protocol/[id]" options={{ headerShown: false, presentation: "modal" }} />
        <Stack.Screen name="product/[id]" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="purchase-success" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="product-feedback" options={{ headerShown: false, presentation: "modal" }} />
        <Stack.Screen name="partner/[id]" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="book" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="rate" options={{ headerShown: false, presentation: "modal" }} />
        <Stack.Screen name="create-post" options={{ headerShown: false, presentation: "modal" }} />
        <Stack.Screen name="connect" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="connect-compose" options={{ headerShown: false, presentation: "modal" }} />
        <Stack.Screen name="connect-friends" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="connect-requests" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="connect-verification" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="connect-settings" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="connect-profile/[id]" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="run/active" options={{ headerShown: false, presentation: "modal" }} />
        <Stack.Screen name="move/run" options={{ title: "Lauf", presentation: "card" }} />
        <Stack.Screen name="move/builder" options={{ title: "Workout bauen", presentation: "card" }} />
        <Stack.Screen name="move/workout" options={{ title: "Workout", presentation: "card" }} />
        <Stack.Screen name="exercise/[id]" options={{ title: "Übung", presentation: "card" }} />
        <Stack.Screen
          name="siri-shortcuts"
          options={{ title: "Siri & Sprachbefehle", presentation: "card" }}
        />
        <Stack.Screen
          name="face-scan"
          options={{ headerShown: false, presentation: "modal" }}
        />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary
        onError={(error, stackTrace) =>
          reportClientError({ error, componentStack: stackTrace, fatal: true })
        }
      >
        <ClerkProvider
          publishableKey={publishableKey}
          tokenCache={tokenCache}
          proxyUrl={proxyUrl}
        >
          <ClerkLoaded>
            <QueryClientProvider client={queryClient}>
              <SubscriptionProvider>
                <GestureHandlerRootView style={{ flex: 1 }}>
                  <KeyboardProvider>
                    <FoodLoopProvider>
                      <ConnectStoreProvider>
                      <AccountSync />
                      <AppStateSyncManager />
                      <HealthAutoSync />
                      <PushRegistration />
                      <LocalDailyReminderScheduler />
                      <DemoBanner />
                      <TrialBanner />
                      <RootLayoutNav />
                      <ToastHost />
                      <LaunchSequence />
                      </ConnectStoreProvider>
                    </FoodLoopProvider>
                  </KeyboardProvider>
                </GestureHandlerRootView>
              </SubscriptionProvider>
            </QueryClientProvider>
          </ClerkLoaded>
        </ClerkProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
