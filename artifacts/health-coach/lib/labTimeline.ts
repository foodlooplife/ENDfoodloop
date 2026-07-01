// FoodLoop Lab Timeline engine — fully deterministic.
//
// Builds the long-horizon "Health Timeline" series from the existing demo
// Health Graph (DayMetrics history) PLUS deterministically derived lab/body
// values. The derived values are NOT real measurements — they are a seeded,
// stable demo heuristic (mulberry32 keyed by metric+date), clearly labeled as
// such in the UI. No external lab/wearable APIs, no diagnoses.
//
// The Biological Score in scoreEngine.ts remains the single source of truth;
// this engine only visualizes historical metrics, it never changes the score.

import { PILLAR_META } from "./scoreEngine";
import {
  DayMetrics,
  LabChartDims,
  LabChartGeometry,
  LabEntry,
  LabMetric,
  LabMetricCategory,
  LabMetricDirection,
  LabPoint,
  LabStats,
  LabSummary,
  LabSummaryEntry,
  PillarKey,
} from "./types";
import type { DayActions } from "./feedbackLoop";

// ---------- deterministic helpers ----------
function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}
function mean(a: number[]) {
  return a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
}
function roundTo(v: number, decimals: number) {
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
}

/** Stable 32-bit FNV-1a hash (seeds per-metric / per-day noise). */
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rngFrom(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Deterministic noise in [-amp, amp] for a given metric + day. */
function noiseFor(key: string, date: string, amp: number) {
  return (rngFrom(hashStr(`${key}:${date}`))() - 0.5) * 2 * amp;
}

// ---------- metric definitions ----------
interface BaseDef {
  key: string;
  label: string;
  unit: string;
  icon: string;
  category: LabMetricCategory;
  direction: LabMetricDirection;
  precision: number;
  description: string;
}

interface DerivedDef extends BaseDef {
  start: number; // value ~90 days ago
  end: number; // value today
  amp: number; // wobble + noise amplitude
  min: number; // clamp floor
  max: number; // clamp ceiling
}

// Vitals are read straight from the existing Health Graph.
const VITAL_DEFS: (BaseDef & {
  read: (d: DayMetrics) => number;
  /** Optional rolling transform over the read values (e.g. fitness load). */
  rolling?: number;
})[] = [
  {
    key: "hrv",
    label: "HRV",
    unit: "ms",
    icon: "activity",
    category: "vitals",
    direction: "higher_is_better",
    precision: 0,
    description: "Herzratenvariabilität (RMSSD) — Erholungssignal des Nervensystems.",
    read: (d) => d.hrv,
  },
  {
    key: "restingHR",
    label: "Ruhepuls",
    unit: "bpm",
    icon: "heart",
    category: "vitals",
    direction: "lower_is_better",
    precision: 0,
    description: "Ruhe-Herzfrequenz — niedriger deutet auf bessere Erholung hin.",
    read: (d) => d.restingHR,
  },
  {
    key: "sleep",
    label: "Schlafdauer",
    unit: "h",
    icon: "moon",
    category: "vitals",
    direction: "higher_is_better",
    precision: 1,
    description: "Gesamte Schlafzeit pro Nacht.",
    read: (d) => d.sleepDuration / 60,
  },
  {
    key: "recovery",
    label: "Recovery-Verlauf",
    unit: "/5",
    icon: "refresh-ccw",
    category: "vitals",
    direction: "higher_is_better",
    precision: 1,
    description: "Subjektives Erholungsgefühl aus dem täglichen Check-in.",
    read: (d) => d.subjectiveRecovery,
  },
  {
    key: "stress",
    label: "Stress",
    unit: "/5",
    icon: "wind",
    category: "vitals",
    direction: "lower_is_better",
    precision: 1,
    description: "Subjektives Stresslevel — niedriger ist besser.",
    read: (d) => d.stress,
  },
  {
    key: "fitness",
    label: "Trainingsfortschritt",
    unit: "Last",
    icon: "trending-up",
    category: "vitals",
    direction: "higher_is_better",
    precision: 0,
    description: "Chronische Trainingslast (14-Tage-Mittel) — deine Fitness-Basis.",
    read: (d) => d.trainingLoad,
    rolling: 14,
  },
];

// Body composition — deterministic demo values (gentle, motivating trends).
const BODY_DEFS: DerivedDef[] = [
  {
    key: "weight",
    label: "Gewicht",
    unit: "kg",
    icon: "minus-circle",
    category: "body",
    direction: "lower_is_better",
    precision: 1,
    description: "Körpergewicht (Demo-Wert).",
    start: 74.2,
    end: 71.6,
    amp: 0.35,
    min: 60,
    max: 90,
  },
  {
    key: "bodyFat",
    label: "Körperfett",
    unit: "%",
    icon: "percent",
    category: "body",
    direction: "lower_is_better",
    precision: 1,
    description: "Körperfettanteil (Demo-Wert).",
    start: 24.6,
    end: 21.2,
    amp: 0.4,
    min: 12,
    max: 40,
  },
  {
    key: "visceralFat",
    label: "Viszeralfett",
    unit: "",
    icon: "shield",
    category: "body",
    direction: "lower_is_better",
    precision: 1,
    description: "Viszeralfett-Index (Demo-Wert) — Bauchfett-Indikator.",
    start: 10.0,
    end: 8.8,
    amp: 0.15,
    min: 1,
    max: 30,
  },
  {
    key: "muscleMass",
    label: "Muskelmasse",
    unit: "kg",
    icon: "zap",
    category: "body",
    direction: "higher_is_better",
    precision: 1,
    description: "Magermasse (Demo-Wert).",
    start: 30.4,
    end: 31.7,
    amp: 0.25,
    min: 20,
    max: 50,
  },
];

// Lab values — deterministic demo heuristic, never a medical measurement.
const LAB_DEFS: DerivedDef[] = [
  {
    key: "vitaminD",
    label: "Vitamin D",
    unit: "ng/ml",
    icon: "sun",
    category: "lab",
    direction: "higher_is_better",
    precision: 0,
    description: "25-OH-Vitamin-D (Demo-Wert).",
    start: 28,
    end: 42,
    amp: 1.6,
    min: 10,
    max: 80,
  },
  {
    key: "cholesterol",
    label: "LDL-Cholesterin",
    unit: "mg/dl",
    icon: "droplet",
    category: "lab",
    direction: "lower_is_better",
    precision: 0,
    description: "LDL-Cholesterin (Demo-Wert).",
    start: 132,
    end: 116,
    amp: 2.2,
    min: 60,
    max: 220,
  },
  {
    key: "glucose",
    label: "Nüchternglukose",
    unit: "mg/dl",
    icon: "activity",
    category: "lab",
    direction: "lower_is_better",
    precision: 0,
    description: "Nüchtern-Blutzucker (Demo-Wert).",
    start: 96,
    end: 89,
    amp: 1.5,
    min: 70,
    max: 140,
  },
  {
    key: "inflammation",
    label: "Entzündungsindikator",
    unit: "mg/l",
    icon: "thermometer",
    category: "lab",
    direction: "lower_is_better",
    precision: 1,
    description: "hs-CRP-Entzündungsindikator (Demo-Wert).",
    start: 2.1,
    end: 1.3,
    amp: 0.13,
    min: 0.2,
    max: 8,
  },
  {
    key: "biologicalAge",
    label: "Biological Age",
    unit: "Jahre",
    icon: "clock",
    category: "lab",
    direction: "lower_is_better",
    precision: 1,
    description: "Geschätztes biologisches Alter (deterministische Demo-Heuristik).",
    start: 31.6,
    end: 30.2,
    amp: 0.16,
    min: 18,
    max: 80,
  },
];

// ---------- series builders ----------
function buildVitalSeries(
  history: DayMetrics[],
  def: (typeof VITAL_DEFS)[number],
): LabPoint[] {
  const raw = history.map((d) => def.read(d));
  let values = raw;
  if (def.rolling && def.rolling > 1) {
    values = raw.map((_, i) => {
      const lo = Math.max(0, i - def.rolling! + 1);
      return mean(raw.slice(lo, i + 1));
    });
  }
  return history.map((d, i) => ({
    date: d.date,
    value: roundTo(values[i], def.precision),
  }));
}

function buildDerivedSeries(history: DayMetrics[], def: DerivedDef): LabPoint[] {
  const n = history.length;
  const phase = hashStr(def.key) % 7;
  return history.map((d, i) => {
    const t = n <= 1 ? 1 : i / (n - 1);
    const trend = def.start + (def.end - def.start) * t;
    const wobble = Math.sin(i * 0.38 + phase) * def.amp * 0.6;
    const noise = noiseFor(def.key, d.date, def.amp);
    const v = clamp(trend + wobble + noise, def.min, def.max);
    return { date: d.date, value: roundTo(v, def.precision) };
  });
}

/**
 * Merge user-added LabEntry records into an existing metric series.
 *
 * - Same date as an existing point → user value replaces the demo value.
 * - Date not present in the series → point is inserted in chronological order.
 * - When multiple entries share the same date, the last one wins.
 *
 * Returns a new array; the original series is never mutated.
 */
function mergeLabEntries(series: LabPoint[], entries: LabEntry[]): LabPoint[] {
  if (entries.length === 0) return series;
  const overrides = new Map<string, number>();
  for (const e of entries) {
    overrides.set(e.date, e.value);
  }
  const existingDates = new Set(series.map((p) => p.date));
  const merged: LabPoint[] = series.map((p) =>
    overrides.has(p.date) ? { date: p.date, value: overrides.get(p.date)! } : p,
  );
  for (const [date, value] of overrides) {
    if (!existingDates.has(date)) {
      merged.push({ date, value });
    }
  }
  merged.sort((a, b) => a.date.localeCompare(b.date));
  return merged;
}

/**
 * Build the full Lab Timeline (vitals from the Health Graph + deterministic
 * demo body/lab values). Deterministic: same inputs → identical output.
 *
 * @param labEntries - Optional user-added lab entries. When provided, each
 *   entry whose `key` matches a metric key is merged into that metric's
 *   series: same date → override demo value; new date → insert in order.
 *   This is the only way manual entries reach the chart geometry.
 */
export function buildLabTimeline(history: DayMetrics[], labEntries: LabEntry[] = []): LabMetric[] {
  const metrics: LabMetric[] = [];
  for (const def of VITAL_DEFS) {
    const series = buildVitalSeries(history, def);
    const entries = labEntries.filter((e) => e.key === def.key);
    metrics.push({ ...def, derived: false, series: mergeLabEntries(series, entries) });
  }
  for (const def of [...BODY_DEFS, ...LAB_DEFS]) {
    const { start, end, amp, min, max, ...base } = def;
    const series = buildDerivedSeries(history, def);
    const entries = labEntries.filter((e) => e.key === def.key);
    metrics.push({ ...base, derived: true, series: mergeLabEntries(series, entries) });
  }
  return metrics;
}

// ---------- aggregation ----------
/** Min / Ø / Max plus a smoothed trend over the trailing `window` days. */
export function computeLabStats(series: LabPoint[], window: number): LabStats {
  const slice = window > 0 ? series.slice(-window) : series.slice();
  const vals = slice.map((p) => p.value);
  if (vals.length === 0) {
    return { min: 0, max: 0, avg: 0, first: 0, last: 0, delta: 0, deltaPct: 0, trend: "flat" };
  }
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const avg = mean(vals);
  // Smoothed endpoints (first/last ~15% of the window) so a single engineered
  // dip doesn't dominate the trend reading.
  const seg = Math.max(1, Math.round(vals.length * 0.15));
  const first = mean(vals.slice(0, seg));
  const last = mean(vals.slice(-seg));
  const delta = last - first;
  const deltaPct = first !== 0 ? (delta / Math.abs(first)) * 100 : 0;
  const trend = Math.abs(deltaPct) < 1 ? "flat" : delta > 0 ? "up" : "down";
  return { min, max, avg, first, last, delta, deltaPct, trend };
}

/** Did the metric move in the goal direction over the window? */
export function isImprovement(metric: LabMetric, stats: LabStats): boolean {
  if (stats.trend === "flat" || metric.direction === "neutral") return false;
  return metric.direction === "higher_is_better"
    ? stats.delta > 0
    : stats.delta < 0;
}

// ---------- summary header ----------
function deAbs(n: number, decimals: number): string {
  return Math.abs(n).toFixed(decimals).replace(".", ",");
}
function fmtSigned(n: number, decimals: number, unit: string): string {
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  const suffix = unit ? ` ${unit}` : "";
  return `${sign}${deAbs(n, decimals)}${suffix}`;
}

interface HighlightCfg {
  key: string;
  style: "pct" | "abs";
  decimals: number;
  unit: string;
}

// Curated, genuinely-improving headline metrics for the motivating summary.
const HIGHLIGHTS: HighlightCfg[] = [
  { key: "visceralFat", style: "pct", decimals: 0, unit: "%" },
  { key: "biologicalAge", style: "abs", decimals: 1, unit: "Jahre" },
  { key: "weight", style: "abs", decimals: 1, unit: "kg" },
  { key: "vitaminD", style: "pct", decimals: 0, unit: "%" },
];

const MONTHS_DE = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
];

function monthLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  return `${MONTHS_DE[d.getMonth()]} ${d.getFullYear()}`;
}

/**
 * Deterministic progress summary ("Seit [Monat]: …") computed from the full
 * series of the curated highlight metrics.
 */
export function buildLabSummary(metrics: LabMetric[]): LabSummary {
  const first = metrics.find((m) => m.series.length > 0);
  const sinceLabel = first ? monthLabel(first.series[0].date) : "";
  const entries: LabSummaryEntry[] = [];
  for (const cfg of HIGHLIGHTS) {
    const metric = metrics.find((m) => m.key === cfg.key);
    if (!metric) continue;
    const stats = computeLabStats(metric.series, metric.series.length);
    const value = cfg.style === "pct" ? stats.deltaPct : stats.delta;
    entries.push({
      key: metric.key,
      label: metric.label,
      text: fmtSigned(value, cfg.decimals, cfg.unit),
      improved: isImprovement(metric, stats),
    });
  }
  return { sinceLabel, entries };
}

// ---------- display helpers ----------
/** Format a value with its unit for display (German decimals). */
export function formatLabValue(metric: LabMetric, value: number): string {
  const num = deAbs(value, metric.precision);
  const signed = value < 0 ? `−${num}` : num;
  if (!metric.unit) return signed;
  if (metric.unit.startsWith("/")) return `${signed}${metric.unit}`;
  return `${signed} ${metric.unit}`;
}

