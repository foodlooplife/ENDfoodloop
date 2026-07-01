// FoodLoop Partner — deterministic, anonymized demo aggregates.
// Seeded RNG (mulberry32) => identical numbers across reloads. Every cohort
// is run through the central privacy gate (MIN_COHORT_N), so small groups are
// suppressed before they ever reach a partner. No individual PII anywhere.

import { gateMetrics, isSuppressed } from "./privacy";
import {
  Cohort,
  CorporateDashboard,
  GymDashboard,
  InsuranceDashboard,
  PartnerRoleMeta,
  PartnerDashboards,
  PhysioDashboard,
  RoleKpis,
  RolePrivacyNote,
  RunClubDashboard,
  SeriesPoint,
  StackedPoint,
  TimeRange,
  presetToDays,
} from "./types";

// ---------- seeded RNG ----------
function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round(v: number, p = 0) {
  const f = Math.pow(10, p);
  return Math.round(v * f) / f;
}
function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

const MONTHS = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
function lastMonths(n: number): string[] {
  // Deterministic, ends at a fixed reference month (Jun) so labels never drift.
  const end = 5; // June index
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    out.push(MONTHS[((end - i) % 12 + 12) % 12]);
  }
  return out;
}
function lastWeeks(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `KW ${18 + i}`);
}
function lastQuarters(n: number): string[] {
  const labels = ["Q3 '24", "Q4 '24", "Q1 '25", "Q2 '25", "Q3 '25", "Q4 '25"];
  return labels.slice(labels.length - n);
}

/** Compute how many time buckets to show based on number of days. */
function daysToSlices(days: number): { months: number; weeks: number; quarters: number } {
  if (days <= 7) return { months: 1, weeks: 1, quarters: 1 };
  if (days <= 30) return { months: 2, weeks: 4, quarters: 1 };
  if (days <= 90) return { months: 3, weeks: 8, quarters: 2 };
  return { months: 8, weeks: 8, quarters: 6 };
}

/** Label describing the comparison period for KPI deltas. */
function deltaLabelForDays(days: number): string {
  if (days <= 7) return "vs. Vorwoche";
  if (days <= 30) return "vs. Vormonat";
  if (days <= 90) return "vs. Vorquartal";
  return "vs. Vorperiode";
}

/** A gently trending labelled series. */
function trendSeries(
  labels: string[],
  start: number,
  growthPerStep: number,
  noise: number,
  rng: () => number,
  precision = 0,
): SeriesPoint[] {
  return labels.map((label, i) => ({
    label,
    value: round(start + growthPerStep * i + (rng() - 0.5) * noise, precision),
  }));
}

// =====================================================================
// ROLE META
// =====================================================================
export const partnerRoles: PartnerRoleMeta[] = [
  {
    id: "gym",
    label: "Gym",
    orgName: "Athletic Club München",
    tagline: "Mitglieder, Kurse, Retention & Umsatz",
    icon: "Dumbbell",
  },
  {
    id: "runclub",
    label: "Run Club",
    orgName: "München Run Club",
    tagline: "Läufer, Events, Challenges & Community",
    icon: "Footprints",
  },
  {
    id: "corporate",
    label: "Corporate",
    orgName: "Helios Werke GmbH",
    tagline: "Aggregierte Team-Gesundheit & Prävention",
    icon: "Building2",
  },
  {
    id: "insurance",
    label: "Versicherung",
    orgName: "Bavaria Vorsorge",
    tagline: "Prävention, Adhärenz & Risikotrends",
    icon: "ShieldCheck",
  },
  {
    id: "physio",
    label: "Physio / Reha",
    orgName: "Isar Reha Zentrum",
    tagline: "Reha-Fortschritt, Adhärenz & Return-to-Sport",
    icon: "HeartPulse",
  },
];

