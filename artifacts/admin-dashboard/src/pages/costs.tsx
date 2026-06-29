import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Bot, Mail, Database, Camera, MessageSquare, CalendarDays, ScanLine } from "lucide-react";

// ---------------------------------------------------------------------------
// Deterministic seed (mulberry32) — consistent with demoData.ts
// ---------------------------------------------------------------------------
function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Demo data generation
// ---------------------------------------------------------------------------

const MAU = 487; // demo monthly active users

interface WeekData {
  label: string; // e.g. "KW 18"
  ai: number;    // € KI/LLM
  mail: number;  // € Resend
  data: number;  // € Daten-APIs
}

function buildWeeks(): WeekData[] {
  const rng = mulberry32(0xc0ffe_abc);
  const weeks: WeekData[] = [];

  // 12 weeks ending this week
  const now = new Date();
  const dayOfWeek = now.getDay() === 0 ? 7 : now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - (dayOfWeek - 1));

  for (let i = 11; i >= 0; i--) {
    const d = new Date(monday);
    d.setDate(monday.getDate() - i * 7);
    // ISO week number approximation
    const jan1 = new Date(d.getFullYear(), 0, 1);
    const weekNum = Math.ceil(((d.getTime() - jan1.getTime()) / 86400000 + jan1.getDay() + 1) / 7);

    // Realistic costs for ~500 MAU
    // KI: coach messages (~4/user/week) + daily plans + photo scans
    const coachCalls = Math.round(MAU * (3 + rng() * 2));
    const dailyPlanCalls = Math.round(MAU * (0.6 + rng() * 0.3));
    const photoCalls = Math.round(MAU * (0.2 + rng() * 0.3));
    const aiCost =
      coachCalls * 0.004 +
      dailyPlanCalls * 0.002 +
      photoCalls * 0.020;

    // Mail: ~0.5 mails/user/week on average (welcome, weekly report, reminders)
    const mailsSent = Math.round(MAU * (0.3 + rng() * 0.4));
    const mailCost = mailsSent * 0.001;

    // Data-API: USDA calls, OFF is free
    const usdaCalls = Math.round(MAU * (1 + rng() * 2));
    const dataCost = usdaCalls * 0.0; // USDA free tier; show 0 but list it

    weeks.push({
      label: `KW\u202f${weekNum}`,
      ai: parseFloat(aiCost.toFixed(2)),
      mail: parseFloat(mailCost.toFixed(2)),
      data: parseFloat(dataCost.toFixed(2)),
    });
  }
  return weeks;
}

const WEEKS = buildWeeks();

// Last 30 days ≈ last 4.3 weeks
const last4Weeks = WEEKS.slice(-4);
const total30d = last4Weeks.reduce((s, w) => s + w.ai + w.mail + w.data, 0);
const ai30d = last4Weeks.reduce((s, w) => s + w.ai, 0);
const mail30d = last4Weeks.reduce((s, w) => s + w.mail, 0);
const data30d = last4Weeks.reduce((s, w) => s + w.data, 0);

const costPerMau = total30d / MAU;

// Month projection: extrapolate last 4 weeks to ~4.3 weeks
const rngProj = mulberry32(0xdeadbeef);
const monthProjection = total30d * (30 / 28) * (1 + (rngProj() - 0.5) * 0.06);

// Compare to previous period for trend
const prev4Weeks = WEEKS.slice(-8, -4);
const prevTotal = prev4Weeks.reduce((s, w) => s + w.ai + w.mail + w.data, 0);
const trendUp = monthProjection * (28 / 30) > prevTotal;

// Top category
const cats = [
  { name: "KI/LLM", value: ai30d },
  { name: "E-Mail", value: mail30d },
  { name: "Daten-APIs", value: data30d },
];
const topCat = cats.reduce((a, b) => (b.value > a.value ? b : a)).name;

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

const maxTotal = Math.max(...WEEKS.map((w) => w.ai + w.mail + w.data));
const yMax = Math.ceil((maxTotal * 1.15) / 5) * 5; // round up to nearest 5

