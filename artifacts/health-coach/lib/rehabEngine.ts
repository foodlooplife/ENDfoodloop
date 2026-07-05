// ============================================================
// Rehab Mode — deterministic recovery engine
// ------------------------------------------------------------
// Everything here is a pure function of the user's self-reported rehab log
// (RehabEntry) plus the existing Recover score. There is NO randomness, no
// real medical integration and no diagnosis: FoodLoop only structures and
// recommends. The same inputs always yield byte-identical output.
//
// Copy is medizin-sicher: guidance is framed as "FoodLoop empfiehlt" and
// every safety-critical branch ends with "bitte ärztlich abklären".
//
// Run tests with: pnpm --filter @workspace/health-coach run test
// ============================================================

import type {
  RehabCase,
  RehabEntry,
  RehabIntensity,
  RehabPhase,
  RehabPhaseKey,
  RehabType,
  Recommendation,
} from "./types";

// ---------- helpers ----------

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));

/** Whole days between two YYYY-MM-DD dates (b - a). Never negative below 0. */
function daysBetween(aISO: string, bISO: string): number {
  const a = Date.parse(`${aISO}T00:00:00Z`);
  const b = Date.parse(`${bISO}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

/** Whole weeks since the injury / OP date, clamped to >= 0. */
export function weeksSince(injuryDate: string, todayISO: string): number {
  return Math.max(0, Math.floor(daysBetween(injuryDate, todayISO) / 7));
}

const mean = (a: number[]) =>
  a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;

/** Sort entries chronologically by date (stable, ascending). */
export function sortedEntries(entries: RehabEntry[]): RehabEntry[] {
  return [...entries].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.at - y.at));
}

/** The most recent entry on or before `todayISO`, or null. */
export function latestEntry(
  entries: RehabEntry[],
  todayISO: string,
): RehabEntry | null {
  const sorted = sortedEntries(entries).filter((e) => e.date <= todayISO);
  return sorted.length ? sorted[sorted.length - 1] : null;
}

// ---------- case-type library (setup) ----------

export interface RehabTypeMeta {
  type: RehabType;
  label: string;
  bodyArea: string;
  icon: string; // Feather icon name
  blurb: string;
  /** Phase-boundary weeks: [protect→restore, restore→strengthen, strengthen→rts, rts→return]. */
  boundaries: [number, number, number, number];
}

export const REHAB_TYPES: RehabTypeMeta[] = [
  {
    type: "acl",
    label: "Kreuzband (ACL)",
    bodyArea: "Knie",
    icon: "activity",
    blurb: "Nach Kreuzbandriss oder -OP – langer, strukturierter Aufbau.",
    boundaries: [2, 12, 26, 39],
  },
  {
    type: "knee",
    label: "Knie-OP",
    bodyArea: "Knie",
    icon: "activity",
    blurb: "Meniskus, Knorpel oder andere Knie-Eingriffe.",
    boundaries: [2, 8, 16, 26],
  },
  {
    type: "hip",
    label: "Hüft-OP",
    bodyArea: "Hüfte",
    icon: "user",
    blurb: "Nach Hüfteingriff – Stabilität und Gangbild zurückgewinnen.",
    boundaries: [3, 9, 18, 28],
  },
  {
    type: "shoulder",
    label: "Schulter-OP",
    bodyArea: "Schulter",
    icon: "user",
    blurb: "Rotatorenmanschette, Labrum oder Stabilisierung.",
    boundaries: [3, 9, 18, 28],
  },
  {
    type: "back",
    label: "Rücken",
    bodyArea: "Rücken",
    icon: "shield",
    blurb: "Bandscheibe oder unspezifische Rückenbeschwerden.",
    boundaries: [1, 4, 9, 16],
  },
  {
    type: "muscle",
    label: "Muskelverletzung",
    bodyArea: "Muskulatur",
    icon: "zap",
    blurb: "Muskelfaserriss oder Zerrung – stufenweise Belastung.",
    boundaries: [1, 3, 7, 12],
  },
  {
    type: "rts",
    label: "Sport-Rückkehr",
    bodyArea: "allgemein",
    icon: "trending-up",
    blurb: "Allgemeine, überwachte Rückkehr in den Sport.",
    boundaries: [0, 2, 5, 9],
  },
];

export function rehabTypeMeta(type: RehabType): RehabTypeMeta {
  return REHAB_TYPES.find((t) => t.type === type) ?? REHAB_TYPES[0];
}

// ---------- phases (return-to-sport protocol) ----------

const PHASE_DEFS: Record<RehabPhaseKey, Omit<RehabPhase, "weeks">> = {
  protect: {
    key: "protect",
    label: "Schutz & Entzündung",
    focus: "Schwellung runter, schmerzfreie Beweglichkeit, Gelenk schützen.",
    criteria: ["Schwellung gering", "Schmerz < 4/10"],
  },
  restore: {
    key: "restore",
    label: "Beweglichkeit",
    focus: "Volle Beweglichkeit zurückgewinnen, sanfte Aktivierung.",
    criteria: ["Beweglichkeit ≥ 80 %", "Schmerz < 3/10"],
  },
  strengthen: {
    key: "strengthen",
    label: "Kraft & Symmetrie",
    focus: "Kraft beidseitig aufbauen, Seiten-Symmetrie schließen.",
    criteria: ["Kraftsymmetrie ≥ 80 %", "Beweglichkeit ≥ 90 %"],
  },
  rts: {
    key: "rts",
    label: "Return-to-Sport Aufbau",
    focus: "Sportartspezifische Belastung, Sprünge, Richtungswechsel.",
    criteria: ["Kraftsymmetrie ≥ 90 %", "Schmerz ≤ 1/10"],
  },
  return: {
    key: "return",
    label: "Zurück im Sport",
    focus: "Volles Training mit weiterem Monitoring.",
    criteria: ["Beschwerdefrei im Training"],
  },
};

export const PHASE_ORDER: RehabPhaseKey[] = [
  "protect",
  "restore",
  "strengthen",
  "rts",
  "return",
];

/** The full phase list for a type, with type-specific week-range labels. */
export function rehabPhases(type: RehabType): RehabPhase[] {
  const b = rehabTypeMeta(type).boundaries;
  const ranges = [
    `Woche 0–${b[0]}`,
    `Woche ${b[0]}–${b[1]}`,
    `Woche ${b[1]}–${b[2]}`,
    `Woche ${b[2]}–${b[3]}`,
    `ab Woche ${b[3]}`,
  ];
  return PHASE_ORDER.map((key, i) => ({ ...PHASE_DEFS[key], weeks: ranges[i] }));
}

/** Phase index purely from elapsed weeks (the protocol's time window). */
function timePhaseIndex(weeks: number, b: [number, number, number, number]): number {
  if (weeks < b[0]) return 0;
  if (weeks < b[1]) return 1;
  if (weeks < b[2]) return 2;
  if (weeks < b[3]) return 3;
  return 4;
}

/**
 * The highest phase the body's reported readiness allows. Cumulative: each
 * gate must be cleared before the next becomes reachable. Without an entry we
 * cap at "restore" so the protocol stays cautious until data is logged.
 */
function criteriaPhaseIndex(entry: RehabEntry | null): number {
  if (!entry) return 1;
  let idx = 0; // protect always eligible
  if (entry.swelling <= 1 && entry.pain < 4) idx = 1;
  if (idx === 1 && entry.mobility >= 80 && entry.pain < 3) idx = 2;
  if (idx === 2 && entry.symmetry >= 80 && entry.mobility >= 90) idx = 3;
  if (idx === 3 && entry.symmetry >= 90 && entry.pain <= 1) idx = 4;
  return idx;
}

export interface CurrentPhase {
  phase: RehabPhase;
  index: number; // 0..4
  weeks: number;
  progressPct: number; // 0..100 overall timeline progress
  timeIndex: number;
  criteriaIndex: number;
  gated: boolean; // criteria hold the user back below the time window
  gateReason: string | null;
  phases: RehabPhase[];
}

/**
 * The current phase = the *more cautious* of the time window and the
 * criteria-based readiness. Even if enough weeks have passed, low symmetry or
 * pain keeps the user in an earlier phase.
 */
export function currentPhase(
  caseObj: RehabCase,
  entry: RehabEntry | null,
  todayISO: string,
): CurrentPhase {
  const b = rehabTypeMeta(caseObj.type).boundaries;
  const weeks = weeksSince(caseObj.injuryDate, todayISO);
  const tIdx = timePhaseIndex(weeks, b);
  const cIdx = criteriaPhaseIndex(entry);
  const index = Math.min(tIdx, cIdx);
  const phases = rehabPhases(caseObj.type);
  const lastBoundary = b[3] || 1;
  const progressPct = clamp(Math.round((weeks / lastBoundary) * 100), 0, 100);
  const gated = cIdx < tIdx;
  const gateReason = gated
    ? `Zeitlich wärst du weiter, aber deine erfassten Werte halten dich vorsichtig in „${phases[index].label}“. FoodLoop empfiehlt, die Kriterien sicher zu erfüllen — bitte ärztlich abklären.`
    : null;
  return {
    phase: phases[index],
    index,
    weeks,
    progressPct,
    timeIndex: tIdx,
    criteriaIndex: cIdx,
    gated,
    gateReason,
    phases,
  };
}

// ---------- daily recommendation ----------

const LOAD_CAP: Record<RehabIntensity, number> = {
  rest: 10,
  mobility: 30,
  light: 55,
  load: 75,
  progress: 90,
};

const INTENSITY_HEADLINE: Record<RehabIntensity, string> = {
  rest: "Heute Ruhe & Schutz",
  mobility: "Heute Mobility statt Belastung",
  light: "Leichte, kontrollierte Belastung",
  load: "Kontrolliertes Krafttraining möglich",
  progress: "Progressive Belastung – gut on track",
};

const INTENSITY_DOS: Record<RehabIntensity, string[]> = {
  rest: [
    "Hochlagern & kühlen (3× 10 Min)",
    "Sanfte, schmerzfreie Beweglichkeit",
    "Isometrische Anspannung ohne Last",
  ],
  mobility: [
    "Geführte Mobility im schmerzfreien Bereich",
    "Leichte Aktivierung & Atemarbeit",
    "Kurzer Spaziergang, wenn schmerzfrei",
  ],
  light: [
    "Leichtes Band-/Eigengewichtstraining",
    "Stabilisation & Gleichgewicht",
    "Belastung langsam steigern, Technik vor Last",
  ],
  load: [
    "Beidseitiges Krafttraining (kontrolliert)",
    "Exzentrik betont, saubere Ausführung",
    "Auf Seiten-Symmetrie achten",
  ],
  progress: [
    "Progressive Belastung mit Monitoring",
    "Sportartspezifische Drills aufbauen",
    "Symmetrie wöchentlich gegenchecken",
  ],
};

const INTENSITY_DONTS: Record<RehabIntensity, string[]> = {
  rest: ["Keine Belastung der betroffenen Struktur", "Kein Training durch Schmerz"],
  mobility: ["Keine schweren Lasten", "Keine Sprünge / Stöße"],
  light: ["Keine Maximalkraft", "Keine plötzlichen Richtungswechsel"],
  load: ["Keine Maximalsprünge ohne Freigabe", "Schmerz > 3/10 vermeiden"],
  progress: ["Keine Belastung trotz neuer Schmerzen"],
};

export interface RehabDailyRec {
  intensity: RehabIntensity;
  loadCap: number; // 0..100 % of normal training load
  headline: string;
  rationale: string;
  dos: string[];
  donts: string[];
  reasons: string[];
  hasEntry: boolean;
}

export interface DailyRecInput {
  caseType: RehabType;
  entry?: RehabEntry | null;
  /** Recover pillar score 0..100 (encodes HRV / RHR / sleep). */
  recoverScore: number;
  /** Optional acute:chronic workload ratio from the Move engine. */
  acwr?: number;
}

/**
 * The deterministic daily recommendation. Combines the self-reported rehab
 * signals with the Recover score: elevated pain or low recovery deterministically
 * reduces the recommended intensity (e.g. "Schmerz erhöht + Erholung niedrig →
 * heute Mobility statt Belastung").
 */
export function rehabDailyRecommendation(input: DailyRecInput): RehabDailyRec {
  const { entry, recoverScore, acwr } = input;
  const pain = entry?.pain ?? 2;
  const swelling = entry?.swelling ?? 0;
  const mobility = entry?.mobility ?? 60;
  const symmetry = entry?.symmetry ?? 60;
  const lowRec = recoverScore < 50;
  const midRec = recoverScore < 65;
  const overloaded = typeof acwr === "number" && acwr > 1.3;

  let intensity: RehabIntensity;
  if (pain >= 6 || swelling >= 3) intensity = "rest";
  else if (pain >= 4 || swelling >= 2 || lowRec || overloaded) intensity = "mobility";
  else if (pain <= 1 && mobility >= 90 && symmetry >= 90 && recoverScore >= 65)
    intensity = "progress";
  else if (pain <= 2 && mobility >= 80 && symmetry >= 75 && !midRec) intensity = "load";
  else intensity = "light";

  // Build a medizin-sichere rationale from the dominant factors.
  const neg: string[] = [];
  const pos: string[] = [];
  if (pain >= 4) neg.push(`Schmerz erhöht (${pain}/10)`);
  if (swelling >= 2) neg.push("Schwellung deutlich");
  if (lowRec) neg.push(`Erholung niedrig (Recover ${Math.round(recoverScore)})`);
  if (overloaded) neg.push("Trainingslast zuletzt hoch");
  if (pain <= 2) pos.push(`Schmerz gering (${pain}/10)`);
  if (mobility >= 80) pos.push(`Beweglichkeit gut (${mobility} %)`);
  if (symmetry >= 80) pos.push(`Kraftsymmetrie hoch (${symmetry} %)`);
  if (recoverScore >= 65) pos.push(`Erholung solide (Recover ${Math.round(recoverScore)})`);

  const reasons = (neg.length ? neg : pos).slice(0, 3);
  const headline = INTENSITY_HEADLINE[intensity];
  const rationale = reasons.length
    ? `${reasons.join(" · ")} → ${headline.replace("Heute ", "heute ")}.`
    : `${headline}.`;

  return {
    intensity,
    loadCap: LOAD_CAP[intensity],
    headline,
    rationale,
    dos: INTENSITY_DOS[intensity],
    donts: INTENSITY_DONTS[intensity],
    reasons,
    hasEntry: !!entry,
  };
}

// ---------- load clearance (Belastungsfreigabe) ----------

export interface LoadClearance {
  level: number; // 0..4
  label: string;
  detail: string;
  loadCap: number;
}

export function loadClearance(rec: RehabDailyRec): LoadClearance {
  const cap = rec.loadCap;
  let level = 0;
  let label = "Entlastung / Schutz";
  let detail = "Betroffene Struktur heute schützen, nicht belasten.";
  if (cap > 80) {
    level = 4;
    label = "Volle Belastung";
    detail = "Training mit voller Last möglich – weiter beobachten.";
  } else if (cap > 60) {
    level = 3;
    label = "Belastung im Training";
    detail = "Kontrolliertes Krafttraining freigegeben.";
  } else if (cap > 35) {
    level = 2;
    label = "Teilbelastung";
    detail = "Leichte, kontrollierte Belastung – Technik vor Last.";
  } else if (cap > 15) {
    level = 1;
    label = "Aktive Mobilität";
    detail = "Bewegung ja, Last nein – im schmerzfreien Bereich bleiben.";
  }
  return { level, label, detail, loadCap: cap };
}

// ---------- overload detection ----------

export interface OverloadFactor {
  id: string;
  label: string;
  severity: number; // 0..1
}

export interface OverloadWarning {
  warn: boolean;
  severity: number; // 0..1
  title: string;
  detail: string;
  factors: OverloadFactor[];
}

/**
 * Detects a deterministic overload signal by comparing the latest entry with
 * the mean of up to the 3 prior entries: a jump in pain or swelling, or a drop
 * in mobility. Needs at least one prior entry.
 */
export function rehabOverload(
  entries: RehabEntry[],
  todayISO: string,
): OverloadWarning {
  const none: OverloadWarning = {
    warn: false,
    severity: 0,
    title: "Keine Überlastungszeichen",
    detail: "Deine Werte sind stabil. Weiter so – aufmerksam bleiben.",
    factors: [],
  };
  const sorted = sortedEntries(entries).filter((e) => e.date <= todayISO);
  if (sorted.length < 2) return none;
  const latest = sorted[sorted.length - 1];
  const prior = sorted.slice(Math.max(0, sorted.length - 4), sorted.length - 1);
  const painRise = latest.pain - mean(prior.map((e) => e.pain));
  const swellRise = latest.swelling - mean(prior.map((e) => e.swelling));
  const mobDrop = mean(prior.map((e) => e.mobility)) - latest.mobility;

  const factors: OverloadFactor[] = [];
  if (painRise >= 2)
    factors.push({
      id: "pain",
      label: `Schmerz steigt (+${painRise.toFixed(1)} ggü. Vortagen)`,
      severity: clamp(painRise / 5, 0, 1),
    });
  if (swellRise >= 1)
    factors.push({
      id: "swelling",
      label: `Schwellung nimmt zu (+${swellRise.toFixed(1)})`,
      severity: clamp(swellRise / 3, 0, 1),
    });
  if (mobDrop >= 10)
    factors.push({
      id: "mobility",
      label: `Beweglichkeit fällt (−${Math.round(mobDrop)} %)`,
      severity: clamp(mobDrop / 30, 0, 1),
    });

  if (!factors.length) return none;
  const severity = clamp(Math.max(...factors.map((f) => f.severity)), 0, 1);
  return {
    warn: true,
    severity,
    title: "Mögliche Überlastung erkannt",
    detail:
      "FoodLoop empfiehlt, heute eine Stufe zurückzugehen und die Belastung zu reduzieren. Halten die Beschwerden an, bitte ärztlich abklären.",
    factors,
  };
}

// ---------- exercises per phase ----------

export interface RehabExercise {
  name: string;
  detail: string;
}

const PHASE_EXERCISES: Record<RehabPhaseKey, RehabExercise[]> = {
  protect: [
    { name: "Isometrische Anspannung", detail: "5 × 10 s, ohne Last" },
    { name: "Schmerzfreie Beweglichkeit", detail: "2 × 8 langsam" },
    { name: "Hochlagern & Kühlen", detail: "3 × 10 Min" },
  ],
  restore: [
    { name: "Geführte Mobility", detail: "2 × 10 im vollen Bereich" },
    { name: "Stabilisation / Gleichgewicht", detail: "3 × 30 s" },
    { name: "Leichtes Band-Training", detail: "2 × 15 Wdh." },
  ],
  strengthen: [
    { name: "Beidseitiges Krafttraining", detail: "3 × 10, kontrolliert" },
    { name: "Einseitige Stabilität", detail: "3 × 8 pro Seite" },
    { name: "Exzentrik betont", detail: "3 × 6 langsam ablassend" },
  ],
  rts: [
    { name: "Plyometrie niedrig", detail: "3 × 6, weiche Landung" },
    { name: "Richtungswechsel kontrolliert", detail: "4 × 20 m" },
    { name: "Sportartspezifische Drills", detail: "10–15 Min" },
  ],
  return: [
    { name: "Volles Training mit Monitoring", detail: "nach Plan" },
    { name: "Symmetrie-Check", detail: "1 × wöchentlich" },
  ],
};

export function rehabExercises(phaseKey: RehabPhaseKey): RehabExercise[] {
  return PHASE_EXERCISES[phaseKey];
}

// ---------- progress series (for charts) ----------

export function painSeries(entries: RehabEntry[]): number[] {
  return sortedEntries(entries).map((e) => e.pain);
}
export function mobilitySeries(entries: RehabEntry[]): number[] {
  return sortedEntries(entries).map((e) => e.mobility);
}
export function symmetrySeries(entries: RehabEntry[]): number[] {
  return sortedEntries(entries).map((e) => e.symmetry);
}

function trendLabel(series: number[], goodIsUp: boolean): string {
  if (series.length < 2) return "zu wenig Daten";
  const delta = series[series.length - 1] - series[0];
  if (Math.abs(delta) < 0.5) return "stabil";
  const improving = goodIsUp ? delta > 0 : delta < 0;
  return improving ? "verbessert" : "verschlechtert";
}

// ---------- progress report (demo) ----------

export interface RehabReport {
  caseLabel: string;
  bodyArea: string;
  weeks: number;
  phaseLabel: string;
  progressPct: number;
  entriesCount: number;
  latestPain: number | null;
  latestMobility: number | null;
  latestSymmetry: number | null;
  painTrend: string;
  mobilityTrend: string;
  symmetryTrend: string;
  clearance: string;
  lines: string[];
}

export function rehabReport(
  caseObj: RehabCase,
  entries: RehabEntry[],
  recoverScore: number,
  todayISO: string,
): RehabReport {
  const cur = currentPhase(caseObj, latestEntry(entries, todayISO), todayISO);
  const last = latestEntry(entries, todayISO);
  const rec = rehabDailyRecommendation({
    caseType: caseObj.type,
    entry: last,
    recoverScore,
  });
  const clear = loadClearance(rec);
  const pains = painSeries(entries);
  const mobs = mobilitySeries(entries);
  const syms = symmetrySeries(entries);

  const lines: string[] = [
    `Fall: ${caseObj.label} (${caseObj.bodyArea}), seit ${cur.weeks} Wochen.`,
    `Aktuelle Phase: ${cur.phase.label} — ${cur.phase.focus}`,
    `Belastungsfreigabe: ${clear.label}. ${clear.detail}`,
    last
      ? `Letzte Werte: Schmerz ${last.pain}/10, Beweglichkeit ${last.mobility} %, Kraftsymmetrie ${last.symmetry} %.`
      : "Noch keine Tageswerte erfasst.",
    `Trend: Schmerz ${trendLabel(pains, false)}, Beweglichkeit ${trendLabel(mobs, true)}, Symmetrie ${trendLabel(syms, true)}.`,
  ];

  return {
    caseLabel: caseObj.label,
    bodyArea: caseObj.bodyArea,
    weeks: cur.weeks,
    phaseLabel: cur.phase.label,
    progressPct: cur.progressPct,
    entriesCount: entries.length,
    latestPain: last?.pain ?? null,
    latestMobility: last?.mobility ?? null,
    latestSymmetry: last?.symmetry ?? null,
    painTrend: trendLabel(pains, false),
    mobilityTrend: trendLabel(mobs, true),
    symmetryTrend: trendLabel(syms, true),
    clearance: clear.label,
    lines,
  };
}

// ---------- integration with Move / Recover recommendations ----------

/**
 * Turns the active rehab state into a single, top-priority Recommendation so it
 * surfaces in the Today rail. Routed to /rehab via the "rehab" type.
 */
export function rehabRecommendation(
  caseObj: RehabCase,
  rec: RehabDailyRec,
): Recommendation {
  const cautious = rec.intensity === "rest" || rec.intensity === "mobility";
  return {
    id: "rec_rehab",
    type: "rehab",
    kind: "recovery_protocol",
    title: `Reha-Modus: ${rec.headline}`,
    reason: rec.rationale,
    action: "Reha öffnen",
    pillar: cautious ? "recover" : "move",
    confidence: 0.9,
    priority: 1.5,
    whyNow: rec.rationale,
    whatExactly: rec.headline,
    effort: cautious ? "gering" : "mittel",
    expectedEffect: "Passt dein Training an den aktuellen Reha-Status an, ohne die Heilung zu gefährden.",
    feedbackOptions: ["Hilfreich", "Nicht jetzt", "Nicht hilfreich"],
    dataConfidence: 0.9,
    utility: {
      impact: 0.9,
      urgency: 0.9,
      feasibility: 0.9,
      safety: 1,
      confidence: 0.9,
      preferenceFit: 1,
      friction: 0.1,
      score: 1.5,
    },
  };
}

/**
 * Folds the active rehab case into the recommendation list. The rehab card is
 * pinned on top; when the daily recommendation is cautious (rest / mobility),
 * high-intensity Move recommendations are removed so the app's overall guidance
 * deterministically reduces intensity while the user is in elevated pain.
 */
export function applyRehabToRecommendations(
  recs: Recommendation[],
  caseObj: RehabCase | null,
  rec: RehabDailyRec | null,
): Recommendation[] {
  if (!caseObj || !caseObj.active || !rec) return recs;
  const cautious = rec.intensity === "rest" || rec.intensity === "mobility";
  const base = cautious ? recs.filter((r) => r.type !== "move") : recs;
  return [rehabRecommendation(caseObj, rec), ...base];
}

// ---------- guard helper (pure, testable) ----------

/**
 * Pure guard: returns true only when a rehab case exists, is active, AND a
 * daily recommendation has been computed. Use this to gate the Rehab Coach card
 * on Today so it never renders as a ghost when no case is persisted.
 */
export function shouldShowRehabCard(
  rehabCase: RehabCase | null,
  rehabSnap: RehabDailyRec | null,
): boolean {
  return rehabCase !== null && rehabCase.active === true && rehabSnap !== null;
}
