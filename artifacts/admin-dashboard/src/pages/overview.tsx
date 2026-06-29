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

type AdminOverview = {
  users?: { total?: number; newLast7d?: number; activeMonthly?: number };
  partners?: { total?: number; active?: number; pendingReview?: number };
  sessions?: { totalBookings?: number; last30d?: number };
  revenue?: { mrr?: number; arr?: number; last30d?: number };
  partnerApplications?: { total?: number; pending?: number; approvedLast30d?: number };
  moderation?: { open?: number; resolvedLast30d?: number };
  privacy?: { open?: number; completedLast30d?: number };
};

export default function OverviewPage() {
  const { data, isLoading, error } = useGetAdminOverview({
    query: { queryKey: getGetAdminOverviewQueryKey(), staleTime: 60_000 },
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-8">
        <p className="text-sm text-muted-foreground">Fehler beim Laden der Übersicht.</p>
      </div>
    );
  }

  const ov = data as AdminOverview;

  return (
    <div className="p-6 space-y-8">
      <div>
        <h1 className="text-xl font-semibold">Übersicht</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Betriebskennzahlen — Echtzeit</p>
      </div>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Nutzer</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <KpiCard label="Gesamt" value={String(ov.users?.total ?? 0)} sub={`+${ov.users?.newLast7d ?? 0} letzte 7 Tage`} />
          <KpiCard label="Aktiv (MAU)" value={String(ov.users?.activeMonthly ?? 0)} />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Partner</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <KpiCard label="Gesamt" value={String(ov.partners?.total ?? 0)} />
          <KpiCard label="Aktiv" value={String(ov.partners?.active ?? 0)} />
          <KpiCard label="In Prüfung" value={String(ov.partners?.pendingReview ?? 0)} sub="Bewerbungen offen" />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Revenue</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <KpiCard label="MRR" value={fmtEur(ov.revenue?.mrr ?? 0)} />
          <KpiCard label="ARR" value={fmtEur(ov.revenue?.arr ?? 0)} />
          <KpiCard label="Letzte 30 Tage" value={fmtEur(ov.revenue?.last30d ?? 0)} />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Sessions & Buchungen</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <KpiCard label="Buchungen gesamt" value={String(ov.sessions?.totalBookings ?? 0)} />
          <KpiCard label="Letzte 30 Tage" value={String(ov.sessions?.last30d ?? 0)} />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Warteschlangen</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <KpiCard
            label="Bewerbungen offen"
            value={String(ov.partnerApplications?.pending ?? 0)}
            sub={`${ov.partnerApplications?.approvedLast30d ?? 0} genehmigt (30 Tage)`}
          />
          <KpiCard
            label="Moderation offen"
            value={String(ov.moderation?.open ?? 0)}
            sub={`${ov.moderation?.resolvedLast30d ?? 0} gelöst (30 Tage)`}
          />
          <KpiCard
            label="Datenschutz offen"
            value={String(ov.privacy?.open ?? 0)}
            sub={`${ov.privacy?.completedLast30d ?? 0} abgeschlossen (30 Tage)`}
          />
        </div>
      </section>
    </div>
  );
}