function toX(i: number) {
  return PADDING_L + (i / (WEEKS.length - 1)) * innerW;
}
function toY(v: number) {
  return PADDING_T + innerH - (v / yMax) * innerH;
}

function stackedPath(
  weeks: WeekData[],
  base: (w: WeekData) => number,
  top: (w: WeekData) => number
): string {
  const topPts = weeks.map((w, i) => `${toX(i)},${toY(base(w) + top(w))}`);
  const botPts = [...weeks]
    .reverse()
    .map((w, ri) => `${toX(weeks.length - 1 - ri)},${toY(base(w))}`);
  return `M ${topPts.join(" L ")} L ${botPts.join(" L ")} Z`;
}

// Stack order: data (bottom=0) → mail → ai
const aiPath = stackedPath(
  WEEKS,
  (w) => w.mail + w.data,
  (w) => w.ai
);
const mailPath = stackedPath(
  WEEKS,
  (w) => w.data,
  (w) => w.mail
);
const dataPath = stackedPath(
  WEEKS,
  () => 0,
  (w) => w.data
);

// Y-axis ticks
const yTicks = [0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax].map((v) =>
  parseFloat(v.toFixed(1))
);

// ---------------------------------------------------------------------------
// Per-action cost table
// ---------------------------------------------------------------------------
const ACTIONS = [
  {
    icon: Camera,
    label: "Foto-Food-Analyse",
    costPerCall: 0.02,
    callsPerDay: parseFloat(((MAU * 0.25) / 30).toFixed(1)),
  },
  {
    icon: MessageSquare,
    label: "Coach-Nachricht (SSE)",
    costPerCall: 0.004,
    callsPerDay: parseFloat(((MAU * 3.5) / 30).toFixed(1)),
  },
  {
    icon: CalendarDays,
    label: "Tagesplan-Generierung",
    costPerCall: 0.002,
    callsPerDay: parseFloat(((MAU * 0.65) / 30).toFixed(1)),
  },
  {
    icon: Mail,
    label: "Transaktions-E-Mail (Resend)",
    costPerCall: 0.001,
    callsPerDay: parseFloat(((MAU * 0.35) / 30).toFixed(1)),
  },
  {
    icon: Database,
    label: "USDA FoodData-Abfrage",
    costPerCall: 0.0,
    callsPerDay: parseFloat(((MAU * 1.5) / 30).toFixed(1)),
  },
  {
    icon: ScanLine,
    label: "Barcode-Lookup (OFF)",
    costPerCall: 0.0,
    callsPerDay: parseFloat(((MAU * 0.4) / 30).toFixed(1)),
  },
].map((a) => ({
  ...a,
  dailyCost: parseFloat((a.costPerCall * a.callsPerDay).toFixed(3)),
})).sort((a, b) => b.dailyCost - a.dailyCost);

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
// Sub-components
// ---------------------------------------------------------------------------
function KpiCard({
  label,
  value,
  sub,
  badge,
}: {
  label: string;
  value: string;
  sub?: string;
  badge?: string;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-semibold tracking-tight">{value}</span>
          {badge && (
            <Badge variant="outline" className="text-xs">
              {badge}
            </Badge>
          )}
        </div>
        {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
      </CardContent>
    </Card>
  );
}

function CategoryCard({
  title,
  icon: Icon,
  total,
  grandTotal,
  rows,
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
            <span>{pct.toFixed(0)}\u202f%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-foreground"
              style={{ width: `${Math.min(pct, 100)}%` }}
            />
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
  return (
    <div className="p-6 space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold">Betriebskosten</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          KI, E-Mail und Daten-APIs — Demo-Daten (deterministisch)
        </p>
      </div>

      {/* KPI Cards */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard
          label="Gesamtkosten (30 Tage)"
          value={fmtEur(total30d)}
          sub={`bei ${MAU} MAU`}
        />
        <KpiCard
          label="Kosten pro MAU"
          value={fmtEur(costPerMau)}
          sub="letzte 30 Tage"
        />
        <KpiCard
          label="Teuerste Kategorie"
          value={topCat}
          badge="Top"
        />
        <KpiCard
          label="Prognose aktueller Monat"
          value={fmtEur(monthProjection)}
          sub={trendUp ? "↑ Trend steigend" : "↓ Trend fallend"}
        />
      </section>

      {/* Stacked trend chart */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm font-semibold">Kostentrend (12 Wochen)</CardTitle>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#1a1a1a]" />
                KI/LLM
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#777]" />
                E-Mail
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#ccc]" />
                Daten-API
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
              {/* Y-axis ticks */}
              {yTicks.map((v) => (
                <g key={v}>
                  <line
                    x1={PADDING_L}
                    y1={toY(v)}
                    x2={CHART_W - PADDING_R}
                    y2={toY(v)}
                    stroke="#e5e5e5"
                    strokeWidth={1}
                  />
                  <text
                    x={PADDING_L - 4}
                    y={toY(v) + 4}
                    textAnchor="end"
                    fontSize={9}
                    fill="#999"
                  >
                    {v.toFixed(0)}€
                  </text>
                </g>
              ))}

              {/* Stacked areas */}
              <path d={dataPath} fill="#cccccc" opacity={0.85}>
                <title>Daten-API</title>
              </path>
              <path d={mailPath} fill="#777777" opacity={0.85}>
                <title>E-Mail</title>
              </path>
              <path d={aiPath} fill="#1a1a1a" opacity={0.9}>
                <title>KI/LLM</title>
              </path>

              {/* X-axis labels — every 2nd label to avoid crowding */}
              {WEEKS.map((w, i) =>
                i % 2 === 0 ? (
                  <text
                    key={i}
                    x={toX(i)}
                    y={CHART_H - 4}
                    textAnchor="middle"
                    fontSize={9}
                    fill="#999"
                  >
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
          total={ai30d}
          grandTotal={total30d}
          rows={[
            { label: "Coach-Nachrichten", value: `~${Math.round((MAU * 3.5 * 4) / 1000)}k Calls` },
            { label: "Tagesplan-Calls", value: `~${Math.round((MAU * 0.65 * 4) / 100) * 100} Calls` },
            { label: "Foto-Analysen", value: `~${Math.round((MAU * 0.25 * 4) / 100) * 100} Calls` },
            { label: "Modell", value: "GPT-4o" },
          ]}
        />
        <CategoryCard
          title="E-Mail (Resend)"
          icon={Mail}
          total={mail30d}
          grandTotal={total30d}
          rows={[
            { label: "Gesendete Mails", value: `~${Math.round(MAU * 0.35 * 4 * 30)} Mails` },
            { label: "Kosten pro Mail", value: "0,001 €" },
            { label: "Plan", value: "Resend Pay-as-you-go" },
          ]}
        />
        <CategoryCard
          title="Daten-APIs"
          icon={Database}
          total={data30d}
          grandTotal={total30d}
          rows={[
            { label: "USDA FoodData-Calls", value: `~${Math.round((MAU * 1.5 * 30) / 1000)}k` },
            { label: "Kosten (USDA)", value: "0,00 € (kostenlos)" },
            { label: "Barcode-Lookups (OFF)", value: "0,00 € (kostenlos)" },
          ]}
        />
      </section>

      {/* Per-action cost table */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Kosten pro Aktion</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-6 w-8" />
                <TableHead>Aktion</TableHead>
                <TableHead className="text-right">Ø\u202f€/Call</TableHead>
                <TableHead className="text-right">Calls/Tag</TableHead>
                <TableHead className="text-right pr-6">Tageskosten</TableHead>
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
                    <TableCell className="text-right tabular-nums text-sm">
                      {fmtEur(a.costPerCall, 3)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-sm">
                      {a.callsPerDay.toLocaleString("de-DE")}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-sm pr-6">
                      {a.dailyCost > 0 ? fmtEur(a.dailyCost, 3) : "—"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
