import { Kpi, StackedPoint, TimeRangePreset, TIME_RANGE_LABELS } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowDownRight, ArrowUpRight, ShieldAlert, Download, Calendar, Users, Activity } from "lucide-react";
import { LineChart, Line, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, AreaChart, Area } from "recharts";
import { useTimeRange } from "@/context/TimeRangeContext";
import { useState } from "react";

export function KpiGrid({ kpis }: { kpis: Kpi[] }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-8">
      {kpis.map((kpi) => (
        <Card key={kpi.id} className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">{kpi.label}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{kpi.value}</div>
            <div className="flex items-center text-xs mt-1">
              {kpi.positive ? (
                <ArrowUpRight className="w-4 h-4 mr-1 text-foreground" />
              ) : (
                <ArrowDownRight className="w-4 h-4 mr-1 text-muted-foreground" />
              )}
              <span className={`font-medium ${kpi.positive ? "text-foreground" : "text-muted-foreground"}`}>
                {kpi.delta > 0 ? "+" : ""}
                {kpi.delta}
                {kpi.deltaUnit}
              </span>
              <span className="text-muted-foreground ml-1">{kpi.deltaLabel}</span>
            </div>
            {kpi.trend && kpi.trend.length > 0 && (
              <div className="h-10 mt-4 opacity-70">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={kpi.trend.map((v, i) => ({ value: v, index: i }))}>
                    <Line
                      type="monotone"
                      dataKey="value"
                      stroke="currentColor"
                      strokeWidth={2}
                      dot={false}
                      className="text-foreground"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function PrivacyBanner({ note }: { note: string }) {
  return (
    <div className="flex items-start gap-3 p-4 bg-muted/50 rounded-lg border border-border mb-8">
      <ShieldAlert className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
      <p className="text-sm text-muted-foreground leading-relaxed">{note}</p>
    </div>
  );
}

export function SuppressedCell({ colSpan }: { colSpan: number }) {
  return (
    <td colSpan={colSpan} className="p-4 text-center">
      <div className="inline-flex items-center gap-2 px-3 py-1 bg-muted/50 rounded-full border border-border">
        <ShieldAlert className="w-4 h-4 text-muted-foreground" />
        <span className="text-xs font-medium text-muted-foreground">Zu wenige Daten (n &lt; 10)</span>
      </div>
    </td>
  );
}

export function SimpleBarChart({ data, dataKey = "value", labelKey = "label", height = 300 }: { data: any[], dataKey?: string, labelKey?: string, height?: number }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <XAxis dataKey={labelKey} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} />
          <Tooltip 
            cursor={{ fill: "hsl(var(--muted))" }} 
            contentStyle={{ backgroundColor: "hsl(var(--card))", borderRadius: "0.5rem", border: "1px solid hsl(var(--border))" }} 
          />
          <Bar dataKey={dataKey} fill="currentColor" radius={[4, 4, 0, 0]} className="text-foreground" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SimpleLineChart({ data, dataKey = "value", labelKey = "label", height = 300 }: { data: any[], dataKey?: string, labelKey?: string, height?: number }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <XAxis dataKey={labelKey} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} />
          <Tooltip 
            contentStyle={{ backgroundColor: "hsl(var(--card))", borderRadius: "0.5rem", border: "1px solid hsl(var(--border))" }} 
          />
          <Line type="monotone" dataKey={dataKey} stroke="currentColor" strokeWidth={2} dot={{ r: 4, fill: "hsl(var(--background))", strokeWidth: 2 }} activeDot={{ r: 6 }} className="text-foreground" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StackedAreaChart({ data, height = 300 }: { data: StackedPoint[], height?: number }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} />
          <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", borderRadius: "0.5rem", border: "1px solid hsl(var(--border))" }} />
          <Area type="monotone" dataKey="low" stackId="1" stroke="transparent" fill="hsl(var(--chart-5))" name="Niedrig" />
          <Area type="monotone" dataKey="medium" stackId="1" stroke="transparent" fill="hsl(var(--chart-3))" name="Mittel" />
          <Area type="monotone" dataKey="high" stackId="1" stroke="transparent" fill="hsl(var(--chart-1))" name="Hoch" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** A horizontal value-vs-target indicator row, grayscale. */
export function IndicatorBar({ label, value, target }: { label: string; value: number; target: number }) {
  const reached = value >= target;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-foreground">{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {value}% <span className="opacity-60">/ Ziel {target}%</span>
        </span>
      </div>
      <div className="relative h-2 rounded-full bg-muted overflow-hidden">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-foreground transition-all"
          style={{ width: `${Math.min(100, value)}%` }}
        />
        <div
          className="absolute inset-y-0 w-px bg-foreground/60"
          style={{ left: `${Math.min(100, target)}%` }}
          aria-hidden
        />
      </div>
      <div className="text-[11px] text-muted-foreground">{reached ? "Ziel erreicht" : "unter Ziel"}</div>
    </div>
  );
}

/** A labelled horizontal progress row (0–100%). */
export function ProgressRow({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-foreground">{label}</span>
        <span className="text-muted-foreground tabular-nums">{sub ?? `${value}%`}</span>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div className="h-full rounded-full bg-foreground transition-all" style={{ width: `${Math.min(100, value)}%` }} />
      </div>
    </div>
  );
}

// ─── Time Range Picker ────────────────────────────────────────────────────────

const PRESETS: TimeRangePreset[] = ["7d", "30d", "90d", "custom"];

export function DateRangePicker() {
  const { range, setPreset, setCustomRange } = useTimeRange();
  const [showCustom, setShowCustom] = useState(range.preset === "custom");

  const handlePreset = (preset: TimeRangePreset) => {
    setPreset(preset);
    setShowCustom(preset === "custom");
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1 p-1 bg-muted/60 rounded-lg border border-border">
        <Calendar className="w-4 h-4 text-muted-foreground ml-1 shrink-0" />
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => handlePreset(preset)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              range.preset === preset
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground hover:bg-muted"
            }`}
          >
            {TIME_RANGE_LABELS[preset]}
          </button>
        ))}
      </div>
      {showCustom && (
        <div className="flex items-center gap-2 text-sm">
          <label className="text-muted-foreground text-xs shrink-0">Von</label>
          <input
            type="date"
            defaultValue={range.customFrom}
            onChange={(e) =>
              setCustomRange(e.target.value, range.customTo ?? new Date().toISOString().slice(0, 10))
            }
            className="flex-1 min-w-0 px-2 py-1 text-xs rounded-md border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-foreground"
          />
          <label className="text-muted-foreground text-xs shrink-0">Bis</label>
          <input
            type="date"
            defaultValue={range.customTo}
            onChange={(e) =>
              setCustomRange(range.customFrom ?? new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10), e.target.value)
            }
            className="flex-1 min-w-0 px-2 py-1 text-xs rounded-md border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-foreground"
          />
        </div>
      )}
    </div>
  );
}

// ─── Export Button ────────────────────────────────────────────────────────────

interface ExportButtonProps {
  onExport: () => void;
  label?: string;
}

export function ExportButton({ onExport, label = "Bericht exportieren" }: ExportButtonProps) {
  return (
    <button
      type="button"
      onClick={onExport}
      className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-background text-sm font-medium text-foreground hover:bg-muted transition-colors"
    >
      <Download className="w-4 h-4" />
      {label}
    </button>
  );
}

// ─── Dashboard Toolbar ────────────────────────────────────────────────────────

interface DashboardToolbarProps {
  onExport: () => void;
}

export function DashboardToolbar({ onExport }: DashboardToolbarProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start gap-3 justify-between mb-6">
      <DateRangePicker />
      <ExportButton onExport={onExport} />
    </div>
  );
}

// ─── Live Analytics Banner ────────────────────────────────────────────────────
//
// Shows real server-side participant counts and metrics for the selected range.
// Suppressed when cohort < 10; gracefully hidden on auth errors (403/404).

export function LiveAnalyticsBanner() {
  const { analytics, analyticsLoading, analyticsError } = useTimeRange();

  // Not yet authenticated / partner not approved — hide silently
  if (analyticsError) return null;

  if (analyticsLoading) {
    return (
      <div className="flex items-center gap-2 p-3 rounded-lg border border-border bg-muted/30 text-xs text-muted-foreground mb-6 animate-pulse">
        <Activity className="w-4 h-4 shrink-0" />
        <span>Live-Daten werden geladen …</span>
      </div>
    );
  }

  if (!analytics) return null;

  if (analytics.suppressed) {
    return (
      <div className="flex items-center gap-2 p-3 rounded-lg border border-border bg-muted/30 mb-6">
        <ShieldAlert className="w-4 h-4 text-muted-foreground shrink-0" />
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Live: </span>
          Aktive Teilnehmer im Zeitraum: {"< 10"} — Metriken anonymisiert (n&nbsp;&lt;&nbsp;10).
        </p>
      </div>
    );
  }

  const { participantCount, metrics } = analytics;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 p-3 rounded-lg border border-border bg-muted/30 mb-6">
      <div className="flex items-center gap-1.5">
        <Users className="w-4 h-4 text-muted-foreground shrink-0" />
        <span className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">{participantCount}</span>
          {" "}aktive Teilnehmer (Live)
        </span>
      </div>
      {metrics.checkIns != null && (
        <span className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">{metrics.checkIns}</span> Check-ins
        </span>
      )}
      {metrics.adherence != null && (
        <span className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">{metrics.adherence}%</span> Adherence
        </span>
      )}
    </div>
  );
}