// =====================================================================
// GYM
// =====================================================================
function buildGym(days: number): GymDashboard {
  const rng = mulberry32(101);
  const { months, weeks: _weeks } = daysToSlices(days);
  const m = lastMonths(months);

  const retentionRaw: { id: string; label: string; members: number; retention: number; freq: number }[] = [
    { id: "g-jan", label: "Beitritt Jan", members: 142, retention: 88, freq: 3.4 },
    { id: "g-feb", label: "Beitritt Feb", members: 118, retention: 84, freq: 3.1 },
    { id: "g-mar", label: "Beitritt Mär", members: 96, retention: 81, freq: 2.9 },
    { id: "g-apr", label: "Beitritt Apr", members: 64, retention: 79, freq: 2.7 },
    { id: "g-may", label: "Beitritt Mai", members: 31, retention: 74, freq: 2.5 },
    { id: "g-jun", label: "Beitritt Jun (neu)", members: 7, retention: 0, freq: 0 }, // suppressed
  ];
  const retentionCohorts: Cohort[] = retentionRaw.map((r) => ({
    id: r.id,
    label: r.label,
    members: r.members,
    suppressed: isSuppressed(r.members),
    metrics: gateMetrics(r.members, { retention: r.retention, frequency: r.freq }),
  }));

  return {
    membershipTrend: trendSeries(m, 1180, 14, 60, rng),
    classBookings: [
      { label: "Strength", value: 312 },
      { label: "HIIT", value: 268 },
      { label: "Mobility", value: 184 },
      { label: "Spinning", value: 156 },
      { label: "Yoga", value: 142 },
      { label: "Pilates", value: 98 },
    ],
    frequencyDistribution: [
      { label: "0–1×/Wo", value: 214 },
      { label: "2–3×/Wo", value: 486 },
      { label: "4–5×/Wo", value: 372 },
      { label: "6+×/Wo", value: 112 },
    ],
    retentionCohorts,
    progressBands: [
      { label: "Aufbau", value: 28 },
      { label: "Stabil", value: 41 },
      { label: "Stark", value: 23 },
      { label: "Peak", value: 8 },
    ],
    revenueTrend: trendSeries(m, 38200, 1450, 2400, rng),
    leadsFunnel: [
      { label: "Besuche", value: 1840 },
      { label: "Probetraining", value: 412 },
      { label: "Angebot", value: 196 },
      { label: "Abschluss", value: 88 },
    ],
  };
}

// =====================================================================
// RUN CLUB
// =====================================================================
function buildRunClub(days: number): RunClubDashboard {
  const rng = mulberry32(202);
  const { weeks, months } = daysToSlices(days);
  const w = lastWeeks(weeks);
  const mo = lastMonths(months);

  return {
    participationTrend: trendSeries(w, 168, 9, 22, rng),
    runsByType: [
      { label: "Easy", value: 642 },
      { label: "Tempo", value: 318 },
      { label: "Intervall", value: 204 },
      { label: "Long Run", value: 156 },
    ],
    communityGrowth: trendSeries(mo, 720, 38, 30, rng),
    challengeProgress: [
      { id: "c-100k", title: "100 km im Juni", participants: 184, progress: 72 },
      { id: "c-streak", title: "21-Tage-Streak", participants: 132, progress: 58 },
      { id: "c-isar", title: "Isar-Halbmarathon-Prep", participants: 96, progress: 64 },
      { id: "c-dawn", title: "Sunrise-Runs", participants: 71, progress: 49 },
    ],
    rankings: [
      { rank: 1, handle: "isar_falke", distanceKm: 248, runs: 24 },
      { rank: 2, handle: "morgentau", distanceKm: 231, runs: 22 },
      { rank: 3, handle: "tempo_tina", distanceKm: 214, runs: 19 },
      { rank: 4, handle: "nordkurve", distanceKm: 198, runs: 21 },
      { rank: 5, handle: "leise_sohle", distanceKm: 186, runs: 18 },
      { rank: 6, handle: "kmsammler", distanceKm: 174, runs: 17 },
      { rank: 7, handle: "flussufer", distanceKm: 163, runs: 16 },
      { rank: 8, handle: "dauerlauf_d", distanceKm: 151, runs: 15 },
    ],
    events: [
      { id: "e-1", title: "Easy Run 6 km", dayLabel: "Heute · 18:00", spots: 30, booked: 24 },
      { id: "e-2", title: "Tempo Intervalle", dayLabel: "Morgen · 07:00", spots: 24, booked: 19 },
      { id: "e-3", title: "Long Run 16 km", dayLabel: "Sa · 09:00", spots: 40, booked: 28 },
      { id: "e-4", title: "Track Night", dayLabel: "Di · 19:30", spots: 28, booked: 12 },
    ],
  };
}

