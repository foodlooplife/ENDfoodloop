import { getRoleMeta, rolePrivacyNotes } from "@/lib/data";
import { KpiGrid, PrivacyBanner, SuppressedCell, SimpleBarChart, SimpleLineChart, DashboardToolbar, LiveAnalyticsBanner } from "@/components/dashboard-ui";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, Info } from "lucide-react";
import { useTimeRange } from "@/context/TimeRangeContext";
import { physioToCsvSections, buildCsv, downloadCsv } from "@/lib/export";
import { TIME_RANGE_LABELS } from "@/lib/types";

export default function PhysioDashboardPage() {
  const role = getRoleMeta("physio")!;
  const { dashboards, kpis, range } = useTimeRange();
  const dashboard = dashboards.physio;
  const kpiList = kpis.physio;
  const privacyNote = rolePrivacyNotes.physio;

  function handleExport() {
    const periodLabel = TIME_RANGE_LABELS[range.preset];
    const sections = physioToCsvSections(dashboard);
    const csv = buildCsv(sections, role.orgName, periodLabel);
    downloadCsv(csv, `foodloop-partner-physio-${range.preset}.csv`);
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

      {dashboard.alerts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Hinweise (anonymisiert)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {dashboard.alerts.map((al) => (
                <div key={al.id} className="flex items-start gap-3 text-sm">
                  {al.severity === "warn" ? (
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-foreground" />
                  ) : (
                    <Info className="w-4 h-4 mt-0.5 shrink-0 text-muted-foreground" />
                  )}
                  <p className="text-muted-foreground leading-relaxed">
                    <span className="font-medium text-foreground">{al.program}</span> — {al.message}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Schmerz-Trend (Ø Punkte 0-10)</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleLineChart data={dashboard.painTrend} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Mobilitäts-Trend (Ø Score)</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleLineChart data={dashboard.mobilityTrend} />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Übungs-Adhärenz Verteilung</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleBarChart data={dashboard.adherenceDistribution} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Return-to-Sport Status</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleBarChart data={dashboard.rtsBreakdown} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Reha-Programme</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-muted-foreground border-b border-border">
                <tr>
                  <th className="font-medium p-4 pl-0">Programm</th>
                  <th className="font-medium p-4 text-right">Patienten (n)</th>
                  <th className="font-medium p-4 text-right">Adhärenz</th>
                  <th className="font-medium p-4 text-right">Schmerzreduktion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {dashboard.programCohorts.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/30 transition-colors">
                    <td className="p-4 pl-0 font-medium text-foreground">{c.label}</td>
                    <td className="p-4 text-right text-muted-foreground">{c.members}</td>
                    {c.suppressed ? (
                      <SuppressedCell colSpan={2} />
                    ) : (
                      <>
                        <td className="p-4 text-right font-medium">{c.metrics.adherence}%</td>
                        <td className="p-4 text-right font-medium">-{c.metrics.painDrop}</td>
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
