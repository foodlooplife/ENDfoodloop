// FoodLoop demo "Health Graph" — deterministic 90-day generator for Anna,
// plus demo partners and products. Seeded RNG => stable across reloads.

import {
  AuditEntry,
  ConsentBlock,
  DataSource,
  DayMetrics,
  PartnerLocation,
  Product,
  UserProfile,
} from "./types";

// ---------- seeded RNG (mulberry32) ----------
function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isoDay(offsetFromToday: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offsetFromToday);
  return d.toISOString().split("T")[0];
}

export const DEMO_DAYS = 90;

export const annaProfile: UserProfile = {
  displayName: "Anna",
  primaryGoal: "Performance & Recovery",
  trainingLevel: "Fortgeschritten",
  dietaryStyle: "Ausgewogen, proteinbewusst",
  city: "München",
  activities: ["Laufen", "Krafttraining", "Mobility"],
};

/**
 * Generate 90 days of metrics. index 0 = today (most recent is LAST in array).
 * We craft the final days so today's Recover is the limiting factor.
 */
export function generateHistory(): DayMetrics[] {
  const rng = mulberry32(20260627);
  const days: DayMetrics[] = [];

  for (let i = DEMO_DAYS - 1; i >= 0; i--) {
    const offset = -i; // -89 .. 0 (0 = today)
    const t = (DEMO_DAYS - 1 - i) / (DEMO_DAYS - 1); // 0..1 progression
    const wobble = Math.sin(i * 0.5) + Math.cos(i * 0.27);

    // a "hard" training day every ~4 days, harder near the end
    const hardDay = i % 4 === 1;
    const yesterdayHard = i === 1; // yesterday relative to today

    // baseline-ish wellness with mild downward dip in last 4 days
    const dip = i <= 3 ? (4 - i) * 0.6 : 0;

    let hrv = 62 + wobble * 6 + rng() * 5 - dip * 4;
    let restingHR = 52 + Math.cos(i * 0.4) * 2.5 + rng() * 1.5 + dip * 1.4;
    let sleepDuration = 470 + wobble * 18 + rng() * 20 - dip * 24;
    let sleepEfficiency = 89 + Math.sin(i * 0.3) * 3 + rng() * 2 - dip * 2.5;
    let sleepConsistency = 82 + Math.sin(i * 0.6) * 8 + rng() * 6 - dip * 5;
    let subjectiveRecovery = 3.6 + Math.sin(i * 0.4) * 0.7 + rng() * 0.4 - dip * 0.5;

    let trainingLoad = (hardDay ? 150 : 70) + wobble * 18 + rng() * 25;
    if (yesterdayHard) trainingLoad = 190;
    const steps = Math.round(8200 + wobble * 1800 + rng() * 2500 + (hardDay ? 1500 : 0));
    const activeMinutes = Math.round(45 + (hardDay ? 35 : 10) + rng() * 20);
    const mobilityMinutes = Math.round(Math.max(0, 12 + Math.sin(i * 0.5) * 10 + rng() * 8 - dip * 6));
    let soreness = 2 + (yesterdayHard ? 1.6 : hardDay ? 0.8 : 0) + rng() * 0.6;
    const goalAdherence = clampN(74 + Math.sin(i * 0.45) * 14 + rng() * 10 - dip * 4, 35, 99);

    const proteinTarget = 130;
    const protein = clampN(118 + Math.sin(i * 0.5) * 18 + rng() * 14 - dip * 8, 60, 165);
    const fiber = clampN(26 + Math.sin(i * 0.6) * 7 + rng() * 5 - dip * 3, 10, 42);
    const hydration = clampN(2.4 + Math.sin(i * 0.4) * 0.5 + rng() * 0.3 - dip * 0.25, 1.2, 3.4);
    const calorieTarget = 2250;
    const calories = Math.round(clampN(2250 + Math.sin(i * 0.35) * 260 + (rng() - 0.5) * 320, 1600, 2900));
    let mealTimingScore = clampN(72 + Math.sin(i * 0.5) * 16 + rng() * 10 - dip * 8, 30, 96);
    const supplementAdherence = clampN(0.7 + Math.sin(i * 0.3) * 0.2 + rng() * 0.1, 0.3, 1);

    let stress = 2.4 + Math.sin(i * 0.5) * 0.8 + rng() * 0.4 + dip * 0.5;
    let mood = 3.6 + Math.sin(i * 0.4) * 0.6 + rng() * 0.3 - dip * 0.3;
    let focus = 3.5 + Math.cos(i * 0.5) * 0.6 + rng() * 0.3 - dip * 0.3;
    const breathworkDone = rng() > (i <= 3 ? 0.7 : 0.45);

    // Today (i === 0): force the documented "low recover" state -> ~61 total
    if (i === 0) {
      hrv = 54; // ~13% under baseline
      restingHR = 58; // elevated
      sleepDuration = 406; // 74 min under 480 target
      sleepEfficiency = 84;
      sleepConsistency = 70;
      subjectiveRecovery = 3;
      trainingLoad = 60;
      soreness = 3.4;
      mealTimingScore = 64;
      stress = 3;
      mood = 3.5;
      focus = 3.5;
    }

    days.push({
      date: isoDay(offset),
      hrv: round1(hrv),
      restingHR: round1(restingHR),
      sleepDuration: Math.round(sleepDuration),
      sleepEfficiency: round1(sleepEfficiency),
      sleepConsistency: round1(sleepConsistency),
      subjectiveRecovery: round1(clampN(subjectiveRecovery, 1, 5)),
      steps,
      activeMinutes,
      trainingLoad: Math.round(clampN(trainingLoad, 0, 220)),
      mobilityMinutes,
      soreness: round1(clampN(soreness, 1, 5)),
      goalAdherence: Math.round(goalAdherence),
      protein: Math.round(protein),
      proteinTarget,
      fiber: Math.round(fiber),
      hydration: round1(hydration),
      calories,
      calorieTarget,
      mealTimingScore: Math.round(mealTimingScore),
      supplementAdherence: round1(supplementAdherence),
      stress: round1(clampN(stress, 1, 5)),
      mood: round1(clampN(mood, 1, 5)),
      focus: round1(clampN(focus, 1, 5)),
      breathworkDone,
    });
  }
  return days;
}

