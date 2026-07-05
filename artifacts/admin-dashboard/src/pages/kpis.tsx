import { useState } from "react";
import { useGetAdminKpis, getGetAdminKpisQueryKey } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert } from "lucide-react";

type WindowDays = 7 | 30 | 90;
type Cohort = "all" | "free" | "athlete" | "longevity";

const COHORT_LABELS: Record<Cohort, string> = {
  all: "Alle Nutzer",
  free: "Free",
  athlete: "Athlete",
  longevity: "Longevity",
};

const PILLAR_LABELS: Record<string, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

function fmtPct(v: number | null | undefined, digits = 0): string {
  if (v == null) return "—";
  return `${v.toFixed(digits)}%`;
}

function fmtRate(v: number | null | undefined, digits = 0): string {
  if (v == null) return "—";
  return `${(v * 100).toFixed(digits)}%`;
}

function fmtNum(v: number | null | undefined, digits = 1): string {
  if (v == null) return "—";
  return v.toFixed(digits);
}

// ---------------------------------------------------------------------------
// KPI card with optional critical-threshold highlighting (Kap. 17: e.g.
// Unsafe Rate > 0 must visually stand out from the rest of the dashboard).
// ---------------------------------------------------------------------------
function KpiCard({
  label,
  value,
  sub,
  sampleSize,
  critical,
  warn,
}: {
  label: string;
  value: string;
  sub?: string;
  sampleSize?: number;
  critical?: boolean;
  warn?: boolean;
}) {
  return (
    <Card
      className={
        critical
          ? "border-2 border-foreground bg-foreground text-background"
          : warn
            ? "border-2 border-foreground"
            : ""
      }
    >
      <CardContent className="p-5">
        <div
          className={`flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide ${
            critical ? "text-background/70" : "text-muted-foreground"
          }`}
        >
          {critical && <AlertTriangle className="h-3.5 w-3.5" />}
          {label}
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-semibold tracking-tight">{value}</span>
        </div>
        {(sub || sampleSize != null) && (
          <div className={`mt-1 text-xs ${critical ? "text-background/70" : "text-muted-foreground"}`}>
            {sub}
            {sub && sampleSize != null ? " · " : ""}
            {sampleSize != null ? `n=${sampleSize}` : ""}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">{children}</div>
    </section>
  );
}

function PillarCoverageBars({
  pillarCoverage,
}: {
  pillarCoverage: { pillar: string; coveragePct: number; daysWithData: number; totalDays: number }[];
}) {
  return (
    <Card className="col-span-2 md:col-span-3 xl:col-span-4">
      <CardContent className="p-5 space-y-4">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Datenabdeckung pro Säule
        </div>
        <div className="space-y-3">
          {pillarCoverage.map((p) => (
            <div key={p.pillar} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-medium">{PILLAR_LABELS[p.pillar] ?? p.pillar}</span>
                <span className="tabular-nums text-muted-foreground">
                  {fmtPct(p.coveragePct)} ({p.daysWithData}/{p.totalDays} Tage)
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-foreground transition-all"
                  style={{ width: `${Math.min(p.coveragePct, 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Fuel/Mind-Abdeckung basiert auf serverseitigen Proxy-Signalen (Körperkomposition,
          Stress-/Recovery-Index) — echtes Ernährungs-/Achtsamkeits-Tracking bleibt geräteseitig
          (AsyncStorage) und fließt nicht in diese Kennzahl ein.
        </p>
      </CardContent>
    </Card>
  );
}

export default function KpisPage() {
  const [windowDays, setWindowDays] = useState<WindowDays>(30);
  const [cohort, setCohort] = useState<Cohort>("all");

  const params = { windowDays, cohort };
  const { data, isLoading, error } = useGetAdminKpis(params, {
    query: { queryKey: getGetAdminKpisQueryKey(params), staleTime: 60_000 },
  });

  return (
    <div className="p-6 space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">Core-Engine KPIs</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Daten, Score, Recommendation-Outcome und Safety-Compliance im Aggregat.
          </p>
        </div>
        <div className="flex gap-2">
          <Select value={String(windowDays)} onValueChange={(v) => setWindowDays(Number(v) as WindowDays)}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">Letzte 7 Tage</SelectItem>
              <SelectItem value="30">Letzte 30 Tage</SelectItem>
              <SelectItem value="90">Letzte 90 Tage</SelectItem>
            </SelectContent>
          </Select>
          <Select value={cohort} onValueChange={(v) => setCohort(v as Cohort)}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(COHORT_LABELS) as Cohort[]).map((c) => (
                <SelectItem key={c} value={c}>
                  {COHORT_LABELS[c]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading && (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}

      {!isLoading && (error || !data) && (
        <p className="text-sm text-muted-foreground">Fehler beim Laden der KPIs.</p>
      )}

      {!isLoading && data && data.suppressed && (
        <Card className="border-2 border-foreground">
          <CardContent className="p-5 flex items-center gap-3">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <div className="text-sm">
              <p className="font-medium">Kohorte unterdrückt (n={data.cohortSize} &lt; 10)</p>
              <p className="text-muted-foreground">
                Zu wenige Nutzer:innen in „{COHORT_LABELS[cohort]}“ für eine
                nicht-reidentifizierbare Auswertung (Kap. 13 B2B-Schutz, Mindestgröße 10).
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {!isLoading && data && !data.suppressed && (
        <>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="outline">{data.cohortSize.toLocaleString("de-DE")} Nutzer:innen</Badge>
            <span>
              Zeitraum: {data.windowDays} Tage · Stand{" "}
              {new Date(data.generatedAt).toLocaleString("de-DE")}
            </span>
          </div>

          <Section title="Daten">
            <PillarCoverageBars pillarCoverage={data.data.pillarCoverage} />
            <KpiCard
              label="Ø Quality Score"
              value={fmtNum(data.data.avgQualityScore, 0)}
              sub="0–100, aus daily_health_summary"
              sampleSize={data.data.daysWithQualityScore}
            />
          </Section>

          <Section title="Score">
            <KpiCard
              label="Unerwartete Sprünge"
              value={fmtRate(data.score.unexpectedJumpRate)}
              sub="Score-Sprung ohne Datenänderung"
              sampleSize={data.score.totalTransitions}
              warn={(data.score.unexpectedJumpRate ?? 0) > 0.05}
              critical={(data.score.unexpectedJumpRate ?? 0) > 0.15}
            />
            <KpiCard
              label="Explainability Rate"
              value={fmtRate(data.score.explainabilityRate)}
              sub="Top-Driver/-Blocker vorhanden"
              sampleSize={data.score.totalScores}
              warn={data.score.explainabilityRate != null && data.score.explainabilityRate < 0.9}
            />
          </Section>

          <Section title="Recommendation-Outcome">
            <KpiCard
              label="Adherence Rate"
              value={fmtRate(data.recommendation.adherenceRate)}
              sub="erledigt / bewertete Empfehlungen"
              sampleSize={data.recommendation.adherenceSampleSize}
            />
            <KpiCard
              label="Perceived Helpfulness"
              value={fmtRate(data.recommendation.perceivedHelpfulnessRate)}
              sub="„besser“ / bewertete Wirkung"
              sampleSize={data.recommendation.helpfulnessSampleSize}
            />
            <KpiCard
              label="Next-Day Recovery Delta"
              value={fmtNum(data.recommendation.nextDayRecoveryDelta, 2)}
              sub="Ø outcome_delta (Recovery/Plan-Anpassung)"
              sampleSize={data.recommendation.recoveryDeltaSampleSize}
            />
          </Section>

          <Section title="Safety & Compliance">
            <KpiCard
              label="Unsafe Recommendation Rate"
              value={fmtRate(data.safety.unsafeRecommendationRate, 2)}
              sub={`${data.safety.unsafeCount} Red-Flags / ${data.safety.totalRecommendations} Empfehlungen`}
              critical={data.safety.unsafeCount > 0}
            />
            <KpiCard
              label="Export/Delete-SLA"
              value={fmtPct(data.safety.exportDeleteSlaCompliancePct)}
              sub="fristgerecht erledigt"
              sampleSize={data.safety.slaSampleSize}
              warn={
                data.safety.exportDeleteSlaCompliancePct != null &&
                data.safety.exportDeleteSlaCompliancePct < 100
              }
            />
            {data.safety.unsafeCount === 0 && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <CheckCircle2 className="h-4 w-4" />
                Keine unsicheren Empfehlungen im Zeitraum.
              </div>
            )}
          </Section>
        </>
      )}
    </div>
  );
}
