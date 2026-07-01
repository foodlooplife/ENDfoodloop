// FoodLoop Partner — B2B dashboard domain types.
// All values are deterministic, anonymized demo aggregates. No individual
// personally identifiable health data ever appears here.

export type PartnerRoleId =
  | "gym"
  | "runclub"
  | "corporate"
  | "insurance"
  | "physio";

export interface PartnerRoleMeta {
  id: PartnerRoleId;
  /** Short role label, e.g. "Gym". */
  label: string;
  /** Demo organisation name shown in the header. */
  orgName: string;
  /** One-line description of the partner type. */
  tagline: string;
  /** Lucide icon name used in the role switcher. */
  icon: string;
}

/** A headline KPI tile. */
export interface Kpi {
  id: string;
  label: string;
  /** Pre-formatted display value, e.g. "1.284" or "78 %". */
  value: string;
  /** Signed change vs. the comparison period. */
  delta: number;
  /** How the delta is expressed, e.g. "%", "pp", "" (absolute). */
  deltaUnit: string;
  /** Comparison hint, e.g. "vs. Vormonat". */
  deltaLabel: string;
  /** Whether the delta direction is good (drives the up/down icon meaning). */
  positive: boolean;
  /** Optional sparkline series for the tile. */
  trend?: number[];
}

/** A single point in a labelled time series. */
export interface SeriesPoint {
  label: string;
  value: number;
}

/** A labelled categorical bar value. */
export interface BarDatum {
  label: string;
  value: number;
}

/** A stacked risk/segment band over time. */
export interface StackedPoint {
  label: string;
  low: number;
  medium: number;
  high: number;
}

/**
 * An anonymized cohort row. When `suppressed` is true (members < MIN_COHORT_N)
 * every metric value is null and the UI must show the suppression notice.
 */
export interface Cohort {
  id: string;
  label: string;
  members: number;
  suppressed: boolean;
  metrics: Record<string, number | null>;
}

// ---------- role-specific dashboards ----------

export interface GymDashboard {
  membershipTrend: SeriesPoint[]; // active members over months
  classBookings: BarDatum[]; // bookings by class type
  frequencyDistribution: BarDatum[]; // training sessions / week buckets
  retentionCohorts: Cohort[]; // by join month, with retention % (suppressed if small)
  progressBands: BarDatum[]; // anonymized score-band distribution
  revenueTrend: SeriesPoint[]; // partner revenue (EUR) over months
  leadsFunnel: BarDatum[]; // lead funnel stages
}

export interface RunClubDashboard {
  participationTrend: SeriesPoint[]; // active runners over weeks
  runsByType: BarDatum[]; // easy / tempo / interval / long
  communityGrowth: SeriesPoint[]; // total members over months
  challengeProgress: { id: string; title: string; participants: number; progress: number }[];
  rankings: { rank: number; handle: string; distanceKm: number; runs: number }[]; // pseudonymous
  events: { id: string; title: string; dayLabel: string; spots: number; booked: number }[];
}

export interface CorporateDashboard {
  stressTrend: SeriesPoint[]; // group avg stress index (lower better)
  sleepTrend: SeriesPoint[]; // group avg sleep score
  recoveryTrend: SeriesPoint[]; // group avg recovery score
  burnoutBands: StackedPoint[]; // burnout-risk distribution over months
  preventionIndicators: { id: string; label: string; value: number; target: number }[];
  challengeParticipation: BarDatum[]; // participation by department challenge
  cohorts: Cohort[]; // teams with avgScore/recover/move/fuel/mind/stress + suppression
}

export interface InsuranceDashboard {
  preventionUsage: BarDatum[]; // usage by program
  adherenceTrend: SeriesPoint[]; // program adherence over quarters
  outcomeTrend: SeriesPoint[]; // anonymized aggregate outcome index over quarters
  riskTrends: StackedPoint[]; // population risk bands over quarters
  participationSegments: Cohort[]; // by region/segment with participation + suppression
}

export interface PhysioDashboard {
  painTrend: SeriesPoint[]; // cohort avg pain (0-10, lower better) over weeks
  mobilityTrend: SeriesPoint[]; // cohort avg mobility (0-100) over weeks
  adherenceDistribution: BarDatum[]; // exercise-adherence buckets
  rtsBreakdown: BarDatum[]; // return-to-sport status counts
  programCohorts: Cohort[]; // by rehab program with adherence/painDrop + suppression
  // Program/cohort-level signals only — never individual patients. Suppressed
  // when the underlying cohort is below MIN_COHORT_N.
  alerts: { id: string; program: string; message: string; severity: "warn" | "info" }[];
}

export interface PartnerDashboards {
  gym: GymDashboard;
  runclub: RunClubDashboard;
  corporate: CorporateDashboard;
  insurance: InsuranceDashboard;
  physio: PhysioDashboard;
}

/** KPI rows keyed per role. */
export type RoleKpis = Record<PartnerRoleId, Kpi[]>;

/** Role-specific privacy / anonymization note shown on each dashboard. */
export type RolePrivacyNote = Record<PartnerRoleId, string>;

// ─── Time Range ─────────────────────────────────────────────────────────────

export type TimeRangePreset = "7d" | "30d" | "90d" | "custom";

export interface TimeRange {
  preset: TimeRangePreset;
  customFrom?: string;
  customTo?: string;
}

export const TIME_RANGE_LABELS: Record<TimeRangePreset, string> = {
  "7d": "Letzte 7 Tage",
  "30d": "Letzte 30 Tage",
  "90d": "Letzte 90 Tage",
  custom: "Benutzerdefiniert",
};

export function presetToDays(range: TimeRange): number {
  switch (range.preset) {
    case "7d": return 7;
    case "30d": return 30;
    case "90d": return 90;
    case "custom": {
      if (range.customFrom && range.customTo) {
        const diff = new Date(range.customTo).getTime() - new Date(range.customFrom).getTime();
        return Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)));
      }
      return 90;
    }
  }
}

/** Returns ISO date strings (YYYY-MM-DD) for the from/to boundaries of a range. */
export function rangeToDateStrings(range: TimeRange): { from: string; to: string } {
  const today = new Date();
  const toStr = today.toISOString().slice(0, 10);

  if (range.preset === "custom" && range.customFrom && range.customTo) {
    return { from: range.customFrom, to: range.customTo };
  }

  const days = presetToDays(range);
  const from = new Date(today);
  from.setDate(today.getDate() - days + 1);
  return { from: from.toISOString().slice(0, 10), to: toStr };
}
