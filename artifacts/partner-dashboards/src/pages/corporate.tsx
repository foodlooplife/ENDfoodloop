import { getRoleMeta, rolePrivacyNotes } from "@/lib/data";
import { KpiGrid, PrivacyBanner, SuppressedCell, SimpleBarChart, SimpleLineChart, StackedAreaChart, IndicatorBar, DashboardToolbar, LiveAnalyticsBanner } from "@/components/dashboard-ui";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useTimeRange } from "@/context/TimeRangeContext";
import { corporateToCsvSections, buildCsv, downloadCsv } from "@/lib/export";
import { TIME_RANGE_LABELS } from "@/lib/types";

export default function CorporateDashboardPage() {
  const role = getRoleMeta("corporate")!;
  const { dashboards, kpis, range } = useTimeRange();
  const dashboard = dashboards.corporate;
  const kpiList = kpis.corporate;
  const privacyNote = rolePrivacyNotes.corporate;

  function handleExport() {
    const periodLabel = TIME_RANGE_LABELS[range.preset];
    const sections = corporateToCsvSections(dashboard);
    const csv = buildCsv(sections, role.orgName, periodLabel);
    downloadCsv(csv, `foodloop-partner-corporate-${range.preset}.csv`);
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
            <CardTitle>Stress-Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleLineChart data={dashboard.stressTrend} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Burnout-Risiko Verteilung (%)</CardTitle>
          </CardHeader>
          <CardContent>
            <StackedAreaChart data={dashboard.burnoutBands} />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Schlaf-Trend (Ø Score)</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleLineChart data={dashboard.sleepTrend} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recovery-Trend (Ø Score)</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleLineChart data={dashboard.recoveryTrend} />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Präventions-Indikatoren</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-5">
              {dashboard.preventionIndicators.map((ind) => (
                <IndicatorBar key={ind.id} label={ind.label} value={ind.value} target={ind.target} />
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Challenge-Teilnahme nach Abteilung</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleBarChart data={dashboard.challengeParticipation} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Team-Kohorten</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-muted-foreground border-b border-border">
                <tr>
                  <th className="font-medium p-4 pl-0">Team</th>
                  <th className="font-medium p-4 text-right">Mitglieder</th>
                  <th className="font-medium p-4 text-right">Ø Score</th>
                  <th className="font-medium p-4 text-right">Recover</th>
                  <th className="font-medium p-4 text-right">Move</th>
                  <th className="font-medium p-4 text-right">Fuel</th>
                  <th className="font-medium p-4 text-right">Mind</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {dashboard.cohorts.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/30 transition-colors">
                    <td className="p-4 pl-0 font-medium text-foreground">{c.label}</td>
                    <td className="p-4 text-right text-muted-foreground">{c.members}</td>
                    {c.suppressed ? (
                      <SuppressedCell colSpan={5} />
                    ) : (
                      <>
                        <td className="p-4 text-right font-medium text-foreground">{c.metrics.avgScore}</td>
                        <td className="p-4 text-right text-muted-foreground">{c.metrics.recover}</td>
                        <td className="p-4 text-right text-muted-foreground">{c.metrics.move}</td>
                        <td className="p-4 text-right text-muted-foreground">{c.metrics.fuel}</td>
                        <td className="p-4 text-right text-muted-foreground">{c.metrics.mind}</td>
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
