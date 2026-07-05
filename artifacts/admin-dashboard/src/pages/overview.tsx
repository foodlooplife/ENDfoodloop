import { useGetAdminOverview, getGetAdminOverviewQueryKey } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2 } from "lucide-react";

function fmtEur(cents: number): string {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

function KpiCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </div>
        <div className="mt-2 text-2xl font-semibold tracking-tight">{value}</div>
        {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
      </CardContent>
    </Card>
  );
}

export default function OverviewPage() {
  const { data: ov, isLoading, error } = useGetAdminOverview({
    query: { queryKey: getGetAdminOverviewQueryKey(), staleTime: 60_000 },
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !ov) {
    return (
      <div className="p-8">
        <p className="text-sm text-muted-foreground">Fehler beim Laden der Übersicht.</p>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-8">
      <div>
        <h1 className="text-xl font-semibold">Übersicht</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Betriebskennzahlen — Echtzeit</p>
      </div>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Nutzer</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <KpiCard label="Gesamt" value={String(ov.usersTotal)} sub={`+${ov.usersNewThisWeek} letzte 7 Tage`} />
          <KpiCard label="Aktiv (30 Tage)" value={String(ov.usersActive30d)} />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Partner</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <KpiCard label="Gesamt" value={String(ov.partnersTotal)} />
          <KpiCard label="Aktive Empfehlungen" value={String(ov.partnerActiveRecommendations)} />
          <KpiCard label="In Prüfung" value={String(ov.partnerApplicationsPending)} sub="Bewerbungen offen" />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Revenue</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <KpiCard label="Gesamt" value={fmtEur(ov.revenueTotalCents)} />
          <KpiCard label="Letzte 30 Tage" value={fmtEur(ov.revenueLast30dCents)} />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Sessions & Buchungen</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <KpiCard label="Buchungen gesamt" value={String(ov.sessionsTotal)} />
          <KpiCard label="Letzte 30 Tage" value={String(ov.sessionsLast30d)} />
          <KpiCard label="Abgeschlossen" value={String(ov.sessionsCompleted)} />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Warteschlangen</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <KpiCard label="Bewerbungen offen" value={String(ov.partnerApplicationsPending)} />
          <KpiCard label="Moderation offen" value={String(ov.moderationOpen)} />
          <KpiCard label="Datenschutz offen" value={String(ov.privacyOpen)} />
        </div>
      </section>
    </div>
  );
}