// =====================================================================
// CORPORATE
// =====================================================================
function buildCorporate(days: number): CorporateDashboard {
  const rng = mulberry32(303);
  const { months } = daysToSlices(days);
  const m = lastMonths(months);

  const teamsRaw: {
    id: string;
    label: string;
    members: number;
    avgScore: number;
    recover: number;
    move: number;
    fuel: number;
    mind: number;
    stress: number;
  }[] = [
    { id: "t-eng", label: "Engineering", members: 64, avgScore: 71, recover: 66, move: 74, fuel: 70, mind: 68, stress: 42 },
    { id: "t-sales", label: "Sales", members: 38, avgScore: 64, recover: 58, move: 69, fuel: 63, mind: 59, stress: 56 },
    { id: "t-ops", label: "Operations", members: 41, avgScore: 69, recover: 64, move: 72, fuel: 68, mind: 66, stress: 47 },
    { id: "t-mkt", label: "Marketing", members: 22, avgScore: 67, recover: 62, move: 70, fuel: 66, mind: 64, stress: 51 },
    { id: "t-hr", label: "People & Culture", members: 14, avgScore: 73, recover: 70, move: 71, fuel: 72, mind: 75, stress: 38 },
    { id: "t-exec", label: "Leadership", members: 8, avgScore: 0, recover: 0, move: 0, fuel: 0, mind: 0, stress: 0 }, // suppressed
  ];
  const cohorts: Cohort[] = teamsRaw.map((t) => ({
    id: t.id,
    label: t.label,
    members: t.members,
    suppressed: isSuppressed(t.members),
    metrics: gateMetrics(t.members, {
      avgScore: t.avgScore,
      recover: t.recover,
      move: t.move,
      fuel: t.fuel,
      mind: t.mind,
      stress: t.stress,
    }),
  }));

  const burnoutBands: StackedPoint[] = m.map((label, i) => {
    const high = clamp(round(16 - i * 0.7 + (rng() - 0.5) * 2), 6, 20);
    const medium = clamp(round(34 - i * 0.4 + (rng() - 0.5) * 3), 24, 40);
    const low = clamp(100 - high - medium, 0, 100);
    return { label, low, medium, high };
  });

  return {
    stressTrend: trendSeries(m, 54, -1.4, 4, rng),
    sleepTrend: trendSeries(m, 63, 1.1, 3, rng),
    recoveryTrend: trendSeries(m, 65, 0.9, 3, rng),
    burnoutBands,
    preventionIndicators: [
      { id: "p-checkin", label: "Tägliche Check-ins", value: 68, target: 75 },
      { id: "p-move", label: "Bewegungsziel erreicht", value: 61, target: 70 },
      { id: "p-breath", label: "Atem-/Mind-Sessions", value: 44, target: 50 },
      { id: "p-sleep", label: "Schlafziel ≥ 7 h", value: 57, target: 65 },
    ],
    challengeParticipation: [
      { label: "Step-Challenge", value: 142 },
      { label: "Mindful May", value: 98 },
      { label: "Schlaf-Reset", value: 74 },
      { label: "Hydration", value: 63 },
    ],
    cohorts,
  };
}

// =====================================================================
// INSURANCE
// =====================================================================
function buildInsurance(days: number): InsuranceDashboard {
  const rng = mulberry32(404);
  const { quarters } = daysToSlices(days);
  const q = lastQuarters(quarters);

  const segRaw: { id: string; label: string; members: number; participation: number; adherence: number }[] = [
    { id: "s-muc", label: "Region Süd", members: 1840, participation: 41, adherence: 68 },
    { id: "s-nrw", label: "Region West", members: 1520, participation: 38, adherence: 64 },
    { id: "s-ber", label: "Region Ost", members: 980, participation: 44, adherence: 71 },
    { id: "s-ham", label: "Region Nord", members: 760, participation: 36, adherence: 62 },
    { id: "s-pilot", label: "Pilot-Kohorte", members: 6, participation: 0, adherence: 0 }, // suppressed
  ];
  const participationSegments: Cohort[] = segRaw.map((s) => ({
    id: s.id,
    label: s.label,
    members: s.members,
    suppressed: isSuppressed(s.members),
    metrics: gateMetrics(s.members, { participation: s.participation, adherence: s.adherence }),
  }));

  const riskTrends: StackedPoint[] = q.map((label, i) => {
    const high = clamp(round(22 - i * 1.3 + (rng() - 0.5) * 2), 10, 26);
    const medium = clamp(round(40 - i * 0.6 + (rng() - 0.5) * 3), 30, 44);
    const low = clamp(100 - high - medium, 0, 100);
    return { label, low, medium, high };
  });

  return {
    preventionUsage: [
      { label: "Schlaf-Programm", value: 1240 },
      { label: "Stress-Reduktion", value: 1080 },
      { label: "Bewegung", value: 1640 },
      { label: "Ernährung", value: 920 },
      { label: "Raucherentwöhnung", value: 410 },
    ],
    adherenceTrend: trendSeries(q, 58, 2.4, 3, rng),
    outcomeTrend: trendSeries(q, 62, 2.1, 3, rng),
    riskTrends,
    participationSegments,
  };
}

