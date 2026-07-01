import { getRoleMeta, rolePrivacyNotes } from "@/lib/data";
import { KpiGrid, PrivacyBanner, SuppressedCell, SimpleBarChart, SimpleLineChart, StackedAreaChart, DashboardToolbar, LiveAnalyticsBanner } from "@/components/dashboard-ui";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useTimeRange } from "@/context/TimeRangeContext";
import { insuranceToCsvSections, buildCsv, downloadCsv } from "@/lib/export";
import { TIME_RANGE_LABELS } from "@/lib/types";

export default function InsuranceDashboardPage() {
  const role = getRoleMeta("insurance")!;
  const { dashboards, kpis, range } = useTimeRange();
  const dashboard = dashboards.insurance;
  const kpiList = kpis.insurance;
  const privacyNote = rolePrivacyNotes.insurance;

  function handleExport() {
    const periodLabel = TIME_RANGE_LABELS[range.preset];
    const sections = insuranceToCsvSections(dashboard);
    const csv = buildCsv(sections, role.orgName, periodLabel);
    downloadCsv(csv, `foodloop-partner-insurance-${range.preset}.csv`);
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
            <CardTitle>Risikotrends (%)</CardTitle>
          </CardHeader>
          <CardContent>
            <StackedAreaChart data={dashboard.riskTrends} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Präventionsnutzung nach Programm</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleBarChart data={dashboard.preventionUsage} />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Programm-Adhärenz (Ø % pro Quartal)</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleLineChart data={dashboard.adherenceTrend} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Anonymisierter Outcome-Index</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleLineChart data={dashboard.outcomeTrend} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Segment-Performance</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-muted-foreground border-b border-border">
                <tr>
                  <th className="font-medium p-4 pl-0">Segment</th>
                  <th className="font-medium p-4 text-right">Versicherte</th>
                  <th className="font-medium p-4 text-right">Teilnahme</th>
                  <th className="font-medium p-4 text-right">Adhärenz</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {dashboard.participationSegments.map((s) => (
                  <tr key={s.id} className="hover:bg-muted/30 transition-colors">
                    <td className="p-4 pl-0 font-medium text-foreground">{s.label}</td>
                    <td className="p-4 text-right text-muted-foreground">{s.members}</td>
                    {s.suppressed ? (
                      <SuppressedCell colSpan={2} />
                    ) : (
                      <>
                        <td className="p-4 text-right font-medium">{s.metrics.participation}%</td>
                        <td className="p-4 text-right font-medium">{s.metrics.adherence}%</td>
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
