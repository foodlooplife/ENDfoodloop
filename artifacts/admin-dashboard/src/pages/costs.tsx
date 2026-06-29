import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Bot, Mail, Database, Camera, MessageSquare, CalendarDays, ScanLine, AlertCircle, X, TrendingUp } from "lucide-react";
import { useGetAdminCosts, useListFeatureFlags, getListFeatureFlagsQueryKey } from "@workspace/api-client-react";
import type { FeatureFlag } from "@workspace/api-client-react";
import { useState } from "react";

// ---------------------------------------------------------------------------
// Per-action fixed cost reference table (informational, not from DB)
// ---------------------------------------------------------------------------
const ACTIONS = [
  { icon: Camera,        label: "Foto-Food-Analyse",        costPerCall: 0.02  },
  { icon: MessageSquare, label: "Coach-Nachricht (SSE)",    costPerCall: 0.004 },
  { icon: CalendarDays,  label: "Tagesplan-Generierung",    costPerCall: 0.002 },
  { icon: CalendarDays,  label: "Check-in Reflexion",       costPerCall: 0.002 },
  { icon: CalendarDays,  label: "Wochenanalyse",            costPerCall: 0.002 },
  { icon: Mail,          label: "Transaktions-E-Mail",      costPerCall: 0.001 },
  { icon: Database,      label: "USDA FoodData-Abfrage",   costPerCall: 0.0   },
  { icon: ScanLine,      label: "Barcode-Lookup (OFF)",     costPerCall: 0.0   },
].sort((a, b) => b.costPerCall - a.costPerCall);

// ---------------------------------------------------------------------------
// SVG stacked area chart helpers
// ---------------------------------------------------------------------------
const CHART_W = 600;
const CHART_H = 160;
const PADDING_L = 36;
const PADDING_B = 24;
const PADDING_R = 8;
const PADDING_T = 8;
const innerW = CHART_W - PADDING_L - PADDING_R;
const innerH = CHART_H - PADDING_T - PADDING_B;

interface WeekData {
  label: string;
  ai: number;
  mail: number;
}

function toX(i: number, total: number) {
  return PADDING_L + (total <= 1 ? 0 : (i / (total - 1)) * innerW);
}
function toY(v: number, yMax: number) {
  return PADDING_T + innerH - (yMax > 0 ? (v / yMax) * innerH : 0);
}

function stackedPath(weeks: WeekData[], base: (w: WeekData) => number, top: (w: WeekData) => number, yMax: number): string {
  const n = weeks.length;
  const topPts = weeks.map((w, i) => `${toX(i, n)},${toY(base(w) + top(w), yMax)}`);
  const botPts = [...weeks].reverse().map((w, ri) => `${toX(n - 1 - ri, n)},${toY(base(w), yMax)}`);
  return `M ${topPts.join(" L ")} L ${botPts.join(" L ")} Z`;
}