// =====================================================================
// PHYSIO / REHAB
// =====================================================================
function buildPhysio(days: number): PhysioDashboard {
  const rng = mulberry32(505);
  const { weeks } = daysToSlices(days);
  const w = lastWeeks(weeks);

  const progRaw: { id: string; label: string; members: number; adherence: number; painDrop: number }[] = [
    { id: "pr-knee", label: "Knie-Reha (ACL)", members: 34, adherence: 82, painDrop: 4.6 },
    { id: "pr-shoulder", label: "Schulter-Reha", members: 26, adherence: 78, painDrop: 3.9 },
    { id: "pr-back", label: "Rücken / LWS", members: 41, adherence: 74, painDrop: 3.4 },
    { id: "pr-ankle", label: "Sprunggelenk", members: 18, adherence: 80, painDrop: 4.1 },
    { id: "pr-hip", label: "Hüft-TEP", members: 9, adherence: 0, painDrop: 0 }, // suppressed
  ];
  const programCohorts: Cohort[] = progRaw.map((p) => ({
    id: p.id,
    label: p.label,
    members: p.members,
    suppressed: isSuppressed(p.members),
    metrics: gateMetrics(p.members, { adherence: p.adherence, painDrop: p.painDrop }),
  }));

  return {
    painTrend: trendSeries(w, 6.4, -0.55, 0.3, rng, 1),
    mobilityTrend: trendSeries(w, 52, 4.2, 3, rng),
    adherenceDistribution: [
      { label: "< 50 %", value: 11 },
      { label: "50–69 %", value: 24 },
      { label: "70–84 %", value: 48 },
      { label: "85–100 %", value: 36 },
    ],
    rtsBreakdown: [
      { label: "Akut", value: 18 },
      { label: "Aufbau", value: 42 },
      { label: "Belastung", value: 36 },
      { label: "Return-to-Sport", value: 23 },
    ],
    programCohorts,
    alerts: [
      { id: "al-1", program: "Rücken / LWS", message: "Ø Schmerzwert der Kohorte zwei Wochen in Folge steigend – Programm prüfen.", severity: "warn" },
      { id: "al-2", program: "Rücken / LWS", message: "26 % der Kohorte unter 70 % Übungsadhärenz – Programm anpassen.", severity: "warn" },
      { id: "al-3", program: "Schulter-Reha", message: "Übungsadhärenz der Kohorte unter Zielwert (78 % vs. 80 %).", severity: "warn" },
      { id: "al-4", program: "Knie-Reha (ACL)", message: "Frühe Akutphase überdurchschnittlich vertreten – Belastung noch begrenzt.", severity: "info" },
    ],
  };
}

// =====================================================================
// BUILD ALL DASHBOARDS FOR A GIVEN TIME RANGE
// =====================================================================

export function buildDashboards(days: number): PartnerDashboards {
  return {
    gym: buildGym(days),
    runclub: buildRunClub(days),
    corporate: buildCorporate(days),
    insurance: buildInsurance(days),
    physio: buildPhysio(days),
  };
}

