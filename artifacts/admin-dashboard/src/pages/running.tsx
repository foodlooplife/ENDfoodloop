import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Activity } from "lucide-react";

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
// Demo data — 12 weeks platform running stats
// ---------------------------------------------------------------------------

interface RunWeek {
  label: string;
  totalKm: number;
  totalRuns: number;
  avgPaceSec: number; // seconds per km
  injury: { low: number; medium: number; high: number }; // fractions of runners
}

interface GoalBucket {
  label: string;
  count: number;
}

function buildRunningData(): { weeks: RunWeek[]; goals: GoalBucket[] } {
  const rng = mulberry32(0xf00d1234);

  // 12 weeks ending this week
  const now = new Date();
  const dayOfWeek = now.getDay() === 0 ? 7 : now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - (dayOfWeek - 1));

  const BASE_RUNNERS = 214; // runner sub-population of demo MAU (487)
  const weeks: RunWeek[] = [];

  for (let i = 11; i >= 0; i--) {
    const d = new Date(monday);
    d.setDate(monday.getDate() - i * 7);
    const jan1 = new Date(d.getFullYear(), 0, 1);
    const weekNum = Math.ceil(
      ((d.getTime() - jan1.getTime()) / 86400000 + jan1.getDay() + 1) / 7
    );

    // Slight growth trend: +1% per week
    const growthFactor = 1 + (11 - i) * 0.01;
    const activeRunners = Math.round(
      BASE_RUNNERS * (0.55 + rng() * 0.2) * growthFactor
    );
    const runsPerRunner = 1.5 + rng() * 1.2;
    const totalRuns = Math.round(activeRunners * runsPerRunner);
    const avgKmPerRun = 6.8 + rng() * 4.2; // 6.8–11 km
    const totalKm = parseFloat((totalRuns * avgKmPerRun).toFixed(1));

    // Pace: 5:30–6:45 /km in seconds
    const avgPaceSec = Math.round(330 + rng() * 75);

    // Injury risk buckets (fractions of runners this week)
    const highFrac = 0.04 + rng() * 0.08;
    const medFrac = 0.12 + rng() * 0.12;
    const lowFrac = 1 - highFrac - medFrac;

    weeks.push({
      label: `KW\u202f${weekNum}`,
      totalKm,
      totalRuns,
      avgPaceSec,
      injury: {
        low: parseFloat(lowFrac.toFixed(3)),
        medium: parseFloat(medFrac.toFixed(3)),
        high: parseFloat(highFrac.toFixed(3)),
      },
    });
  }

  // Goal distribution
  const goalRng = mulberry32(0x90a14200);
  const goalDefs = [
    { label: "5 km", base: 0.18 },
    { label: "10 km", base: 0.28 },
    { label: "Halbmarathon", base: 0.22 },
    { label: "Marathon", base: 0.14 },
    { label: "Abnehmen/Fitness", base: 0.10 },
    { label: "Gesundheit allg.", base: 0.08 },
  ];
  const goals = goalDefs.map((g) => ({
    label: g.label,
    count: Math.round(BASE_RUNNERS * (g.base + (goalRng() - 0.5) * 0.06)),
  }));

  return { weeks, goals };
}

const { weeks: WEEKS, goals: GOALS } = buildRunningData();

// Aggregate KPIs
const lastWeek = WEEKS[WEEKS.length - 1];
const last4 = WEEKS.slice(-4);
const runsThisMonth = last4.reduce((s, w) => s + w.totalRuns, 0);
const runsThisWeek = lastWeek.totalRuns;
const avgKmPerRun = parseFloat(
  (last4.reduce((s, w) => s + w.totalKm, 0) /
    last4.reduce((s, w) => s + w.totalRuns, 0)).toFixed(2)
);

// Average pace from last 4 weeks (weighted by runs)
const weightedPaceSec =
  last4.reduce((s, w) => s + w.avgPaceSec * w.totalRuns, 0) /
  last4.reduce((s, w) => s + w.totalRuns, 0);
const paceMin = Math.floor(weightedPaceSec / 60);
const paceSec = Math.round(weightedPaceSec % 60);
const paceStr = `${paceMin}:${String(paceSec).padStart(2, "0")} /km`;

// Plan adoption (deterministic)
const planAdoptionPct = 63; // 63% of runners have an active run plan

// Active users with ≥1 run this week (no names, just count)
const activeUsersThisWeek = lastWeek.totalRuns; // approximation: 1 run per user min

