import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

import NotFound from "@/pages/not-found";
import Landing from "@/pages/landing";
import GymDashboardPage from "@/pages/gym";
import RunClubDashboardPage from "@/pages/runclub";
import CorporateDashboardPage from "@/pages/corporate";
import InsuranceDashboardPage from "@/pages/insurance";
import PhysioDashboardPage from "@/pages/physio";
import { Layout } from "@/components/layout";

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      
      <Route path="/gym">
        <Layout><GymDashboardPage /></Layout>
      </Route>
      <Route path="/runclub">
        <Layout><RunClubDashboardPage /></Layout>
      </Route>
      <Route path="/corporate">
        <Layout><CorporateDashboardPage /></Layout>
      </Route>
      <Route path="/insurance">
        <Layout><InsuranceDashboardPage /></Layout>
      </Route>
      <Route path="/physio">
        <Layout><PhysioDashboardPage /></Layout>
      </Route>

      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