export function buildRoleKpis(days: number, d: PartnerDashboards): RoleKpis {
  const dl = deltaLabelForDays(days);
  return {
    gym: [
      { id: "k", label: "Aktive Mitglieder", value: "1.284", delta: 4.1, deltaUnit: "%", deltaLabel: dl, positive: true, trend: d.gym.membershipTrend.map((p) => p.value) },
      { id: "k2", label: "Kursbuchungen / Mo", value: "1.160", delta: 6.4, deltaUnit: "%", deltaLabel: dl, positive: true },
      { id: "k3", label: "Retention 90 Tage", value: "82 %", delta: 1.8, deltaUnit: "pp", deltaLabel: dl, positive: true },
      { id: "k4", label: "Ø Trainingsfrequenz", value: "3,1×/Wo", delta: 0.2, deltaUnit: "", deltaLabel: dl, positive: true },
      { id: "k5", label: "Partnerumsatz", value: "48.900 €", delta: 3.7, deltaUnit: "%", deltaLabel: dl, positive: true, trend: d.gym.revenueTrend.map((p) => p.value) },
      { id: "k6", label: "Neue Leads", value: "88", delta: -5.0, deltaUnit: "%", deltaLabel: dl, positive: false },
    ],
    runclub: [
      { id: "k", label: "Aktive Läufer", value: "231", delta: 5.5, deltaUnit: "%", deltaLabel: dl, positive: true, trend: d.runclub.participationTrend.map((p) => p.value) },
      { id: "k2", label: "Läufe (30 Tage)", value: "1.320", delta: 8.2, deltaUnit: "%", deltaLabel: dl, positive: true },
      { id: "k3", label: "Community", value: "986", delta: 4.0, deltaUnit: "%", deltaLabel: dl, positive: true, trend: d.runclub.communityGrowth.map((p) => p.value) },
      { id: "k4", label: "Event-Buchungen", value: "83", delta: 11.0, deltaUnit: "%", deltaLabel: dl, positive: true },
    ],
    corporate: [
      { id: "k", label: "Ø Biological Score", value: "68", delta: 2, deltaUnit: "pp", deltaLabel: dl, positive: true, trend: d.corporate.recoveryTrend.map((p) => p.value) },
      { id: "k2", label: "Aktive Seats", value: "187 / 240", delta: 3.1, deltaUnit: "%", deltaLabel: dl, positive: true },
      { id: "k3", label: "Teilnahmequote", value: "78 %", delta: 2.4, deltaUnit: "pp", deltaLabel: dl, positive: true },
      { id: "k4", label: "Burnout-Risiko (hoch)", value: "11 %", delta: -3.0, deltaUnit: "pp", deltaLabel: dl, positive: true },
    ],
    insurance: [
      { id: "k", label: "Präventionsnutzung", value: "5.290", delta: 9.0, deltaUnit: "%", deltaLabel: dl, positive: true },
      { id: "k2", label: "Teilnahmequote", value: "40 %", delta: 2.0, deltaUnit: "pp", deltaLabel: dl, positive: true },
      { id: "k3", label: "Programm-Adhärenz", value: "66 %", delta: 4.0, deltaUnit: "pp", deltaLabel: dl, positive: true, trend: d.insurance.adherenceTrend.map((p) => p.value) },
      { id: "k4", label: "Hochrisiko-Anteil", value: "15 %", delta: -2.0, deltaUnit: "pp", deltaLabel: dl, positive: true },
    ],
    physio: [
      { id: "k", label: "Aktive Reha-Fälle", value: "119", delta: 2.0, deltaUnit: "%", deltaLabel: dl, positive: true },
      { id: "k2", label: "Ø Übungsadhärenz", value: "78 %", delta: 3.0, deltaUnit: "pp", deltaLabel: dl, positive: true },
      { id: "k3", label: "Ø Schmerzreduktion", value: "−3,8", deltaUnit: "", delta: 0.4, deltaLabel: dl, positive: true, trend: d.physio.painTrend.map((p) => p.value) },
      { id: "k4", label: "Return-to-Sport-Quote", value: "64 %", delta: 5.0, deltaUnit: "pp", deltaLabel: dl, positive: true },
    ],
  };
}

// Default (90-day) exports for backward-compat
export const dashboards = buildDashboards(90);
export const roleKpis = buildRoleKpis(90, dashboards);

export const rolePrivacyNotes: RolePrivacyNote = {
  gym: "Alle Werte sind aggregiert und anonymisiert. Kohorten mit weniger als 10 Mitgliedern werden ausgeblendet. Keine individuellen Gesundheitsdaten.",
  runclub: "Rankings nutzen selbstgewählte Pseudonyme und nur Aktivitätsdaten (Distanz, Läufe) – keine Gesundheits- oder Klarnamen. Kohorten unter 10 Personen werden unterdrückt.",
  corporate: "n≥10-Regel aktiv: Werte erscheinen nur für Teams mit mindestens 10 Personen. Aggregation und Anonymisierung erfolgen serverseitig, bevor der Arbeitgeber Daten sieht – niemals individuelle Daten.",
  insurance: "Ausschließlich aggregierte, anonymisierte Outcome- und Adhärenzdaten. Segmente mit weniger als 10 Versicherten werden ausgeblendet. Keine Rückführung auf Einzelpersonen.",
  physio: "Patient:innen erscheinen nur unter pseudonymen Codes ohne personenbezogene Merkmale. Programm-Kohorten unter 10 Fällen werden unterdrückt.",
};

export function getRoleMeta(id: string): PartnerRoleMeta | undefined {
  return partnerRoles.find((r) => r.id === id);
}

export function buildDashboardsForRange(range: TimeRange): { dashboards: PartnerDashboards; kpis: RoleKpis } {
  const days = presetToDays(range);
  const d = buildDashboards(days);
  return { dashboards: d, kpis: buildRoleKpis(days, d) };
}