// ---------------------------------------------------------------------------
// SVG Line Chart helpers
// ---------------------------------------------------------------------------
const CHART_W = 600;
const CHART_H = 160;
const PAD_L = 44;
const PAD_B = 24;
const PAD_R = 12;
const PAD_T = 12;
const INNER_W = CHART_W - PAD_L - PAD_R;
const INNER_H = CHART_H - PAD_T - PAD_B;

const kmValues = WEEKS.map((w) => w.totalKm);
const kmMin = Math.min(...kmValues);
const kmMax = Math.max(...kmValues);
const kmPad = (kmMax - kmMin) * 0.15 || 50;
const yMin = Math.max(0, kmMin - kmPad);
const yMax = kmMax + kmPad;

function toX(i: number) {
  return PAD_L + (i / (WEEKS.length - 1)) * INNER_W;
}
function toY(v: number) {
  return PAD_T + INNER_H - ((v - yMin) / (yMax - yMin)) * INNER_H;
}

const linePath = WEEKS.map((w, i) => `${i === 0 ? "M" : "L"} ${toX(i)},${toY(w.totalKm)}`).join(" ");
const areaPath = `${linePath} L ${toX(WEEKS.length - 1)},${PAD_T + INNER_H} L ${toX(0)},${PAD_T + INNER_H} Z`;

const yTicks = [yMin, yMin + (yMax - yMin) * 0.25, yMin + (yMax - yMin) * 0.5, yMin + (yMax - yMin) * 0.75, yMax];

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

