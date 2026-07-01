import { useEffect, useRef } from "react";
import {
  ClerkProvider,
  SignIn,
  SignUp,
  useClerk,
} from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import {
  Switch,
  Route,
  useLocation,
  Router as WouterRouter,
} from "wouter";
import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

import NotFound from "@/pages/not-found";
import Landing from "@/pages/landing";
import GymDashboardPage from "@/pages/gym";
import RunClubDashboardPage from "@/pages/runclub";
import CorporateDashboardPage from "@/pages/corporate";
import InsuranceDashboardPage from "@/pages/insurance";
import PhysioDashboardPage from "@/pages/physio";
import AdminPage from "@/pages/admin";
import PartnerApplyPage from "@/pages/partner-apply";
import PartnerStatusPage from "@/pages/partner-status";
import PartnerProfilePage from "@/pages/partner-profile";
import PartnerBookingsPage from "@/pages/partner-bookings";
import { Layout } from "@/components/layout";
import { TimeRangeProvider } from "@/context/TimeRangeContext";

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY in .env file");
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "#0a0a0a",
    colorForeground: "#0a0a0a",
    colorMutedForeground: "#6b6b6b",
    colorDanger: "#0a0a0a",
    colorBackground: "#ffffff",
    colorInput: "#ffffff",
    colorInputForeground: "#0a0a0a",
    colorNeutral: "#0a0a0a",
    fontFamily: "Inter, system-ui, sans-serif",
    borderRadius: "0.75rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-white rounded-2xl w-[440px] max-w-full overflow-hidden border border-neutral-200 shadow-sm",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-neutral-900",
    headerSubtitle: "text-neutral-500",
    socialButtonsBlockButtonText: "text-neutral-900",
    formFieldLabel: "text-neutral-900",
    footerActionLink: "text-neutral-900 font-medium hover:opacity-70",
    footerActionText: "text-neutral-500",
    dividerText: "text-neutral-400",
    identityPreviewEditButton: "text-neutral-900",
    formFieldSuccessText: "text-neutral-600",
    alertText: "text-neutral-900",
    logoBox: "h-10 flex items-center justify-center",
    logoImage: "h-10 w-auto",
    socialButtonsBlockButton: "border border-neutral-200 hover:bg-neutral-50",
    formButtonPrimary: "bg-neutral-900 text-white hover:bg-neutral-800",
    formFieldInput: "bg-white border-neutral-200 text-neutral-900",
    footerAction: "text-neutral-500",
    dividerLine: "bg-neutral-200",
    alert: "border-neutral-200",
    otpCodeFieldInput: "text-neutral-900 border-neutral-200",
    formFieldRow: "",
    main: "",
  },
};

function SignInPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <SignIn
        routing="path"
        path={`${basePath}/sign-in`}
        signUpUrl={`${basePath}/sign-up`}
      />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <SignUp
        routing="path"
        path={`${basePath}/sign-up`}
        signInUrl={`${basePath}/sign-in`}
      />
    </div>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const qc = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (
        prevUserIdRef.current !== undefined &&
        prevUserIdRef.current !== userId
      ) {
        qc.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, qc]);

  return null;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: {
          start: {
            title: "Willkommen zurück",
            subtitle: "Melde dich an, um auf das Admin-Dashboard zuzugreifen",
          },
        },
        signUp: {
          start: {
            title: "Konto erstellen",
            subtitle: "Lege ein FoodLoop-Partner-Konto an",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <Switch>
            <Route path="/" component={Landing} />
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignUpPage} />

            <Route path="/gym">
              <TimeRangeProvider>
                <Layout>
                  <GymDashboardPage />
                </Layout>
              </TimeRangeProvider>
            </Route>
            <Route path="/runclub">
              <TimeRangeProvider>
                <Layout>
                  <RunClubDashboardPage />
                </Layout>
              </TimeRangeProvider>
            </Route>
            <Route path="/corporate">
              <TimeRangeProvider>
                <Layout>
                  <CorporateDashboardPage />
                </Layout>
              </TimeRangeProvider>
            </Route>
            <Route path="/insurance">
              <TimeRangeProvider>
                <Layout>
                  <InsuranceDashboardPage />
                </Layout>
              </TimeRangeProvider>
            </Route>
            <Route path="/physio">
              <TimeRangeProvider>
                <Layout>
                  <PhysioDashboardPage />
                </Layout>
              </TimeRangeProvider>
            </Route>
            <Route path="/admin">
              <Layout>
                <AdminPage />
              </Layout>
            </Route>

            <Route path="/partner/apply" component={PartnerApplyPage} />
            <Route path="/partner/status" component={PartnerStatusPage} />
            <Route path="/partner/profile">
              <Layout>
                <PartnerProfilePage />
              </Layout>
            </Route>
            <Route path="/partner/bookings">
              <Layout>
                <PartnerBookingsPage />
              </Layout>
            </Route>

            <Route component={NotFound} />
          </Switch>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