/** Format a signed delta for a stat row. */
export function formatLabDelta(metric: LabMetric, stats: LabStats): string {
  return fmtSigned(stats.delta, metric.precision, metric.unit);
}

// ---------- metric → pillar influence ----------
/**
 * Which pillar drives a given Lab Timeline metric, plus a short, deterministic
 * "Was bewegt diesen Wert?" line naming the real levers. The levers map onto
 * existing pillar features (protocols / recommendations) so the timeline links
 * back into the actionable coaching surfaces. Static mapping — no fake data.
 */
export interface MetricInfluence {
  pillar: PillarKey;
  pillarLabel: string;
  route: string; // e.g. "/pillar/recover"
  line: string; // "Was bewegt diesen Wert?" explanation
}

const INFLUENCE_MAP: Record<string, { pillar: PillarKey; line: string }> = {
  // vitals
  hrv: {
    pillar: "recover",
    line: "Tiefschlaf, ein ruhiger Ruhepuls und abendliche Atemarbeit heben deine HRV.",
  },
  restingHR: {
    pillar: "recover",
    line: "Konstante Schlafenszeiten und weniger später Stress senken den Ruhepuls.",
  },
  sleep: {
    pillar: "recover",
    line: "Eine feste Schlafenszeit und die Wind-Down-Routine verlängern deinen Schlaf.",
  },
  recovery: {
    pillar: "recover",
    line: "Erholung folgt aus genug Schlaf, moderater Belastung und Stressabbau.",
  },
  stress: {
    pillar: "mind",
    line: "Atemarbeit, Fokus-Pausen und guter Schlaf senken dein Stresslevel.",
  },
  fitness: {
    pillar: "move",
    line: "Regelmäßige Einheiten mit kontrollierter Belastung bauen deine Fitness-Basis auf.",
  },
  // body
  weight: {
    pillar: "fuel",
    line: "Kalorienbilanz, Proteinanteil und Bewegung steuern dein Gewicht.",
  },
  bodyFat: {
    pillar: "fuel",
    line: "Proteinreiche Ernährung plus Training reduziert den Körperfettanteil.",
  },
  visceralFat: {
    pillar: "fuel",
    line: "Weniger Zucker, mehr Bewegung und guter Schlaf senken das Viszeralfett.",
  },
  muscleMass: {
    pillar: "move",
    line: "Krafttraining mit progressiver Last und genug Protein baut Muskelmasse auf.",
  },
  // lab
  vitaminD: {
    pillar: "fuel",
    line: "Tageslicht und gezielte Supplemente heben deinen Vitamin-D-Spiegel.",
  },
  cholesterol: {
    pillar: "fuel",
    line: "Ballaststoffe, gute Fette und Bewegung senken dein LDL.",
  },
  glucose: {
    pillar: "fuel",
    line: "Mahlzeiten-Timing, Ballaststoffe und Bewegung stabilisieren den Blutzucker.",
  },
  inflammation: {
    pillar: "recover",
    line: "Guter Schlaf, weniger Stress und Omega-3 senken den Entzündungsindikator.",
  },
  biologicalAge: {
    pillar: "recover",
    line: "Schlaf, Training und Ernährung zusammen verlangsamen dein biologisches Alter.",
  },
};