function HBarRow({
  label,
  value,
  max,
  count,
}: {
  label: string;
  value: number;
  max: number;
  count: number;
}) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums">{count.toLocaleString("de-DE")} Nutzer</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full bg-foreground transition-all"
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function RunningPage() {
  const maxGoalCount = Math.max(...GOALS.map((g) => g.count));

  // Latest week injury risk absolute counts
  const injuryWeek = WEEKS[WEEKS.length - 1];
  const BASE_RUNNERS_WEEK = lastWeek.totalRuns; // proxy for active runners this week
  const injuryLowN = Math.round(injuryWeek.injury.low * BASE_RUNNERS_WEEK);
  const injuryMedN = Math.round(injuryWeek.injury.medium * BASE_RUNNERS_WEEK);
  const injuryHighN = Math.round(injuryWeek.injury.high * BASE_RUNNERS_WEEK);
  const injuryMax = Math.max(injuryLowN, injuryMedN, injuryHighN);

  return (
    <div className="p-6 space-y-8">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Activity className="h-5 w-5 text-muted-foreground shrink-0" />
        <div>
          <h1 className="text-xl font-semibold">Lauf-Analytics</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Aggregierte Plattform-Laufdaten — Demo-Daten (deterministisch, anonymisiert)
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard
          label="Läufe diese Woche"
          value={runsThisWeek.toLocaleString("de-DE")}
          sub="aktuelle Kalenderwoche"
        />
        <KpiCard
          label="Läufe diesen Monat"
          value={runsThisMonth.toLocaleString("de-DE")}
          sub="letzte 4 Wochen"
        />
        <KpiCard
          label="Ø Distanz / Lauf"
          value={`${avgKmPerRun.toLocaleString("de-DE")} km`}
          sub="letzte 4 Wochen"
        />
        <KpiCard
          label="Ø Pace"
          value={paceStr}
          sub="letzte 4 Wochen"
        />
      </section>

      {/* Weekly km trend chart */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm font-semibold">
              Wochenkilometer-Trend (12 Wochen)
            </CardTitle>
            <span className="text-xs text-muted-foreground">
              Plattform-Gesamt-km pro Woche
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${CHART_W} ${CHART_H}`}
              className="w-full"
              style={{ minWidth: 320, height: 160 }}
              aria-label="Wochenkilometer-Trend"
            >
              {/* Y-axis ticks & grid */}
              {yTicks.map((v, ti) => (
                <g key={ti}>
                  <line
                    x1={PAD_L}
                    y1={toY(v)}
                    x2={CHART_W - PAD_R}
                    y2={toY(v)}
                    stroke="#e5e5e5"
                    strokeWidth={1}
                  />
                  <text
                    x={PAD_L - 4}
                    y={toY(v) + 4}
                    textAnchor="end"
                    fontSize={9}
                    fill="#999"
                  >
                    {Math.round(v).toLocaleString("de-DE")}
                  </text>
                </g>
              ))}

              {/* Area fill */}
              <path d={areaPath} fill="#1a1a1a" opacity={0.08} />

              {/* Line */}
              <path
                d={linePath}
                fill="none"
                stroke="#1a1a1a"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {/* Min/Max labels */}
              {WEEKS.map((w, i) => {
                if (w.totalKm === kmMax) {
                  return (
                    <text key="max" x={toX(i)} y={toY(w.totalKm) - 6} textAnchor="middle" fontSize={9} fill="#1a1a1a" fontWeight="600">
                      {Math.round(w.totalKm).toLocaleString("de-DE")} km
                    </text>
                  );
                }
                if (w.totalKm === kmMin) {
                  return (
                    <text key="min" x={toX(i)} y={toY(w.totalKm) + 14} textAnchor="middle" fontSize={9} fill="#999">
                      {Math.round(w.totalKm).toLocaleString("de-DE")} km
                    </text>
                  );
                }
                return null;
              })}

              {/* Data points */}
              {WEEKS.map((w, i) => (
                <circle
                  key={i}
                  cx={toX(i)}
                  cy={toY(w.totalKm)}
                  r={3}
                  fill="#1a1a1a"
                />
              ))}

              {/* X-axis labels every 2nd week */}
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

      {/* Goal distribution + Injury risk side by side */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Goal distribution */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Laufziel-Verteilung</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {GOALS.map((g) => (
              <HBarRow
                key={g.label}
                label={g.label}
                value={g.count}
                max={maxGoalCount}
                count={g.count}
              />
            ))}
          </CardContent>
        </Card>

        {/* Injury risk buckets */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold">Verletzungsrisiko (aktuelle KW)</CardTitle>
              <Badge variant="outline" className="text-xs">
                Nutzer mit ≥1 Lauf
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <HBarRow label="Niedriges Risiko" value={injuryLowN} max={injuryMax} count={injuryLowN} />
            <HBarRow label="Mittleres Risiko" value={injuryMedN} max={injuryMax} count={injuryMedN} />
            <HBarRow label="Hohes Risiko" value={injuryHighN} max={injuryMax} count={injuryHighN} />
            <p className="text-xs text-muted-foreground pt-1">
              Basiert auf ACWR-Analyse — nur aggregiert, keine Einzeldaten (DSGVO).
            </p>

            {/* 12-week risk heatmap strip */}
            <div>
              <p className="text-xs text-muted-foreground mb-1.5">Risikoverlauf 12 Wochen</p>
              <div className="flex gap-0.5">
                {WEEKS.map((w, i) => {
                  const highPct = w.injury.high;
                  // Shade: low→light, high→dark
                  const shade =
                    highPct < 0.06
                      ? "#e5e5e5"
                      : highPct < 0.09
                      ? "#a3a3a3"
                      : highPct < 0.12
                      ? "#525252"
                      : "#1a1a1a";
                  return (
                    <div
                      key={i}
                      title={`${w.label}: ${(highPct * 100).toFixed(1)}% Hochrisiko`}
                      style={{ backgroundColor: shade }}
                      className="h-5 flex-1 rounded-sm"
                    />
                  );
                })}
              </div>
              <div className="flex justify-between mt-1">
                <span className="text-[10px] text-muted-foreground">Niedrig</span>
                <span className="text-[10px] text-muted-foreground">Hoch</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Plan adoption */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Plan-Adoption</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-semibold tracking-tight">{planAdoptionPct}\u202f%</span>
            <span className="text-sm text-muted-foreground">der Läufer mit aktivem Laufplan</span>
          </div>
          <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-foreground"
              style={{ width: `${planAdoptionPct}%` }}
            />
          </div>
          <div className="grid grid-cols-2 gap-4 pt-1">
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wide">Mit Plan</div>
              <div className="text-lg font-semibold mt-0.5">
                {Math.round((planAdoptionPct / 100) * activeUsersThisWeek).toLocaleString("de-DE")} Nutzer
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wide">Freies Training</div>
              <div className="text-lg font-semibold mt-0.5">
                {Math.round(((100 - planAdoptionPct) / 100) * activeUsersThisWeek).toLocaleString("de-DE")} Nutzer
              </div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Basis: Nutzer mit mindestens einem Lauf in der aktuellen Woche.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
