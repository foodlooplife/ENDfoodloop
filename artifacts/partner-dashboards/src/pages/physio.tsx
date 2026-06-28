import { getRoleMeta, dashboards, roleKpis, rolePrivacyNotes } from "@/lib/data";
import { KpiGrid, PrivacyBanner, SuppressedCell, SimpleBarChart, SimpleLineChart } from "@/components/dashboard-ui";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, AlertTriangle, Info } from "lucide-react";

function buildReportCsv(): string {
  const dashboard = dashboards.physio;
  const role = getRoleMeta("physio")!;
  const lines: string[] = [];
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  lines.push(`FoodLoop Partner — Reha-Report (Demo)`);
  lines.push(`Organisation;${esc(role.orgName)}`);
  lines.push(`Erstellt;${esc(new Date().toLocaleString("de-DE"))}`);
  lines.push(`Hinweis;${esc("Anonymisierte Aggregate. Kohorten mit n < 10 sind ausgeblendet. Keine personenbezogenen Daten.")}`);
  lines.push("");

  lines.push("Reha-Programme");
  lines.push(["Programm", "Patienten (n)", "Adhaerenz (%)", "Schmerzreduktion"].map(esc).join(";"));
  for (const c of dashboard.programCohorts) {
    if (c.suppressed) {
      lines.push([c.label, c.members, "ausgeblendet (n<10)", "ausgeblendet (n<10)"].map(esc).join(";"));
    } else {
      lines.push([c.label, c.members, c.metrics.adherence ?? "", c.metrics.painDrop ?? ""].map(esc).join(";"));
    }
  }
  lines.push("");

  lines.push("Schmerz-Trend (Oe 0-10)");
  lines.push(["Woche", "Wert"].map(esc).join(";"));
  for (const p of dashboard.painTrend) lines.push([p.label, p.value].map(esc).join(";"));
  lines.push("");

  lines.push("Mobilitaets-Trend (Oe Score)");
  lines.push(["Woche", "Wert"].map(esc).join(";"));
  for (const p of dashboard.mobilityTrend) lines.push([p.label, p.value].map(esc).join(";"));

  return lines.join("\n");
}

function exportReport() {
  const csv = buildReportCsv();
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `foodloop-reha-report-demo-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function PhysioDashboardPage() {
  const role = getRoleMeta("physio")!;
  const dashboard = dashboards.physio;
  const kpis = roleKpis.physio;
  const privacyNote = rolePrivacyNotes.physio;

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">{role.orgName}</h1>
          <p className="text-muted-foreground mt-1">{role.tagline}</p>
        </div>
        <Button variant="outline" onClick={exportReport} className="shrink-0">
          <Download className="w-4 h-4 mr-2" />
          Report-Export (Demo)
        </Button>
      </div>

      <PrivacyBanner note={privacyNote} />
      <KpiGrid kpis={kpis} />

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