/** Deterministic pillar + lever line for a metric, or null if unmapped. */
export function metricInfluence(metricKey: string): MetricInfluence | null {
  const m = INFLUENCE_MAP[metricKey];
  if (!m) return null;
  return {
    pillar: m.pillar,
    pillarLabel: PILLAR_META[m.pillar].label,
    route: `/pillar/${m.pillar}`,
    line: m.line,
  };
}

// ---------- chart geometry ----------
/** Default chart layout used by LabMetricCard. */
export const LAB_CHART_DIMS: LabChartDims = { height: 116, padTop: 12, padBottom: 12 };

/**
 * Resolve the SVG geometry for one Lab Timeline metric chart.
 *
 * Pure + defensive so the card never renders broken/NaN geometry:
 *   - returns `null` for a non-positive width or an empty series (caller hides
 *     the chart),
 *   - centers a single point,
 *   - guards a flat series with a minimum span so y stays finite.
 * `avg` is the reference (average) line value, typically `computeLabStats().avg`.
 */
export function computeChartGeometry(
  data: LabPoint[],
  width: number,
  avg: number,
  dims: LabChartDims = LAB_CHART_DIMS,
): LabChartGeometry | null {
  if (width <= 0 || data.length === 0) return null;
  const { height, padTop, padBottom } = dims;
  const vals = data.map((d) => d.value);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const pad = (hi - lo) * 0.12 || 1;
  const min = lo - pad;
  const span = Math.max(1e-6, hi + pad - min);
  const innerH = height - padTop - padBottom;
  const x = (i: number) => (data.length === 1 ? width / 2 : (i / (data.length - 1)) * width);
  const y = (v: number) => padTop + (1 - (v - min) / span) * innerH;
  const points = data.map((d, i) => ({ x: x(i), y: y(d.value) }));
  const line = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const baseY = height - padBottom;
  const area = `${line} L ${points[points.length - 1].x.toFixed(1)} ${baseY} L ${points[0].x.toFixed(1)} ${baseY} Z`;
  return { line, area, avgY: y(avg), last: points[points.length - 1], points };
}

