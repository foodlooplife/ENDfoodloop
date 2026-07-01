import { getRoleMeta, rolePrivacyNotes } from "@/lib/data";
import { KpiGrid, PrivacyBanner, SimpleBarChart, SimpleLineChart, ProgressRow, DashboardToolbar, LiveAnalyticsBanner } from "@/components/dashboard-ui";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useTimeRange } from "@/context/TimeRangeContext";
import { runclubToCsvSections, buildCsv, downloadCsv } from "@/lib/export";
import { TIME_RANGE_LABELS } from "@/lib/types";

export default function RunClubDashboardPage() {
  const role = getRoleMeta("runclub")!;
  const { dashboards, kpis, range } = useTimeRange();
  const dashboard = dashboards.runclub;
  const kpiList = kpis.runclub;
  const privacyNote = rolePrivacyNotes.runclub;

  function handleExport() {
    const periodLabel = TIME_RANGE_LABELS[range.preset];
    const sections = runclubToCsvSections(dashboard);
    const csv = buildCsv(sections, role.orgName, periodLabel);
    downloadCsv(csv, `foodloop-partner-runclub-${range.preset}.csv`);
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
            <CardTitle>Community-Wachstum</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleLineChart data={dashboard.communityGrowth} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Aktive Läufer / Woche</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleLineChart data={dashboard.participationTrend} />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Läufe nach Trainingsart</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleBarChart data={dashboard.runsByType} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Challenge-Fortschritt</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-5">
              {dashboard.challengeProgress.map((ch) => (
                <ProgressRow
                  key={ch.id}
                  label={ch.title}
                  value={ch.progress}
                  sub={`${ch.progress}% · ${ch.participants} Teilnehmende`}
                />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Kommende Events</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-border">
              {dashboard.events.map((ev) => {
                const pct = Math.round((ev.booked / ev.spots) * 100);
                return (
                  <div key={ev.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                    <div>
                      <div className="font-medium text-foreground">{ev.title}</div>
                      <div className="text-xs text-muted-foreground">{ev.dayLabel}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-medium text-foreground tabular-nums">
                        {ev.booked} / {ev.spots}
                      </div>
                      <div className="text-xs text-muted-foreground">{pct}% belegt</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Runner (pseudonymisiert)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-muted-foreground border-b border-border">
                  <tr>
                    <th className="font-medium p-3 pl-0">Rang</th>
                    <th className="font-medium p-3">Handle</th>
                    <th className="font-medium p-3 text-right">Distanz</th>
                    <th className="font-medium p-3 text-right">Läufe</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {dashboard.rankings.map((r) => (
                    <tr key={r.rank} className="hover:bg-muted/30 transition-colors">
                      <td className="p-3 pl-0 font-medium text-foreground">{r.rank}</td>
                      <td className="p-3 text-foreground">@{r.handle}</td>
                      <td className="p-3 text-right font-medium">{r.distanceKm} km</td>
                      <td className="p-3 text-right text-muted-foreground">{r.runs}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
