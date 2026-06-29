import { useGetAdminRunningAnalytics, getGetAdminRunningAnalyticsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Activity, Loader2 } from "lucide-react";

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

function toX(i: number, total: number) {
  return PAD_L + (i / Math.max(total - 1, 1)) * INNER_W;
}
function toY(v: number, yMin: number, yMax: number) {
  return PAD_T + INNER_H - ((v - yMin) / Math.max(yMax - yMin, 1)) * INNER_H;
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function RunningPage() {
  const { data, isLoading, error } = useGetAdminRunningAnalytics({
    query: { queryKey: getGetAdminRunningAnalyticsQueryKey(), staleTime: 120_000 },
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
        <p className="text-sm text-muted-foreground">Fehler beim Laden der Lauf-Analytics.</p>
      </div>
    );
  }

  const { weeks, goals, planAdoptionPct, activeRunnersCount, usesDemo } = data;

  // KPIs
  const lastWeek = weeks[weeks.length - 1];
  const last4 = weeks.slice(-4);
  const runsThisWeek = lastWeek?.totalRuns ?? 0;
  const runsThisMonth = last4.reduce((s, w) => s + w.totalRuns, 0);

  const kmValues = weeks.map((w) => w.totalKm ?? 0);
  const hasKm = kmValues.some((v) => v > 0);

  const avgKmPerRun = hasKm
    ? parseFloat(
        (
          last4.reduce((s, w) => s + (w.totalKm ?? 0), 0) /
          Math.max(last4.reduce((s, w) => s + w.totalRuns, 0), 1)
        ).toFixed(2)
      )
    : null;

  // Pace
  const hasPace = weeks.some((w) => w.avgPaceSec != null);
  let paceStr: string | null = null;
  if (hasPace) {
    const weightedPaceSec =
      last4.reduce((s, w) => s + (w.avgPaceSec ?? 0) * w.totalRuns, 0) /
      Math.max(last4.reduce((s, w) => s + w.totalRuns, 0), 1);
    const paceMin = Math.floor(weightedPaceSec / 60);
    const paceSec = Math.round(weightedPaceSec % 60);
    paceStr = `${paceMin}:${String(paceSec).padStart(2, "0")} /km`;
  }

  // Active users this week as proxy for plan adoption denominator
  const activeUsersThisWeek = runsThisWeek;

  // Chart
  const yValues = hasKm ? kmValues : weeks.map((w) => w.totalRuns);
  const yMin = Math.max(0, Math.min(...yValues) - (Math.max(...yValues) - Math.min(...yValues)) * 0.15);
  const yMax = Math.max(...yValues) + (Math.max(...yValues) - Math.min(...yValues)) * 0.15 || Math.max(...yValues) + 10;
  const yTicks = [yMin, yMin + (yMax - yMin) * 0.25, yMin + (yMax - yMin) * 0.5, yMin + (yMax - yMin) * 0.75, yMax];

  const linePath = weeks
    .map((w, i) => `${i === 0 ? "M" : "L"} ${toX(i, weeks.length)},${toY(hasKm ? (w.totalKm ?? 0) : w.totalRuns, yMin, yMax)}`)
    .join(" ");
  const areaPath = `${linePath} L ${toX(weeks.length - 1, weeks.length)},${PAD_T + INNER_H} L ${toX(0, weeks.length)},${PAD_T + INNER_H} Z`;

  const maxGoalCount = Math.max(...goals.map((g) => g.count));

  // Latest week injury risk absolute counts
  const injuryWeek = lastWeek;
  const injuryProxy = runsThisWeek;
  const injuryLowN = Math.round((injuryWeek?.injury.low ?? 0.8) * injuryProxy);
  const injuryMedN = Math.round((injuryWeek?.injury.medium ?? 0.15) * injuryProxy);
  const injuryHighN = Math.round((injuryWeek?.injury.high ?? 0.05) * injuryProxy);
  const injuryMax = Math.max(injuryLowN, injuryMedN, injuryHighN, 1);

  const chartLabel = hasKm ? "Plattform-Gesamt-km pro Woche" : "Workouts pro Woche";

  return (
    <div className="p-6 space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Activity className="h-5 w-5 text-muted-foreground shrink-0" />
          <div>
            <h1 className="text-xl font-semibold">Lauf-Analytics</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Aggregierte Plattform-Laufdaten — anonymisiert (DSGVO)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {usesDemo ? (
            <Badge variant="outline" className="text-xs">
              Demo-Daten · {activeRunnersCount} echte Läufer (n&lt;10)
            </Badge>
          ) : (
            <Badge variant="outline" className="text-xs">
              Live-Daten · {activeRunnersCount.toLocaleString("de-DE")} aktive Läufer
            </Badge>
          )}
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
          value={avgKmPerRun != null ? `${avgKmPerRun.toLocaleString("de-DE")} km` : "–"}
          sub={avgKmPerRun != null ? "letzte 4 Wochen" : "Keine Distanzdaten"}
        />
        <KpiCard
          label="Ø Pace"
          value={paceStr ?? "–"}
          sub={paceStr != null ? "letzte 4 Wochen" : "Keine Pace-Daten"}
        />
      </section>

      {/* Weekly trend chart */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm font-semibold">
              {hasKm ? "Wochenkilometer-Trend (12 Wochen)" : "Workout-Trend (12 Wochen)"}
            </CardTitle>
            <span className="text-xs text-muted-foreground">{chartLabel}</span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${CHART_W} ${CHART_H}`}
              className="w-full"
              style={{ minWidth: 320, height: 160 }}
              aria-label="Wochentrend"
            >
              {yTicks.map((v, ti) => (
                <g key={ti}>
                  <line x1={PAD_L} y1={toY(v, yMin, yMax)} x2={CHART_W - PAD_R} y2={toY(v, yMin, yMax)} stroke="#e5e5e5" strokeWidth={1} />
                  <text x={PAD_L - 4} y={toY(v, yMin, yMax) + 4} textAnchor="end" fontSize={9} fill="#999">
                    {Math.round(v).toLocaleString("de-DE")}
                  </text>
                </g>
              ))}

              <path d={areaPath} fill="#1a1a1a" opacity={0.08} />
              <path d={linePath} fill="none" stroke="#1a1a1a" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

              {weeks.map((w, i) => {
                const v = hasKm ? (w.totalKm ?? 0) : w.totalRuns;
                const maxV = Math.max(...yValues);
                const minV = Math.min(...yValues);
                if (v === maxV) {
                  return (
                    <text key="max" x={toX(i, weeks.length)} y={toY(v, yMin, yMax) - 6} textAnchor="middle" fontSize={9} fill="#1a1a1a" fontWeight="600">
                      {hasKm ? `${Math.round(v).toLocaleString("de-DE")} km` : v.toLocaleString("de-DE")}
                    </text>
                  );
                }
                if (v === minV && v !== maxV) {
                  return (
                    <text key="min" x={toX(i, weeks.length)} y={toY(v, yMin, yMax) + 14} textAnchor="middle" fontSize={9} fill="#999">
                      {hasKm ? `${Math.round(v).toLocaleString("de-DE")} km` : v.toLocaleString("de-DE")}
                    </text>
                  );
                }
                return null;
              })}

              {weeks.map((w, i) => (
                <circle key={i} cx={toX(i, weeks.length)} cy={toY(hasKm ? (w.totalKm ?? 0) : w.totalRuns, yMin, yMax)} r={3} fill="#1a1a1a" />
              ))}

              {weeks.map((w, i) =>
                i % 2 === 0 ? (
                  <text key={i} x={toX(i, weeks.length)} y={CHART_H - 4} textAnchor="middle" fontSize={9} fill="#999">
                    {w.label}
                  </text>
                ) : null
              )}
            </svg>
          </div>
        </CardContent>
      </Card>

      {/* Goal distribution + Injury risk */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold">Laufziel-Verteilung</CardTitle>
              <Badge variant="outline" className="text-xs">Demo-Verteilung</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {goals.map((g) => (
              <HBarRow key={g.label} label={g.label} value={g.count} max={maxGoalCount} count={g.count} />
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold">Verletzungsrisiko (aktuelle KW)</CardTitle>
              <Badge variant="outline" className="text-xs">Nutzer mit ≥1 Lauf</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <HBarRow label="Niedriges Risiko" value={injuryLowN} max={injuryMax} count={injuryLowN} />
            <HBarRow label="Mittleres Risiko" value={injuryMedN} max={injuryMax} count={injuryMedN} />
            <HBarRow label="Hohes Risiko" value={injuryHighN} max={injuryMax} count={injuryHighN} />
            <p className="text-xs text-muted-foreground pt-1">
              Basiert auf ACWR-Analyse — nur aggregiert, keine Einzeldaten (DSGVO).
            </p>

            <div>
              <p className="text-xs text-muted-foreground mb-1.5">Risikoverlauf 12 Wochen</p>
              <div className="flex gap-0.5">
                {weeks.map((w, i) => {
                  const highPct = w.injury.high;
                  const shade =
                    highPct < 0.06 ? "#e5e5e5" : highPct < 0.09 ? "#a3a3a3" : highPct < 0.12 ? "#525252" : "#1a1a1a";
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
            <span className="text-3xl font-semibold tracking-tight">{planAdoptionPct.toLocaleString("de-DE", { maximumFractionDigits: 1 })}\u202f%</span>
            <span className="text-sm text-muted-foreground">
              {usesDemo ? "der Läufer mit aktivem Laufplan" : "der aktiven Läufer mit ≥3 aktiven Wochen (letzte 4)"}
            </span>
          </div>
          <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
            <div className="h-full rounded-full bg-foreground" style={{ width: `${Math.min(planAdoptionPct, 100)}%` }} />
          </div>
          <div className="grid grid-cols-2 gap-4 pt-1">
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wide">Konsistent aktiv</div>
              <div className="text-lg font-semibold mt-0.5">
                {Math.round((planAdoptionPct / 100) * activeUsersThisWeek).toLocaleString("de-DE")} Nutzer
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wide">Weniger regelmäßig</div>
              <div className="text-lg font-semibold mt-0.5">
                {Math.round(((100 - planAdoptionPct) / 100) * activeUsersThisWeek).toLocaleString("de-DE")} Nutzer
              </div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Basis: Nutzer mit mindestens einem Workout in der aktuellen Woche.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