// ---------- screen layout ----------
/** One Lab Timeline section: a category plus the metrics that fall under it. */
export interface LabSection {
  category: LabMetricCategory;
  metrics: LabMetric[];
}

/**
 * Group metrics into the on-screen sections, preserving `order` and dropping
 * any category that has no metrics (mirrors what the screen renders).
 */
export function buildLabSections(
  metrics: LabMetric[],
  order: LabMetricCategory[],
): LabSection[] {
  return order
    .map((category) => ({ category, metrics: metrics.filter((m) => m.category === category) }))
    .filter((s) => s.metrics.length > 0);
}

// ---------- action attribution ----------
/**
 * A deterministic attribution line for the most relevant action that today's
 * logged data contributed to the metric's direction. Returned as a short label
 * + a Feather icon name so the card can render "Protein +40 g → improving".
 * Returns `null` when no relevant actions were logged today.
 */
export interface LabAttribution {
  label: string;
  icon: string;
}

/** All valid pillar keys used by INFLUENCE_MAP (for link validation). */
export const VALID_PILLAR_KEYS: PillarKey[] = ["recover", "move", "fuel", "mind"];

/**
 * Derive the top-action attribution for a lab metric from today's DayActions.
 * Pure and deterministic: same inputs → same output. Uses `INFLUENCE_MAP` to
 * pick the relevant pillar, then extracts the highest-value action effect.
 */