function clampN(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}
function round1(v: number) {
  return Math.round(v * 10) / 10;
}

// ---------- demo partners (München cluster) ----------
export const demoPartners: PartnerLocation[] = [
  {
    id: "p1",
    name: "Flow Mobility Studio",
    category: "Mobility",
    pillar: "recover",
    quality: 4.8,
    distanceKm: 1.2,
    slots: ["18:30", "19:30", "20:15"],
    matchToday: true,
  },
  {
    id: "p2",
    name: "Prana Yoga Haus",
    category: "Yoga",
    pillar: "recover",
    quality: 4.7,
    distanceKm: 2.1,
    slots: ["17:00", "18:45"],
    matchToday: true,
  },
  {
    id: "p3",
    name: "Isar Physio Praxis",
    category: "Physio",
    pillar: "recover",
    quality: 4.9,
    distanceKm: 0.9,
    slots: ["16:15", "17:30"],
    matchToday: false,
  },
  {
    id: "p4",
    name: "München Run Club",
    category: "Run Club",
    pillar: "move",
    quality: 4.6,
    distanceKm: 1.8,
    slots: ["07:00", "18:00"],
    matchToday: false,
  },
  {
    id: "p5",
    name: "Peak Performance Gym",
    category: "Performance Gym",
    pillar: "move",
    quality: 4.5,
    distanceKm: 3.0,
    slots: ["06:30", "12:00", "19:00"],
    matchToday: false,
  },
  {
    id: "p6",
    name: "Atemraum Breathwork",
    category: "Breathwork",
    pillar: "mind",
    quality: 4.8,
    distanceKm: 2.4,
    slots: ["20:00", "21:00"],
    matchToday: true,
  },
];

