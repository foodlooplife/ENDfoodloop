import { useAuth, useUser } from "@clerk/react";
import { Switch, Route } from "wouter";
import { AdminLayout } from "@/components/layout";
import { Lock, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useGetAdminOverview, getGetAdminOverviewQueryKey } from "@workspace/api-client-react";

import OverviewPage from "@/pages/overview";
import UsersPage from "@/pages/users";
import ApplicationsPage from "@/pages/applications";
import ModerationPage from "@/pages/moderation";
import ConnectPage from "@/pages/connect";
import PrivacyPage from "@/pages/privacy";
import FlagsPage from "@/pages/flags";
import RewardsPage from "@/pages/rewards";
import CoachConfigPage from "@/pages/coach";
import ShopAdminPage from "@/pages/shop";
import OrdersAdminPage from "@/pages/orders";
import CostsPage from "@/pages/costs";
import ArticlesPage from "@/pages/articles";
import RunningPage from "@/pages/running";
import KpisPage from "@/pages/kpis";
import DatabasePage from "@/pages/database";
import ContentLinksPage from "@/pages/content-links";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function AccessDenied({ reason }: { reason: "signed-out" | "not-admin" }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center p-4">
      <Card className="w-full max-w-sm text-center">
        <CardHeader>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <Lock className="h-6 w-6 text-foreground" />
          </div>
          <CardTitle>Kein Zugang</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-3">
          {reason === "signed-out" ? (
            <>
              <p>Du bist nicht angemeldet.</p>
              <a
                href={`${basePath}/sign-in`}
                className="inline-block text-foreground font-medium underline"
              >
                Jetzt anmelden →
              </a>
            </>
          ) : (
            <p>
              Dein Account hat keine Admin-Berechtigung. Wende dich an den
              Systemadministrator.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function AdminRouter() {
  const { data: overview } = useGetAdminOverview({
    query: { queryKey: getGetAdminOverviewQueryKey(), staleTime: 60_000 },
  });

  const ov = overview as {
    partnerApplications?: { pending?: number };
    moderation?: { open?: number };
    privacy?: { open?: number };
  } | undefined;

  return (
    <AdminLayout
      pendingApplications={ov?.partnerApplications?.pending ?? 0}
      openReports={ov?.moderation?.open ?? 0}
      openPrivacy={ov?.privacy?.open ?? 0}
    >
      <Switch>
        <Route path="/" component={OverviewPage} />
        <Route path="/users" component={UsersPage} />
        <Route path="/applications" component={ApplicationsPage} />
        <Route path="/moderation" component={ModerationPage} />
        <Route path="/connect" component={ConnectPage} />
        <Route path="/privacy" component={PrivacyPage} />
        <Route path="/flags" component={FlagsPage} />
        <Route path="/rewards" component={RewardsPage} />
        <Route path="/coach" component={CoachConfigPage} />
        <Route path="/shop" component={ShopAdminPage} />
        <Route path="/orders" component={OrdersAdminPage} />
        <Route path="/costs" component={CostsPage} />
        <Route path="/articles" component={ArticlesPage} />
        <Route path="/running" component={RunningPage} />
        <Route path="/kpis" component={KpisPage} />
        <Route path="/database" component={DatabasePage} />
        <Route path="/content-links" component={ContentLinksPage} />
      </Switch>
    </AdminLayout>
  );
}

export default function AdminPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();

  if (!isLoaded) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!isSignedIn) {
    return <AccessDenied reason="signed-out" />;
  }

  const isAdmin = (user?.publicMetadata as { role?: string })?.role === "admin";
  if (!isAdmin) {
    return <AccessDenied reason="not-admin" />;
  }

  return <AdminRouter />;
}