export function attributeLabTrend(
  metricKey: string,
  dayActions: DayActions,
): LabAttribution | null {
  const inf = INFLUENCE_MAP[metricKey];
  if (!inf) return null;

  const { pillar } = inf;

  if (pillar === "fuel") {
    // Sum protein from all fuel logs; fall back to fiber, then hydration.
    let protein = 0;
    let fiber = 0;
    let hydration = 0;
    for (const m of dayActions.loggedMeals ?? []) {
      protein += m.protein ?? 0;
      fiber += m.fiber ?? 0;
    }
    for (const f of dayActions.foodLogs ?? []) {
      protein += f.protein ?? 0;
      fiber += f.fiber ?? 0;
    }
    for (const fi of dayActions.fuelIntakes ?? []) {
      if (fi.kind === "hydration") hydration += fi.amount;
    }
    if (protein > 0)
      return { label: `Protein +${Math.round(protein)} g → Trend verbessert`, icon: "package" };
    if (fiber > 0)
      return { label: `Ballaststoffe +${Math.round(fiber)} g → Trend verbessert`, icon: "grid" };
    if (hydration > 0)
      return { label: `Wasser +${hydration.toFixed(1)} L → Trend verbessert`, icon: "droplet" };
    return null;
  }

  if (pillar === "recover") {
    const hasBreath =
      (dayActions.protocolCompletions ?? []).some((c) => c.effect.breathworkDone) ||
      (dayActions.recoveryLogs ?? []).some((r) => r.outcome === "kept");
    if (hasBreath)
      return { label: "Atemarbeit erledigt → Erholung verbessert", icon: "wind" };
    return null;
  }

  if (pillar === "move") {
    const load =
      (dayActions.workoutSessions ?? [])
        .filter((s) => s.completed)
        .reduce((s, w) => s + (w.load ?? 0), 0) +
      (dayActions.runSessions ?? [])
        .filter((r) => r.completed)
        .reduce((s, r) => s + (r.load ?? 0), 0);
    if (load > 0)
      return { label: `Training +${Math.round(load)} Last → Fitness steigt`, icon: "zap" };
    return null;
  }

  if (pillar === "mind") {
    const hasBreath =
      (dayActions.protocolCompletions ?? []).some((c) => c.effect.breathworkDone) ||
      (dayActions.recoveryLogs ?? []).some((r) => r.outcome === "kept");
    if (hasBreath)
      return { label: "Atemarbeit · Stress sinkt → Trend verbessert", icon: "wind" };
    return null;
  }

  return null;
}