// ---------- demo products ----------
export const demoProducts: Product[] = [
  {
    id: "prod1",
    name: "FoodLoop Magnesium Glycinat",
    category: "Recovery",
    price: 24.9,
    evidenceTier: "Moderat",
    reason: "Recover ist heute niedrig — Magnesium kann abendliche Entspannung unterstützen.",
    pillar: "recover",
    trigger: "Recover < 60",
  },
  {
    id: "prod2",
    name: "Whey Protein Isolat",
    category: "Protein",
    price: 39.9,
    evidenceTier: "Stark",
    reason: "Dein Protein-Ziel wird zuletzt knapp erreicht.",
    pillar: "fuel",
    trigger: "Protein < Ziel",
  },
  {
    id: "prod3",
    name: "Elektrolyt Komplex",
    category: "Hydration",
    price: 19.9,
    evidenceTier: "Moderat",
    reason: "Unterstützt Hydration an Trainingstagen.",
    pillar: "fuel",
    trigger: "Hydration niedrig",
  },
  {
    id: "prod4",
    name: "Sleep Routine Kit",
    category: "Schlaf",
    price: 49.0,
    evidenceTier: "Aufkommend",
    reason: "Schlafdauer lag zuletzt unter deinem Zielbereich.",
    pillar: "recover",
    trigger: "Schlaf < Ziel",
  },
  {
    id: "prod5",
    name: "Prebiotic Fiber Blend",
    category: "Ballaststoffe",
    price: 22.5,
    evidenceTier: "Moderat",
    reason: "Ballaststoffe können gezielt ergänzt werden.",
    pillar: "fuel",
    trigger: "Ballaststoffe niedrig",
  },
  {
    id: "prod6",
    name: "Bluttest Basis (Platzhalter)",
    category: "Diagnostik",
    price: 89.0,
    evidenceTier: "Stark",
    reason: "Optionale Standortbestimmung für mehr Score-Präzision.",
    pillar: "recover",
    trigger: "Optional",
  },
];

// ---------- consent blocks A-G ----------
export const defaultConsents: ConsentBlock[] = [
  { id: "A", title: "Basisprofil", purpose: "Konto, Ziele & App-Funktion", enabled: true },
  { id: "B", title: "Health-Metriken", purpose: "Score & Coach berechnen", enabled: true },
  { id: "C", title: "Wearable-Sync", purpose: "Passive Daten importieren", enabled: true },
  { id: "D", title: "Ernährungsdaten", purpose: "Fuel-Score & Empfehlungen", enabled: true },
  { id: "E", title: "Mentale Check-ins", purpose: "Mind-Score & Trends", enabled: true },
  { id: "F", title: "Partner-Empfehlungen", purpose: "Connect & Shop (ohne Datenweitergabe)", enabled: false },
  { id: "G", title: "Anonyme Forschung", purpose: "Pseudonymisierte Produktverbesserung", enabled: false },
];

// ---------- data sources ----------
export const defaultSources: DataSource[] = [
  { id: "demo", name: "Demo-Daten", sf: "sparkles", connected: true, reliability: 0.7, lastSync: "gerade eben" },
  { id: "applehealth", name: "Apple Health", sf: "heart.fill", connected: true, reliability: 0.95, lastSync: "vor 2 Min" },
  { id: "whoop", name: "WHOOP", sf: "bolt.heart.fill", connected: false, reliability: 0.92 },
  { id: "oura", name: "Oura Ring", sf: "circle.circle", connected: false, reliability: 0.92 },
  { id: "garmin", name: "Garmin", sf: "figure.run.circle", connected: false, reliability: 0.9 },
  { id: "strava", name: "Strava", sf: "figure.outdoor.cycle", connected: false, reliability: 0.85 },
];

export const defaultAudit: AuditEntry[] = [
  { id: "a1", date: isoDay(0), event: "Biological Score berechnet (Engine v1.0)" },
  { id: "a2", date: isoDay(0), event: "Wearable-Sync: Apple Health" },
  { id: "a3", date: isoDay(-1), event: "Consent Block B & D aktiviert" },
  { id: "a4", date: isoDay(-2), event: "Demo-Daten (90 Tage) generiert" },
];