// ---------------------------------------------------------------------------
// Formatters
// ---------------------------------------------------------------------------
function fmtEur(v: number, digits = 2): string {
  return v.toLocaleString("de-DE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

// ---------------------------------------------------------------------------
// Spike alert helpers
// ---------------------------------------------------------------------------
interface SpikeInfo {
  triggered: boolean;
  latestLabel: string;
  latestTotal: number;
  prevTotal: number;
  threshold: number;
}

function computeSpike(weeks: WeekData[], flags: FeatureFlag[]): SpikeInfo {
  const flagRow = flags.find((f) => f.key === "cost_spike_threshold");
  const alertEnabled = flagRow?.enabled ?? true;
  const threshold = parseFloat(flagRow?.value ?? "2");

  if (!alertEnabled || weeks.length < 2 || isNaN(threshold) || threshold <= 0) {
    return { triggered: false, latestLabel: "", latestTotal: 0, prevTotal: 0, threshold };
  }

  // The last bucket is the current (possibly partial) week.
  // Compare it against the second-to-last (the most recently completed week).
  const latest = weeks[weeks.length - 1];
  const prev = weeks[weeks.length - 2];
  const latestTotal = latest.ai + latest.mail;
  const prevTotal = prev.ai + prev.mail;

  // Only fire when prev had non-trivial spend (avoid divide-by-zero spikes on
  // near-zero baselines). A floor of 0.001 EUR (~1 mail) keeps it realistic.
  const triggered = prevTotal >= 0.001 && latestTotal >= threshold * prevTotal;

  return { triggered, latestLabel: latest.label, latestTotal, prevTotal, threshold };
}

const DISMISS_KEY = "cost_spike_dismissed";

function getSpikeAlertDismissed(weekLabel: string): boolean {
  try {
    return localStorage.getItem(`${DISMISS_KEY}_${weekLabel}`) === "1";
  } catch {
    return false;
  }
}

function setSpikeAlertDismissed(weekLabel: string): void {
  try {
    localStorage.setItem(`${DISMISS_KEY}_${weekLabel}`, "1");
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Spike Alert Banner
// ---------------------------------------------------------------------------
function SpikeAlertBanner({ spike, onDismiss }: { spike: SpikeInfo; onDismiss: () => void }) {
  const ratio = spike.prevTotal > 0 ? spike.latestTotal / spike.prevTotal : 0;
  return (
    <div className="rounded-lg border border-foreground/20 bg-foreground text-background p-4 flex items-start gap-3">
      <TrendingUp className="h-5 w-5 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm">Kosten-Spike erkannt — {spike.latestLabel}</p>
        <p className="text-xs mt-0.5 text-background/80">
          Aktuelle Woche:{" "}
          <span className="font-medium text-background">{fmtEur(spike.latestTotal, 4)}</span>
          {" "}— das ist{" "}
          <span className="font-medium text-background">{ratio.toFixed(1)}×</span>
          {" "}der Vorwoche ({fmtEur(spike.prevTotal, 4)}).
          Schwelle: ≥{spike.threshold}×. Mögliche Ursachen: Bot-Traffic, massiver Coach-Einsatz oder E-Mail-Loop.
        </p>
      </div>
      <Button
        size="icon"
        variant="ghost"
        className="h-7 w-7 shrink-0 text-background hover:text-background hover:bg-background/10"
        onClick={onDismiss}
        aria-label="Alert schließen"
      >
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------
function KpiCard({ label, value, sub, badge }: { label: string; value: string; sub?: string; badge?: string }) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-semibold tracking-tight">{value}</span>
          {badge && <Badge variant="outline" className="text-xs">{badge}</Badge>}
        </div>
        {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
      </CardContent>
    </Card>
  );
}

function CategoryCard({
  title, icon: Icon, total, grandTotal, rows,
}: {
  title: string;
  icon: React.ElementType;
  total: number;
  grandTotal: number;
  rows: { label: string; value: string }[];
}) {
  const pct = grandTotal > 0 ? (total / grandTotal) * 100 : 0;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="text-2xl font-semibold tracking-tight">{fmtEur(total)}</div>
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Anteil Gesamtkosten</span>
            <span>{pct.toFixed(0)}{"\u202f"}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div className="h-full rounded-full bg-foreground" style={{ width: `${Math.min(pct, 100)}%` }} />
          </div>
        </div>
        <div className="space-y-1.5 pt-1">
          {rows.map((r) => (
            <div key={r.label} className="flex justify-between text-xs">
              <span className="text-muted-foreground">{r.label}</span>
              <span className="font-medium tabular-nums">{r.value}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function CostsPage() {
  const { data, isLoading, error } = useGetAdminCosts();
  const { data: flagsData } = useListFeatureFlags({
    query: { queryKey: getListFeatureFlagsQueryKey(), staleTime: 60_000 },
  });
  const flags = (flagsData as FeatureFlag[] | undefined) ?? [];

  const [dismissed, setDismissed] = useState(false);

  if (isLoading) {
    return (
      <div className="p-6 space-y-8">
        <div>
          <h1 className="text-xl font-semibold">Betriebskosten</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Lädt echte Kostendaten…</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[...Array(4)].map((_, i) => (
            <Card key={i}><CardContent className="p-5 h-24 animate-pulse bg-muted rounded-lg" /></Card>
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 space-y-8">
        <div>
          <h1 className="text-xl font-semibold">Betriebskosten</h1>
          <p className="text-sm text-muted-foreground mt-0.5">KI, E-Mail und Daten-APIs</p>
        </div>
        <Card>
          <CardContent className="p-8 flex flex-col items-center gap-3 text-center">
            <AlertCircle className="h-8 w-8 text-muted-foreground" />
            <p className="font-medium">Kostendaten konnten nicht geladen werden.</p>
            <p className="text-sm text-muted-foreground">Stelle sicher, dass du als Admin eingeloggt bist und die API erreichbar ist.</p>
          </CardContent>
        </Card>
        <FixedCostTable />
      </div>
    );
  }

  const weeks = data.weeks;
  const chartWeeks: WeekData[] = weeks.map((w) => ({
    label: w.label,
    ai: w.llmCostEur,
    mail: w.mailCostEur,
  }));

  const maxTotal = Math.max(...chartWeeks.map((w) => w.ai + w.mail), 0.01);
  const yMax = Math.ceil((maxTotal * 1.15) / 5) * 5 || 5;
  const yTicks = [0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax].map((v) => parseFloat(v.toFixed(1)));

  const aiPath   = stackedPath(chartWeeks, (w) => w.mail,  (w) => w.ai,   yMax);
  const mailPath = stackedPath(chartWeeks, ()    => 0,     (w) => w.mail, yMax);

  const llmCalls30d = weeks.slice(-4).reduce((s, w) => s + w.llmCalls, 0);
  const mailsSent30d = weeks.slice(-4).reduce((s, w) => s + w.mailsSent, 0);

  const spike = computeSpike(chartWeeks, flags);
  const spikeDismissed = dismissed || (spike.triggered && getSpikeAlertDismissed(spike.latestLabel));

  return (
    <div className="p-6 space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold">Betriebskosten</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          KI, E-Mail und Daten-APIs — echte Daten aus{" "}
          <code className="text-xs bg-muted px-1 rounded">llm_usage_log</code> + Resend API
        </p>
      </div>

      {/* Spike alert banner */}
      {spike.triggered && !spikeDismissed && (
        <SpikeAlertBanner
          spike={spike}
          onDismiss={() => {
            setSpikeAlertDismissed(spike.latestLabel);
            setDismissed(true);
          }}
        />
      )}

      {/* No-data state */}
      {!data.hasData && (
        <Card className="border-dashed">
          <CardContent className="p-6 flex flex-col items-center gap-2 text-center">
            <Bot className="h-7 w-7 text-muted-foreground" />
            <p className="font-medium text-sm">Noch keine LLM-Daten</p>
            <p className="text-xs text-muted-foreground max-w-sm">
              Sobald der erste AI-Coach-Call stattfindet, werden hier echte Kosten angezeigt.
              E-Mail-Daten aus Resend sind unabhängig davon sofort sichtbar.
            </p>
          </CardContent>
        </Card>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard
          label="Gesamtkosten (30 Tage)"
          value={fmtEur(data.total30dEur)}
          sub={`bei ${data.mau.toLocaleString("de-DE")} MAU`}
        />
        <KpiCard
          label="Kosten pro MAU"
          value={fmtEur(data.costPerMau, 4)}
          sub="letzte 30 Tage"
        />
        <KpiCard
          label="Teuerste Kategorie"
          value={data.topCategory}
          badge="Top"
        />
        <KpiCard
          label="Prognose aktueller Monat"
          value={fmtEur(data.monthEstimateEur)}
          sub={data.trendUp ? "↑ Trend steigend" : "↓ Trend fallend"}
        />
      </section>

      {/* Stacked trend chart */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm font-semibold">Kostentrend (12 Wochen) — echte Daten</CardTitle>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#1a1a1a]" />
                KI/LLM
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#777]" />
                E-Mail
              </span>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${CHART_W} ${CHART_H}`}
              className="w-full"
              style={{ minWidth: 320, height: 160 }}
              aria-label="Kostentrend-Chart"
            >
              {yTicks.map((v) => (
                <g key={v}>
                  <line x1={PADDING_L} y1={toY(v, yMax)} x2={CHART_W - PADDING_R} y2={toY(v, yMax)} stroke="#e5e5e5" strokeWidth={1} />
                  <text x={PADDING_L - 4} y={toY(v, yMax) + 4} textAnchor="end" fontSize={9} fill="#999">
                    {v.toFixed(0)}€
                  </text>
                </g>
              ))}
              {chartWeeks.length > 0 && (
                <>
                  <path d={mailPath} fill="#777777" opacity={0.85}><title>E-Mail</title></path>
                  <path d={aiPath}   fill="#1a1a1a" opacity={0.9}><title>KI/LLM</title></path>
                </>
              )}
              {chartWeeks.map((w, i) =>
                i % 2 === 0 ? (
                  <text key={i} x={toX(i, chartWeeks.length)} y={CHART_H - 4} textAnchor="middle" fontSize={9} fill="#999">
                    {w.label}
                  </text>
                ) : null
              )}
            </svg>
          </div>
        </CardContent>
      </Card>

      {/* Category cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <CategoryCard
          title="KI / LLM"
          icon={Bot}
          total={data.llm30dEur}
          grandTotal={data.total30dEur}
          rows={[
            { label: "LLM-Calls (30 Tage)", value: `${llmCalls30d.toLocaleString("de-DE")} Calls` },
            { label: "Fixpreis Foto-Analyse", value: "0,020 €/Call" },
            { label: "Fixpreis Coach/Plan", value: "0,004 / 0,002 €/Call" },
            { label: "Modell", value: "GPT-4o" },
          ]}
        />
        <CategoryCard
          title="E-Mail (Resend)"
          icon={Mail}
          total={data.mail30dEur}
          grandTotal={data.total30dEur}
          rows={[
            { label: "Gesendete Mails (30T)", value: data.resendKeyMissing ? "API-Key fehlt" : `${mailsSent30d.toLocaleString("de-DE")} Mails` },
            { label: "Kosten pro Mail", value: "0,001 €" },
            { label: "Quelle", value: data.resendKeyMissing ? "RESEND_API_KEY nicht gesetzt" : "Resend API (live)" },
          ]}
        />
        <CategoryCard
          title="Daten-APIs"
          icon={Database}
          total={0}
          grandTotal={data.total30dEur}
          rows={[
            { label: "USDA FoodData-Calls", value: "kostenlos" },
            { label: "Barcode-Lookups (OFF)", value: "kostenlos" },
            { label: "Gesamtkosten", value: "0,00 €" },
          ]}
        />
      </section>

      <FixedCostTable />
    </div>
  );
}

function FixedCostTable() {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold">Fixkosten pro Aktion</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6 w-8" />
              <TableHead>Aktion</TableHead>
              <TableHead className="text-right pr-6">Ø{"\u202f"}€/Call</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ACTIONS.map((a) => {
              const Icon = a.icon;
              return (
                <TableRow key={a.label}>
                  <TableCell className="pl-6">
                    <Icon className="h-4 w-4 text-muted-foreground" />
                  </TableCell>
                  <TableCell className="font-medium text-sm">{a.label}</TableCell>
                  <TableCell className="text-right tabular-nums text-sm pr-6">
                    {a.costPerCall > 0
                      ? a.costPerCall.toLocaleString("de-DE", { style: "currency", currency: "EUR", minimumFractionDigits: 3, maximumFractionDigits: 3 })
                      : "kostenlos"}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
