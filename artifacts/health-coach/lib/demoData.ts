// FoodLoop demo "Health Graph" — deterministic 90-day generator for Anna,
// plus demo partners and products. Seeded RNG => stable across reloads.

import {
  AuditEntry,
  Buddy,
  Challenge,
  CommunityEvent,
  CommunityGroup,
  CommunityPost,
  ConsentBlock,
  CorporateOrg,
  DataSource,
  DayMetrics,
  GoalOption,
  InvestorMetric,
  PartnerLocation,
  PipelineStage,
  Product,
  UserProfile,
  WalletEntry,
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
// Categories are constrained to the Connect concept set: Yoga, Fitness, Pilates,
// Recovery, Laufen, Calisthenics. Each carries a pillar so Loop-Match can rank
// against the weakest pillar of the day.
export const demoPartners: PartnerLocation[] = [
  {
    id: "p1",
    name: "Prana Yoga Haus",
    category: "Yoga",
    pillar: "recover",
    quality: 4.7,
    distanceKm: 2.1,
    city: "München",
    address: "Sendlinger Str. 12, München",
    bio: "Ruhiges Vinyasa & Yin für alle Levels. Fokus auf Atmung, Mobilität und Regeneration – ideal an Tagen, an denen dein Körper sanfte Bewegung braucht.",
    priceEuro: 19,
    icon: "wind",
    matchToday: true,
    sessions: [
      { id: "p1s1", dayOffset: 0, time: "18:45", durationMin: 60, spotsLeft: 4, title: "Yin & Restore", description: "Fokus: Stretching & Mobility – ideal für Erholungstage.", intensity: "Sanft" },
      { id: "p1s2", dayOffset: 1, time: "07:30", durationMin: 45, spotsLeft: 8, title: "Morning Flow", description: "Sanftes Vinyasa zum Tagesstart, mobilisierend.", intensity: "Moderat" },
      { id: "p1s3", dayOffset: 2, time: "19:30", durationMin: 75, spotsLeft: 6, title: "Deep Yin", description: "Lange Halte-Positionen, parasympathisch beruhigend.", intensity: "Sanft" },
    ],
  },
  {
    id: "p2",
    name: "Flow Mobility Studio",
    category: "Recovery",
    pillar: "recover",
    quality: 4.8,
    distanceKm: 1.2,
    city: "München",
    address: "Baaderstr. 30, München",
    bio: "Mobility, Faszien & geführte Regeneration. Kleine Gruppen, individuelle Korrektur – baut Beweglichkeit ohne Belastungsspitzen auf.",
    priceEuro: 22,
    icon: "activity",
    matchToday: true,
    sessions: [
      { id: "p2s1", dayOffset: 0, time: "19:30", durationMin: 50, spotsLeft: 3, title: "Mobility Flow", description: "Gelenkmobilität & Faszienarbeit – aktive Erholung.", intensity: "Sanft" },
      { id: "p2s2", dayOffset: 0, time: "20:30", durationMin: 50, spotsLeft: 5, title: "Recovery Reset", description: "Atmung, Dehnung, Down-Regulation am Abend.", intensity: "Sanft" },
      { id: "p2s3", dayOffset: 1, time: "18:00", durationMin: 50, spotsLeft: 6, title: "Mobility Flow", description: "Gelenkmobilität & Faszienarbeit – aktive Erholung.", intensity: "Sanft" },
    ],
  },
  {
    id: "p3",
    name: "Isar Recovery Lab",
    category: "Recovery",
    pillar: "recover",
    quality: 4.9,
    distanceKm: 0.9,
    city: "München",
    address: "Erhardtstr. 8, München",
    bio: "Physiogeführte Regeneration: Sauna, Kälte, Atemprotokolle und geführtes Down-Regulating. Für Tage, an denen Erholung Priorität hat.",
    priceEuro: 29,
    icon: "thermometer",
    matchToday: true,
    sessions: [
      { id: "p3s1", dayOffset: 0, time: "17:30", durationMin: 60, spotsLeft: 2, title: "Contrast & Breath", description: "Wechsel aus Wärme/Kälte plus Atemarbeit, HRV-fördernd.", intensity: "Sanft" },
      { id: "p3s2", dayOffset: 1, time: "16:15", durationMin: 60, spotsLeft: 4, title: "Recovery Protocol", description: "Geführte Regeneration nach intensiven Einheiten.", intensity: "Sanft" },
    ],
  },
  {
    id: "p4",
    name: "München Run Club",
    category: "Laufen",
    pillar: "move",
    quality: 4.6,
    distanceKm: 1.8,
    city: "München",
    address: "Praterinsel 3, München",
    bio: "Lockeres bis intensives Lauftraining für alle Levels – Treffpunkt an der Isar. Eigene Laufschuhe und Wasser mitbringen.",
    priceEuro: 0,
    icon: "wind",
    matchToday: false,
    sessions: [
      { id: "p4s1", dayOffset: 0, time: "18:00", durationMin: 60, spotsLeft: 12, title: "Easy Run 6 km", description: "Lockeres Dauerlauftempo, Plausch-Pace.", intensity: "Moderat" },
      { id: "p4s2", dayOffset: 1, time: "07:00", durationMin: 50, spotsLeft: 12, title: "Tempo Intervalle", description: "Sprintintervalle, hohe Intensität.", intensity: "Intensiv" },
      { id: "p4s3", dayOffset: 2, time: "18:00", durationMin: 75, spotsLeft: 12, title: "Long Run 12 km", description: "Ruhiger langer Lauf, Grundlagenausdauer.", intensity: "Moderat" },
    ],
  },
  {
    id: "p5",
    name: "Athletic Club",
    category: "Fitness",
    pillar: "move",
    quality: 4.5,
    distanceKm: 3.0,
    city: "München",
    address: "Sendlinger Str. 40, München",
    bio: "Krafttraining & funktionelles Athletik-Coaching. Strukturierte Programme von Hypertrophie bis Kraftausdauer, betreut in kleinen Gruppen.",
    priceEuro: 18,
    icon: "activity",
    matchToday: false,
    sessions: [
      { id: "p5s1", dayOffset: 0, time: "19:00", durationMin: 60, spotsLeft: 5, title: "Strength Block", description: "Ganzkörper-Kraft, progressive Überladung.", intensity: "Intensiv" },
      { id: "p5s2", dayOffset: 1, time: "12:00", durationMin: 45, spotsLeft: 8, title: "Lunch Athletics", description: "Funktionelles Zirkeltraining, mittlere Intensität.", intensity: "Moderat" },
      { id: "p5s3", dayOffset: 1, time: "06:30", durationMin: 60, spotsLeft: 6, title: "Early Strength", description: "Kraftfokus vor der Arbeit.", intensity: "Intensiv" },
    ],
  },
  {
    id: "p6",
    name: "Reform Pilates München",
    category: "Pilates",
    pillar: "move",
    quality: 4.7,
    distanceKm: 1.5,
    city: "München",
    address: "Gärtnerplatz 5, München",
    bio: "Reformer- & Mat-Pilates mit Fokus auf Rumpfkraft, Haltung und kontrollierte Bewegung. Gelenkschonend und dennoch fordernd.",
    priceEuro: 24,
    icon: "target",
    matchToday: false,
    sessions: [
      { id: "p6s1", dayOffset: 0, time: "17:15", durationMin: 50, spotsLeft: 3, title: "Reformer Core", description: "Rumpf & Stabilität am Reformer.", intensity: "Moderat" },
      { id: "p6s2", dayOffset: 2, time: "18:30", durationMin: 50, spotsLeft: 5, title: "Mat Flow", description: "Klassisches Mat-Pilates, fließend.", intensity: "Moderat" },
    ],
  },
  {
    id: "p7",
    name: "Calisthenics Park Crew",
    category: "Calisthenics",
    pillar: "move",
    quality: 4.4,
    distanceKm: 2.7,
    city: "München",
    address: "Olympiapark Nord, München",
    bio: "Eigengewichts-Training im Freien – von den Basics bis zu Skills wie Muscle-up. Community-getrieben, jedes Level willkommen.",
    priceEuro: 0,
    icon: "users",
    matchToday: false,
    sessions: [
      { id: "p7s1", dayOffset: 1, time: "17:00", durationMin: 75, spotsLeft: 10, title: "Skill & Strength", description: "Pull/Push-Progressionen, Skill-Arbeit.", intensity: "Intensiv" },
      { id: "p7s2", dayOffset: 2, time: "10:00", durationMin: 60, spotsLeft: 10, title: "Fundamentals", description: "Saubere Basics für Einsteiger.", intensity: "Moderat" },
    ],
  },
  {
    id: "p8",
    name: "Atemraum Breathwork",
    category: "Recovery",
    pillar: "mind",
    quality: 4.8,
    distanceKm: 2.4,
    city: "München",
    address: "Müllerstr. 18, München",
    bio: "Geführte Atemarbeit & Meditation zur Stressregulation. Ruhiger Raum, kleine Gruppen – senkt nachweislich die abendliche Anspannung.",
    priceEuro: 16,
    icon: "wind",
    matchToday: true,
    sessions: [
      { id: "p8s1", dayOffset: 0, time: "20:00", durationMin: 45, spotsLeft: 7, title: "Calm Breath", description: "Langsame Atmung, parasympathische Aktivierung.", intensity: "Sanft" },
      { id: "p8s2", dayOffset: 1, time: "21:00", durationMin: 45, spotsLeft: 9, title: "Sleep Down-Regulation", description: "Atemprotokoll für besseren Schlaf.", intensity: "Sanft" },
    ],
  },
  {
    id: "p9",
    name: "Studio Lagom Yoga",
    category: "Yoga",
    pillar: "mind",
    quality: 4.6,
    distanceKm: 3.4,
    city: "München",
    address: "Türkenstr. 60, München",
    bio: "Achtsames Hatha & Meditation. Bewusst langsam – verbindet sanfte Bewegung mit mentaler Ruhe.",
    priceEuro: 18,
    icon: "wind",
    matchToday: false,
    sessions: [
      { id: "p9s1", dayOffset: 1, time: "19:00", durationMin: 60, spotsLeft: 6, title: "Hatha & Meditation", description: "Ruhige Praxis mit abschließender Meditation.", intensity: "Sanft" },
      { id: "p9s2", dayOffset: 2, time: "08:00", durationMin: 60, spotsLeft: 8, title: "Mindful Morning", description: "Achtsamer Start in den Tag.", intensity: "Sanft" },
    ],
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

// ---------- onboarding goal options ----------
export const goalOptions: GoalOption[] = [
  { id: "recovery", label: "Bessere Recovery", detail: "Erholung & Schlaf priorisieren", icon: "moon" },
  { id: "energy", label: "Mehr Energie", detail: "Konstante Tagesbereitschaft", icon: "zap" },
  { id: "fatloss", label: "Körperfett senken", detail: "Fuel & Bewegung ausbalancieren", icon: "trending-down" },
  { id: "muscle", label: "Muskeln aufbauen", detail: "Kraft & Protein im Fokus", icon: "activity" },
  { id: "sleep", label: "Besserer Schlaf", detail: "Tiefschlaf & Rhythmus stärken", icon: "cloud" },
  { id: "mind", label: "Mentale Leistung", detail: "Fokus, Stress & Klarheit", icon: "wind" },
  { id: "longevity", label: "Longevity", detail: "Langfristige Gesundheit", icon: "heart" },
];

export const trainingLevels = ["Einsteiger", "Fortgeschritten", "Athlet"];
export const dietaryStyles = ["Ausgewogen", "High-Protein", "Pflanzenbasiert", "Low-Carb"];

// ---------- community (privacy-first, relative progress only) ----------
export const demoFeed: CommunityPost[] = [
  {
    id: "f1",
    author: "Jonas K.",
    initial: "J",
    accent: "recover",
    timeAgo: "vor 12 Min",
    text: "Drei Nächte am Stück über meiner Schlaf-Baseline. Abendroutine zahlt sich aus.",
    metric: "Recover +8 % diese Woche",
    kudos: 24,
  },
  {
    id: "f2",
    author: "Lea M.",
    initial: "L",
    accent: "move",
    timeAgo: "vor 1 Std",
    text: "Zone-2-Block beendet — Belastung sauber im grünen Bereich gehalten.",
    metric: "Move-Streak: 5 Tage",
    kudos: 41,
  },
  {
    id: "f3",
    author: "Sven R.",
    initial: "S",
    accent: "mind",
    timeAgo: "vor 3 Std",
    text: "Atemprotokoll vor dem Deep-Work-Block hat den Fokus spürbar verbessert.",
    metric: "Mind +5 % vs. letzte Woche",
    kudos: 18,
  },
  {
    id: "f4",
    author: "Mara T.",
    initial: "M",
    accent: "fuel",
    timeAgo: "vor 6 Std",
    text: "Protein konstant über Ziel an Trainingstagen. Meal-Prep macht den Unterschied.",
    metric: "Fuel-Konstanz: 90 %",
    kudos: 33,
  },
];

export const demoChallenges: Challenge[] = [
  {
    id: "c1",
    title: "7 Nächte Schlaf-Fenster",
    detail: "7 Tage in Folge das Schlaf-Fenster einhalten.",
    pillar: "recover",
    participants: 1284,
    daysLeft: 4,
    progress: 57,
    category: "Recovery",
    partnerId: "p3",
    groupId: "g3",
  },
  {
    id: "c2",
    title: "Zone-2 Woche",
    detail: "150 Minuten Zone-2-Training in 7 Tagen.",
    pillar: "move",
    participants: 942,
    daysLeft: 2,
    progress: 72,
    category: "Laufen",
    partnerId: "p4",
    groupId: "g1",
  },
  {
    id: "c3",
    title: "Mindful 10",
    detail: "10 Tage tägliches Atem-/Achtsamkeitsprotokoll.",
    pillar: "mind",
    participants: 2071,
    daysLeft: 6,
    progress: 30,
    category: "Recovery",
    partnerId: "p8",
    groupId: "g4",
  },
];

// ---------- community groups (Run Clubs, Mobility/Recovery groups, Buddies) ----
// Privacy-first: a group only exposes the activity type, schedule and relative
// participation — never anyone's HRV/sleep/stress or absolute health values.
export const demoGroups: CommunityGroup[] = [
  {
    id: "g1",
    name: "Isar Run Club",
    kind: "Run Club",
    category: "Laufen",
    pillar: "move",
    intensity: "high",
    partnerId: "p4",
    members: 248,
    communityMembers: 12,
    level: "Alle Level",
    schedule: "Di & Do · 18:00",
    location: "Praterinsel, München",
    privacyNote: "Geteilt: nur Lauf-Teilnahme & Strecke — keine Gesundheitsdaten.",
  },
  {
    id: "g2",
    name: "Reform Pilates Crew",
    kind: "Strength Crew",
    category: "Pilates",
    pillar: "move",
    intensity: "easy",
    partnerId: "p6",
    members: 86,
    communityMembers: 5,
    level: "Fortgeschritten",
    schedule: "Mo & Mi · 17:15",
    location: "Gärtnerplatz, München",
    privacyNote: "Geteilt: nur Kurs-Teilnahme — keine absoluten Werte.",
  },
  {
    id: "g3",
    name: "Recovery & Mobility Kreis",
    kind: "Mobility Group",
    category: "Recovery",
    pillar: "recover",
    intensity: "recovery",
    partnerId: "p2",
    members: 134,
    communityMembers: 9,
    level: "Alle Level",
    schedule: "Täglich · 19:30",
    location: "Baaderstr., München",
    privacyNote: "Geteilt: nur Teilnahme an Regenerations-Slots.",
  },
  {
    id: "g4",
    name: "Mindful Mornings",
    kind: "Mind Circle",
    category: "Recovery",
    pillar: "mind",
    intensity: "recovery",
    partnerId: "p8",
    members: 312,
    communityMembers: 7,
    level: "Alle Level",
    schedule: "Tägl. · 07:00 & 21:00",
    location: "Müllerstr., München",
    privacyNote: "Geteilt: nur Atem-/Achtsamkeits-Teilnahme.",
  },
  {
    id: "g5",
    name: "Calisthenics Park Crew",
    kind: "Strength Crew",
    category: "Calisthenics",
    pillar: "move",
    intensity: "high",
    partnerId: "p7",
    members: 167,
    communityMembers: 4,
    level: "Einsteiger bis Skill",
    schedule: "Sa · 10:00",
    location: "Olympiapark Nord, München",
    privacyNote: "Geteilt: nur Trainings-Teilnahme im Park.",
  },
  {
    id: "g6",
    name: "Yin Yoga Sangha",
    kind: "Mobility Group",
    category: "Yoga",
    pillar: "recover",
    intensity: "recovery",
    partnerId: "p1",
    members: 98,
    communityMembers: 6,
    level: "Alle Level",
    schedule: "So · 18:45",
    location: "Sendlinger Str., München",
    privacyNote: "Geteilt: nur Yoga-Teilnahme — keine Rohdaten.",
  },
];

// ---------- community events ----------
export const demoEvents: CommunityEvent[] = [
  {
    id: "e1",
    title: "Recovery Reset · Abend-Mobility",
    category: "Recovery",
    pillar: "recover",
    intensity: "recovery",
    partnerId: "p2",
    groupId: "g3",
    dayOffset: 0,
    time: "19:30",
    durationMin: 50,
    location: "Flow Mobility Studio",
    attendees: 14,
    friendsAttending: 3,
    isPartnerEvent: true,
  },
  {
    id: "e2",
    title: "Contrast & Breath Session",
    category: "Recovery",
    pillar: "recover",
    intensity: "recovery",
    partnerId: "p3",
    dayOffset: 0,
    time: "17:30",
    durationMin: 60,
    location: "Isar Recovery Lab",
    attendees: 9,
    friendsAttending: 2,
    isPartnerEvent: true,
  },
  {
    id: "e3",
    title: "Easy Run 6 km an der Isar",
    category: "Laufen",
    pillar: "move",
    intensity: "easy",
    partnerId: "p4",
    groupId: "g1",
    dayOffset: 1,
    time: "18:00",
    durationMin: 60,
    location: "Praterinsel",
    attendees: 32,
    friendsAttending: 5,
    isPartnerEvent: false,
  },
  {
    id: "e4",
    title: "Calm Breath · Abend-Atemarbeit",
    category: "Recovery",
    pillar: "mind",
    intensity: "recovery",
    partnerId: "p8",
    groupId: "g4",
    dayOffset: 1,
    time: "21:00",
    durationMin: 45,
    location: "Atemraum Breathwork",
    attendees: 18,
    friendsAttending: 4,
    isPartnerEvent: true,
  },
  {
    id: "e5",
    title: "Tempo-Intervalle Lauftreff",
    category: "Laufen",
    pillar: "move",
    intensity: "high",
    partnerId: "p4",
    groupId: "g1",
    dayOffset: 2,
    time: "07:00",
    durationMin: 50,
    location: "Praterinsel",
    attendees: 21,
    friendsAttending: 2,
    isPartnerEvent: false,
  },
  {
    id: "e6",
    title: "Skill & Strength im Park",
    category: "Calisthenics",
    pillar: "move",
    intensity: "high",
    partnerId: "p7",
    groupId: "g5",
    dayOffset: 2,
    time: "10:00",
    durationMin: 75,
    location: "Olympiapark Nord",
    attendees: 16,
    friendsAttending: 1,
    isPartnerEvent: false,
  },
  {
    id: "e7",
    title: "Deep Yin · Sonntag-Praxis",
    category: "Yoga",
    pillar: "recover",
    intensity: "recovery",
    partnerId: "p1",
    groupId: "g6",
    dayOffset: 3,
    time: "18:45",
    durationMin: 75,
    location: "Prana Yoga Haus",
    attendees: 11,
    friendsAttending: 3,
    isPartnerEvent: true,
  },
];

// ---------- accountability buddies (opt-in, privacy-first) ----------
export const demoBuddies: Buddy[] = [
  {
    id: "b1",
    name: "Lena W.",
    initial: "L",
    goal: "Bessere Recovery",
    level: "Fortgeschritten",
    city: "München",
    distanceKm: 1.4,
    sharedActivity: "Mobility & Yoga",
    matchReason: "Gleiches Ziel (Recovery) & ähnliches Level — trainiert auch abends.",
  },
  {
    id: "b2",
    name: "Tobias R.",
    initial: "T",
    goal: "Performance & Recovery",
    level: "Fortgeschritten",
    city: "München",
    distanceKm: 2.2,
    sharedActivity: "Laufen (Zone 2)",
    matchReason: "Gleiches Ziel & Laufpensum — sucht eine:n Lauf-Buddy in der Nähe.",
  },
  {
    id: "b3",
    name: "Mira S.",
    initial: "M",
    goal: "Mentale Leistung",
    level: "Alle Level",
    city: "München",
    distanceKm: 3.1,
    sharedActivity: "Atemarbeit & Meditation",
    matchReason: "Teilt dein Mind-Ziel — macht morgens Atemprotokolle.",
  },
  {
    id: "b4",
    name: "Jonas K.",
    initial: "J",
    goal: "Muskeln aufbauen",
    level: "Athlet",
    city: "München",
    distanceKm: 2.7,
    sharedActivity: "Calisthenics",
    matchReason: "Ähnliche Wochenstruktur — trainiert am Wochenende im Park.",
  },
];

// ---------- investor / admin demo metrics ----------
export const investorMetrics: InvestorMetric[] = [
  { label: "Aktive Nutzer (MAU)", value: "48.250", delta: "+12,4 %", positive: true, icon: "users" },
  { label: "Score-Öffnungen / Tag", value: "31.870", delta: "+9,1 %", positive: true, icon: "sunrise" },
  { label: "D7 Retention", value: "54 %", delta: "+3,2 pp", positive: true, icon: "repeat" },
  { label: "D30 Retention", value: "38 %", delta: "+1,8 pp", positive: true, icon: "calendar" },
  { label: "Shop-Conversion", value: "6,4 %", delta: "+0,7 pp", positive: true, icon: "shopping-bag" },
  { label: "Connect-Buchungen", value: "3.910", delta: "+18,0 %", positive: true, icon: "map-pin" },
  { label: "Corporate Seats", value: "7.420", delta: "+22,5 %", positive: true, icon: "briefcase" },
  { label: "Trust-Score", value: "98,2 %", delta: "stabil", positive: true, icon: "shield" },
];

// 12-week revenue run-rate (k€), deterministic demo series.
export const investorRevenue: number[] = [
  82, 88, 91, 97, 104, 110, 119, 126, 134, 141, 152, 168,
];

export const investorPipeline: PipelineStage[] = [
  { label: "Leads", count: 142, color: "#C7C7CC" },
  { label: "Qualifiziert", count: 86, color: "#8E8E93" },
  { label: "Pilot", count: 34, color: "#48484A" },
  { label: "Vertrag", count: 19, color: "#1D1D1F" },
];

// ---------- wallet demo ledger ----------
// FoodLoop Wallet bundles employer budget, partner credits and refunds in one
// transparent demo ledger. Amounts in cents; signs are applied in the view.
export const demoWallet: WalletEntry[] = [
  {
    id: "w1",
    type: "credit",
    amountCents: 5000,
    source: "Arbeitgeber",
    description: "Monatliches Wellness-Budget",
    date: "2026-06-01",
  },
  {
    id: "w2",
    type: "credit",
    amountCents: 1500,
    source: "Challenge-Belohnung",
    description: "Recover-Streak abgeschlossen",
    date: "2026-06-12",
  },
  {
    id: "w3",
    type: "debit",
    amountCents: 1900,
    source: "Connect",
    description: "Mobility-Flow · FlowState Studio",
    date: "2026-06-18",
    relatedBooking: "b-mobility",
  },
  {
    id: "w4",
    type: "hold",
    amountCents: 2400,
    source: "Connect",
    description: "Reservierung · Breathwork-Session",
    date: "2026-06-24",
    relatedBooking: "b-breath",
  },
  {
    id: "w5",
    type: "debit",
    amountCents: 1290,
    source: "Shop",
    description: "Magnesium-Glycinat (Abo)",
    date: "2026-06-26",
  },
];

// ---------- corporate demo (aggregated + anonymized) ----------
// Aggregated, anonymized employer dashboard. Cohorts below minN never expose
// scores (n>=10 rule) — only that the group is too small to report.
export const demoCorporate: CorporateOrg = {
  name: "Helix Labs GmbH",
  totalSeats: 420,
  activeSeats: 318,
  minN: 10,
  participation: 76,
  avgScore: 68,
  scoreTrend: 3,
  cohorts: [
    {
      id: "eng",
      label: "Engineering",
      members: 96,
      avgScore: 66,
      recover: 61,
      move: 70,
      fuel: 67,
      mind: 64,
      trend: 2,
    },
    {
      id: "sales",
      label: "Sales",
      members: 58,
      avgScore: 63,
      recover: 58,
      move: 72,
      fuel: 64,
      mind: 59,
      trend: -1,
    },
    {
      id: "ops",
      label: "Operations",
      members: 74,
      avgScore: 71,
      recover: 69,
      move: 73,
      fuel: 70,
      mind: 72,
      trend: 4,
    },
    {
      id: "people",
      label: "People & Culture",
      members: 32,
      avgScore: 74,
      recover: 73,
      move: 71,
      fuel: 75,
      mind: 77,
      trend: 5,
    },
    {
      id: "exec",
      label: "Leadership",
      members: 7,
      avgScore: null,
      recover: null,
      move: null,
      fuel: null,
      mind: null,
      trend: 0,
    },
  ],
};
