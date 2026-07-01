import { getRoleMeta, rolePrivacyNotes } from "@/lib/data";
import { KpiGrid, PrivacyBanner, SuppressedCell, SimpleBarChart, SimpleLineChart, DashboardToolbar, LiveAnalyticsBanner } from "@/components/dashboard-ui";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useTimeRange } from "@/context/TimeRangeContext";
import { gymToCsvSections, buildCsv, downloadCsv } from "@/lib/export";
import { TIME_RANGE_LABELS } from "@/lib/types";

export default function GymDashboardPage() {
  const role = getRoleMeta("gym")!;
  const { dashboards, kpis, range } = useTimeRange();
  const dashboard = dashboards.gym;
  const kpiList = kpis.gym;
  const privacyNote = rolePrivacyNotes.gym;

  const funnelMax = Math.max(...dashboard.leadsFunnel.map((s) => s.value));
  const progressTotal = dashboard.progressBands.reduce((a, b) => a + b.value, 0);

  function handleExport() {
    const periodLabel = TIME_RANGE_LABELS[range.preset];
    const sections = gymToCsvSections(dashboard);
    const csv = buildCsv(sections, role.orgName, periodLabel);
    downloadCsv(csv, `foodloop-partner-gym-${range.preset}.csv`);
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{role.orgName}</h1>
        <p className="text-muted-foreground mt-1">{role.tagline}</p>
      </div>

      <DashboardToolbar onExport={handleExport} />
      <LiveAnalyticsBanner />
      <PrivacyBanner note={privacyNote} />
      <KpiGrid kpis={kpiList} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Mitgliederentwicklung</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleLineChart data={dashboard.membershipTrend} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Umsatzentwicklung (€)</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleBarChart data={dashboard.revenueTrend} />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Kursbuchungen nach Kursart</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleBarChart data={dashboard.classBookings} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Trainingsfrequenz / Woche</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleBarChart data={dashboard.frequencyDistribution} />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Anonymisierte Fortschrittsverteilung</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {dashboard.progressBands.map((band) => {
                const pct = Math.round((band.value / progressTotal) * 100);
                return (
                  <div key={band.label} className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="text-foreground">{band.label}</span>
                      <span className="text-muted-foreground tabular-nums">{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div className="h-full rounded-full bg-foreground transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Lead-Funnel</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {dashboard.leadsFunnel.map((stage, i) => {
                const pct = Math.round((stage.value / funnelMax) * 100);
                const conv = i === 0 ? null : Math.round((stage.value / dashboard.leadsFunnel[i - 1].value) * 100);
                return (
                  <div key={stage.label} className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="text-foreground">{stage.label}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {stage.value.toLocaleString("de-DE")}
                        {conv !== null && <span className="opacity-60"> · {conv}%</span>}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                      <div className="h-full rounded-full bg-foreground transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Retention-Kohorten</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-muted-foreground border-b border-border">
                <tr>
                  <th className="font-medium p-4 pl-0">Kohorte</th>
                  <th className="font-medium p-4 text-right">Mitglieder (n)</th>
                  <th className="font-medium p-4 text-right">Retention</th>
                  <th className="font-medium p-4 text-right">Ø Frequenz</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {dashboard.retentionCohorts.map((cohort) => (
                  <tr key={cohort.id} className="hover:bg-muted/30 transition-colors">
                    <td className="p-4 pl-0 font-medium text-foreground">{cohort.label}</td>
                    <td className="p-4 text-right text-muted-foreground">{cohort.members}</td>
                    {cohort.suppressed ? (
                      <SuppressedCell colSpan={2} />
                    ) : (
                      <>
                        <td className="p-4 text-right font-medium">{cohort.metrics.retention}%</td>
                        <td className="p-4 text-right font-medium">{cohort.metrics.frequency}×/Wo</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
