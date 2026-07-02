// FoodLoop demo "Health Graph" — deterministic 90-day generator for Anna,
// plus demo partners and products. Seeded RNG => stable across reloads.

import {
  AuditEntry,
  Buddy,
  Challenge,
  Club,
  CommunityEvent,
  CommunityGroup,
  CommunityPost,
  ConnectEvent,
  ConnectPost,
  ConnectProfile,
  ConnectStory,
  FeedPost,
  ConsentBlock,
  CorporateOrg,
  DataSource,
  DayMetrics,
  FreeAlternative,
  GoalOption,
  InvestorMetric,
  PartnerLocation,
  PillarKey,
  PipelineStage,
  PreventionOffer,
  Product,
  ProductCategory,
  ProductTierAccess,
  RehabCase,
  RehabEntry,
  RunActivity,
  RunHRZoneDistribution,
  RunningGoal,
  RunningPlan,
  RunSplit,
  ShopBundle,
  UserProfile,
  StandardMeal,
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
    // Body weight series (i counts backwards: i=0 is today, larger i = older).
    // Anna is in a gentle deficit, so she was slightly heavier in the past
    // (~0.018 kg/day ≈ 0.5 kg/month down-trend), overlaid with daily water-weight noise.
    const weightKg = round1(
      clampN(71.6 + i * 0.018 + Math.sin(i * 0.7) * 0.28 + (rng() - 0.5) * 0.5, 68, 78),
    );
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
      weightKg,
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
    lat: 48.1356,
    lng: 11.568,
    city: "München",
    address: "Sendlinger Str. 12, München",
    bio: "Ruhiges Vinyasa & Yin für alle Levels. Fokus auf Atmung, Mobilität und Regeneration – ideal an Tagen, an denen dein Körper sanfte Bewegung braucht.",
    priceEuro: 19,
    icon: "wind",
    matchToday: true,
    openHours: [
      { dayOfWeek: 0, open: "07:00", close: "21:00" },
      { dayOfWeek: 1, open: "07:00", close: "21:00" },
      { dayOfWeek: 2, open: "07:00", close: "21:00" },
      { dayOfWeek: 3, open: "07:00", close: "21:00" },
      { dayOfWeek: 4, open: "07:00", close: "21:00" },
      { dayOfWeek: 5, open: "09:00", close: "18:00" },
      { dayOfWeek: 6, open: "09:00", close: "16:00" },
    ],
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
    lat: 48.1305,
    lng: 11.579,
    city: "München",
    address: "Baaderstr. 30, München",
    bio: "Mobility, Faszien & geführte Regeneration. Kleine Gruppen, individuelle Korrektur – baut Beweglichkeit ohne Belastungsspitzen auf.",
    priceEuro: 22,
    icon: "activity",
    matchToday: true,
    openHours: [
      { dayOfWeek: 0, open: "08:00", close: "20:00" },
      { dayOfWeek: 1, open: "08:00", close: "20:00" },
      { dayOfWeek: 2, open: "08:00", close: "20:00" },
      { dayOfWeek: 3, open: "08:00", close: "20:00" },
      { dayOfWeek: 4, open: "08:00", close: "20:00" },
      { dayOfWeek: 5, open: "09:00", close: "17:00" },
    ],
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
    lat: 48.129,
    lng: 11.576,
    city: "München",
    address: "Erhardtstr. 8, München",
    bio: "Physiogeführte Regeneration: Sauna, Kälte, Atemprotokolle und geführtes Down-Regulating. Für Tage, an denen Erholung Priorität hat.",
    priceEuro: 29,
    icon: "thermometer",
    matchToday: true,
    openHours: [
      { dayOfWeek: 0, open: "09:00", close: "21:00" },
      { dayOfWeek: 1, open: "09:00", close: "21:00" },
      { dayOfWeek: 2, open: "09:00", close: "21:00" },
      { dayOfWeek: 3, open: "09:00", close: "21:00" },
      { dayOfWeek: 4, open: "09:00", close: "21:00" },
      { dayOfWeek: 5, open: "10:00", close: "18:00" },
      { dayOfWeek: 6, open: "10:00", close: "16:00" },
    ],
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
    lat: 48.136,
    lng: 11.5895,
    city: "München",
    address: "Praterinsel 3, München",
    bio: "Lockeres bis intensives Lauftraining für alle Levels – Treffpunkt an der Isar. Eigene Laufschuhe und Wasser mitbringen.",
    priceEuro: 0,
    icon: "wind",
    matchToday: false,
    openHours: [
      { dayOfWeek: 0, open: "17:00", close: "20:00" },
      { dayOfWeek: 2, open: "17:00", close: "20:00" },
      { dayOfWeek: 4, open: "17:00", close: "20:00" },
      { dayOfWeek: 6, open: "07:00", close: "12:00" },
    ],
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
    lat: 48.1348,
    lng: 11.5665,
    city: "München",
    address: "Sendlinger Str. 40, München",
    bio: "Krafttraining & funktionelles Athletik-Coaching. Strukturierte Programme von Hypertrophie bis Kraftausdauer, betreut in kleinen Gruppen.",
    priceEuro: 18,
    icon: "activity",
    matchToday: false,
    openHours: [
      { dayOfWeek: 0, open: "06:00", close: "22:00" },
      { dayOfWeek: 1, open: "06:00", close: "22:00" },
      { dayOfWeek: 2, open: "06:00", close: "22:00" },
      { dayOfWeek: 3, open: "06:00", close: "22:00" },
      { dayOfWeek: 4, open: "06:00", close: "22:00" },
      { dayOfWeek: 5, open: "08:00", close: "20:00" },
      { dayOfWeek: 6, open: "08:00", close: "18:00" },
    ],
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
    lat: 48.1315,
    lng: 11.5755,
    city: "München",
    address: "Gärtnerplatz 5, München",
    bio: "Reformer- & Mat-Pilates mit Fokus auf Rumpfkraft, Haltung und kontrollierte Bewegung. Gelenkschonend und dennoch fordernd.",
    priceEuro: 24,
    icon: "target",
    matchToday: false,
    openHours: [
      { dayOfWeek: 0, open: "08:00", close: "20:00" },
      { dayOfWeek: 1, open: "08:00", close: "20:00" },
      { dayOfWeek: 2, open: "08:00", close: "20:00" },
      { dayOfWeek: 3, open: "08:00", close: "20:00" },
      { dayOfWeek: 4, open: "08:00", close: "20:00" },
      { dayOfWeek: 5, open: "09:00", close: "16:00" },
    ],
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
    lat: 48.175,
    lng: 11.553,
    city: "München",
    address: "Olympiapark Nord, München",
    bio: "Eigengewichts-Training im Freien – von den Basics bis zu Skills wie Muscle-up. Community-getrieben, jedes Level willkommen.",
    priceEuro: 0,
    icon: "users",
    matchToday: false,
    openHours: [
      { dayOfWeek: 1, open: "16:00", close: "20:00" },
      { dayOfWeek: 3, open: "16:00", close: "20:00" },
      { dayOfWeek: 5, open: "16:00", close: "20:00" },
      { dayOfWeek: 6, open: "09:00", close: "13:00" },
    ],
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
    lat: 48.132,
    lng: 11.572,
    city: "München",
    address: "Müllerstr. 18, München",
    bio: "Geführte Atemarbeit & Meditation zur Stressregulation. Ruhiger Raum, kleine Gruppen – senkt nachweislich die abendliche Anspannung.",
    priceEuro: 16,
    icon: "wind",
    matchToday: true,
    openHours: [
      { dayOfWeek: 0, open: "18:00", close: "22:00" },
      { dayOfWeek: 1, open: "18:00", close: "22:00" },
      { dayOfWeek: 2, open: "18:00", close: "22:00" },
      { dayOfWeek: 3, open: "18:00", close: "22:00" },
      { dayOfWeek: 4, open: "18:00", close: "22:00" },
      { dayOfWeek: 5, open: "17:00", close: "21:00" },
      { dayOfWeek: 6, open: "10:00", close: "14:00" },
    ],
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
    lat: 48.151,
    lng: 11.579,
    city: "München",
    address: "Türkenstr. 60, München",
    bio: "Achtsames Hatha & Meditation. Bewusst langsam – verbindet sanfte Bewegung mit mentaler Ruhe.",
    priceEuro: 18,
    icon: "wind",
    matchToday: false,
    openHours: [
      { dayOfWeek: 0, open: "07:30", close: "21:00" },
      { dayOfWeek: 1, open: "07:30", close: "21:00" },
      { dayOfWeek: 2, open: "07:30", close: "21:00" },
      { dayOfWeek: 3, open: "07:30", close: "21:00" },
      { dayOfWeek: 4, open: "07:30", close: "21:00" },
      { dayOfWeek: 5, open: "09:00", close: "18:00" },
      { dayOfWeek: 6, open: "09:00", close: "16:00" },
    ],
    sessions: [
      { id: "p9s1", dayOffset: 1, time: "19:00", durationMin: 60, spotsLeft: 6, title: "Hatha & Meditation", description: "Ruhige Praxis mit abschließender Meditation.", intensity: "Sanft" },
      { id: "p9s2", dayOffset: 2, time: "08:00", durationMin: 60, spotsLeft: 8, title: "Mindful Morning", description: "Achtsamer Start in den Tag.", intensity: "Sanft" },
    ],
  },
  {
    id: "foodloop-coaches",
    name: "FoodLoop Coaches",
    category: "Recovery",
    pillar: "mind",
    quality: 4.9,
    distanceKm: 0,
    lat: 48.1374,
    lng: 11.5755,
    city: "München · Online",
    address: "Online & FoodLoop HQ, München",
    bio: "Persönliche 1:1-Begleitung durch zertifizierte FoodLoop Health Coaches. Jede Session wird auf deine aktuelle Score-Konstellation und deinen schwächsten Pillar zugeschnitten – evidenzbasiert, datengetrieben, menschlich.",
    priceEuro: 79,
    icon: "user-check",
    matchToday: true,
    sessions: [
      { id: "flc-s1", dayOffset: 0, time: "Flexibel", durationMin: 60, spotsLeft: 2, title: "Erstgespräch (60 min)", description: "Ziele, Score-Analyse und individueller Aktionsplan.", intensity: "Sanft" },
      { id: "flc-s2", dayOffset: 1, time: "Flexibel", durationMin: 60, spotsLeft: 3, title: "Coaching-Call (60 min)", description: "Wöchentliches Follow-up zu deinen Top-Hebeln.", intensity: "Sanft" },
      { id: "flc-s3", dayOffset: 3, time: "Flexibel", durationMin: 30, spotsLeft: 5, title: "Quick-Check (30 min)", description: "Kurz-Review Score, Protokoll und offene Fragen.", intensity: "Sanft" },
    ],
  },
  {
    id: "foodloop-kitchen",
    name: "FoodLoop Kitchen",
    category: "Nutrition",
    pillar: "fuel",
    quality: 4.7,
    distanceKm: 0,
    lat: 48.1374,
    lng: 11.5755,
    city: "München · Lieferung",
    address: "Lieferung München & Umgebung",
    bio: "Frisch zubereitete, makro-balancierte Mahlzeiten-Boxen – auf dein Fuel-Profil abgestimmt. Kein Meal-Prep nötig: einfach aufwärmen und tracken.",
    priceEuro: 10,
    icon: "package",
    matchToday: true,
    sessions: [
      { id: "flk-s1", dayOffset: 0, time: "Lieferung", durationMin: 0, spotsLeft: 99, title: "Mahlzeiten-Box (5 Tage)", description: "5 ausgewogene Tagesboxen, vorgeplant nach deinem Fuel-Ziel.", intensity: "Sanft" },
      { id: "flk-s2", dayOffset: 1, time: "Lieferung", durationMin: 0, spotsLeft: 99, title: "High-Protein Box (3 Tage)", description: "Proteinoptimierte Boxen für intensive Trainingsphasen.", intensity: "Sanft" },
    ],
  },
];

// ---------- demo products ----------
// Deterministic catalog (~60 SKUs). No medical claims, every paid item carries
// a free alternative. Hardware/testing items are non-buyable "kommt später"
// placeholders. Built once at module load — fully stable across reloads.

// Free alternative + observe defaults keyed by the product's primary trigger.
const FREE_ALT: Record<string, FreeAlternative> = {
  protein: { title: "Eiweiß aus echten Lebensmitteln", detail: "Quark, Eier, Linsen & Hähnchen erreichen dein Proteinziel ohne Pulver.", route: "/pillar/fuel" },
  fiber: { title: "Ballaststoffe aus Vollkost", detail: "Haferflocken, Hülsenfrüchte und Beeren liefern reichlich Ballaststoffe.", route: "/pillar/fuel" },
  hydration: { title: "Wasser + eine Prise Salz", detail: "0,5 l Wasser mit einer Prise Salz wirkt an Trainingstagen ähnlich.", route: "/pillar/fuel" },
  calorie_consistency: { title: "Feste Mahlzeitenstruktur", detail: "Drei geplante Mahlzeiten halten die Kalorien stabil — kostenlos.", route: "/pillar/fuel" },
  meal_timing: { title: "Letzte Mahlzeit früher", detail: "Iss 3 h vor dem Schlafen — verbessert das Timing ohne Produkt.", route: "/pillar/fuel" },
  micro_supplement: { title: "Bunt & vollwertig essen", detail: "Eine vielfältige, farbenfrohe Ernährung deckt die meisten Mikronährstoffe.", route: "/pillar/fuel" },
  sleep_duration: { title: "Feste Schlafenszeit", detail: "30 min früher ins Bett und Schlafzimmer abdunkeln — wirksam und gratis.", route: "/pillar/recover" },
  sleep_efficiency: { title: "Bildschirmfreie Stunde", detail: "Eine Stunde ohne Bildschirm vor dem Schlafen verbessert die Effizienz.", route: "/pillar/recover" },
  sleep_consistency: { title: "Gleiche Aufstehzeit", detail: "Jeden Tag zur selben Zeit aufstehen stabilisiert deinen Rhythmus.", route: "/pillar/recover" },
  hrv: { title: "Atem-Routine 4-7-8", detail: "5 min langsames Ausatmen am Abend hebt die HRV — komplett kostenlos.", route: "/pillar/recover" },
  resting_hr: { title: "Sanfter Abend-Spaziergang", detail: "Lockeres Gehen senkt den Ruhepuls über die Zeit.", route: "/pillar/recover" },
  subjective_recovery: { title: "Aktive Erholung", detail: "Ein Ruhetag mit leichter Bewegung schlägt jedes Produkt.", route: "/pillar/recover" },
  activity: { title: "Spaziergänge einbauen", detail: "Drei 10-Minuten-Walks bringen dich näher an dein Schrittziel.", route: "/pillar/move" },
  goal_adherence: { title: "Termin im Kalender", detail: "Trainings fest einplanen erhöht die Zielerreichung — gratis.", route: "/pillar/move" },
  load_balance: { title: "Belastung dosieren", detail: "Intensität schrittweise steigern statt Sprünge — schützt die Balance.", route: "/pillar/move" },
  acwr: { title: "Deload-Woche", detail: "Eine leichtere Woche bringt die Akut-/Chronik-Last zurück ins Lot.", route: "/pillar/move" },
  mobility_balance: { title: "Mobility-Flow", detail: "10 min geführte Mobility am Morgen — ohne Equipment.", route: "/pillar/move" },
  soreness: { title: "Leichtes Ausrollen", detail: "Sanftes Dehnen und Gehen lindern Muskelkater natürlich.", route: "/pillar/move" },
  stress: { title: "Box-Breathing", detail: "4-4-4-4 Atmung über 5 min senkt akuten Stress — jederzeit gratis.", route: "/pillar/mind" },
  hrv_stress: { title: "Naturpause", detail: "10 min draußen ohne Handy beruhigen das Nervensystem.", route: "/pillar/mind" },
  mood: { title: "Tageslicht am Morgen", detail: "15 min Morgenlicht heben die Stimmung verlässlich.", route: "/pillar/mind" },
  focus: { title: "Single-Tasking-Block", detail: "25 min fokussiert, 5 min Pause — Fokus ohne Hilfsmittel.", route: "/pillar/mind" },
  mind_adherence: { title: "Geführte App-Meditation", detail: "Nutze die kostenlose Meditation im Mind-Pillar.", route: "/pillar/mind" },
};

const OBSERVE: Record<string, string> = {
  protein: "Protein pro Tag über die nächsten 5 Tage im Fuel-Pillar.",
  fiber: "Ballaststoffe pro Tag und dein Sättigungsgefühl.",
  hydration: "Hydration an Trainingstagen und deinen Ruhepuls.",
  calorie_consistency: "Kalorien-Konstanz über die Woche.",
  meal_timing: "Meal-Timing-Score und Schlafeffizienz.",
  micro_supplement: "Supplement-Adhärenz und Energie über 2 Wochen.",
  sleep_duration: "Schlafdauer über 7 Nächte.",
  sleep_efficiency: "Schlafeffizienz und nächtliches Aufwachen.",
  sleep_consistency: "Bettzeit-Konstanz über die Woche.",
  hrv: "HRV am Morgen über 10 Tage.",
  resting_hr: "Ruhepuls im Wochenmittel.",
  subjective_recovery: "Dein subjektives Erholungsgefühl im Check-in.",
  activity: "Schritte und aktive Minuten pro Tag.",
  goal_adherence: "Zielerreichung deiner geplanten Einheiten.",
  load_balance: "Trainingsbelastung und Erholung danach.",
  acwr: "Akut-/Chronik-Verhältnis im Move-Pillar.",
  mobility_balance: "Mobility-Minuten und Bewegungsgefühl.",
  soreness: "Muskelkater am Tag nach dem Training.",
  stress: "Stresslevel im täglichen Check-in.",
  hrv_stress: "HRV und Stress über 2 Wochen.",
  mood: "Stimmung im Check-in über die Woche.",
  focus: "Fokus-Wert an Arbeitstagen.",
  mind_adherence: "Meditations-Adhärenz und Stress.",
};

const PILLAR_FREE_FALLBACK: Record<PillarKey, FreeAlternative> = {
  recover: { title: "Recover-Protokoll", detail: "Folge dem kostenlosen Protokoll im Recover-Pillar.", route: "/pillar/recover" },
  move: { title: "Move-Protokoll", detail: "Folge dem kostenlosen Protokoll im Move-Pillar.", route: "/pillar/move" },
  fuel: { title: "Fuel-Protokoll", detail: "Folge dem kostenlosen Protokoll im Fuel-Pillar.", route: "/pillar/fuel" },
  mind: { title: "Mind-Protokoll", detail: "Folge dem kostenlosen Protokoll im Mind-Pillar.", route: "/pillar/mind" },
};

interface ProductSeed {
  name: string;
  brand: string;
  partner?: string;
  category: ProductCategory;
  pillar: PillarKey;
  pillarTags?: PillarKey[];
  triggerTags: string[];
  evidenceTier: 1 | 2 | 3 | 4;
  priceCents: number;
  blurb: string;
  reason: string;
  usageInstructions: string;
  partnerId?: string;
  requiresConsent?: boolean;
  safetyNotes?: string;
  freeAlternative?: FreeAlternative;
  observe?: string;
  placeholder?: boolean;
  tierAccess?: ProductTierAccess;
  refillAfterDays?: number;
  suitableFor?: string[];
  notSuitableFor?: string[];
  ingredients?: string;
  warningText?: string;
  qualityScore?: number;
  demoRating?: number;
  subscriptionAvailable?: boolean;
  // Conversion-overhaul fields
  dosageLabel?: string;
  takingTime?: string;
  mechanism?: string[];
  faqItems?: { question: string; answer: string }[];
}

function buildProducts(): Product[] {
  const seeds: ProductSeed[] = [
    // ---------------- FUEL ----------------
    { name: "Whey Protein Isolat", brand: "Pure Form", category: "fuel", pillar: "fuel", triggerTags: ["protein"], evidenceTier: 1, priceCents: 3990, blurb: "27 g Protein pro Portion, neutral", reason: "Wenn dein Proteinziel knapp bleibt, schließt ein Shake die Lücke schnell.", usageInstructions: "1 Portion (30 g) in Wasser oder Milch, ideal nach dem Training.", dosageLabel: "30 g", takingTime: "Post-Workout", mechanism: ["Liefert schnell verfügbare Aminosäuren direkt nach dem Training.", "Leucin stimuliert die Muskelproteinsynthese in der ersten Stunde nach Belastung.", "Schließt die Protein-Lücke ohne großen Zubereitungsaufwand."], faqItems: [{ question: "Reicht Whey als einzige Proteinquelle?", answer: "Nein — Whey ergänzt eine abwechslungsreiche Ernährung, ersetzt sie nicht. Echte Lebensmittel zuerst." }, { question: "Wann ist der beste Einnahmezeitpunkt?", answer: "Innerhalb von 60 Minuten nach dem Training, wenn die Muskelproteinsynthese am höchsten ist." }, { question: "Wie lange reicht eine 1-kg-Packung?", answer: "Bei einer Portion täglich rund 33 Tage — genug für einen Monat." }] },
    { name: "Veganes Protein 3-Komplex", brand: "Terra", category: "fuel", pillar: "fuel", triggerTags: ["protein"], evidenceTier: 1, priceCents: 3490, blurb: "Erbse, Reis & Hanf", reason: "Pflanzliche Proteinquelle für dein tägliches Eiweißziel.", usageInstructions: "1 Portion (35 g) in Wasser oder Pflanzendrink." },
    { name: "Protein-Riegel 12er-Box", brand: "Pure Form", category: "fuel", pillar: "fuel", triggerTags: ["protein"], evidenceTier: 2, priceCents: 2490, blurb: "20 g Protein, unterwegs", reason: "Praktische Proteinquelle für Tage mit wenig Zeit.", usageInstructions: "1 Riegel als Snack zwischen den Mahlzeiten." },
    { name: "Kollagen-Peptide", brand: "Pure Form", category: "fuel", pillar: "fuel", pillarTags: ["fuel", "move"], triggerTags: ["protein", "soreness"], evidenceTier: 3, priceCents: 2990, blurb: "Geschmacksneutral", reason: "Ergänzt Protein und wird mit Bindegewebe in Verbindung gebracht.", usageInstructions: "10 g täglich in Kaffee oder Wasser, idealerweise vor Aktivität." },
    { name: "Prebiotic Fiber Blend", brand: "Terra", category: "fuel", pillar: "fuel", triggerTags: ["fiber", "gut_health"], evidenceTier: 2, priceCents: 2250, blurb: "Lösliche Ballaststoffe", reason: "Wenn Ballaststoffe knapp sind, ergänzt dieser Blend gezielt.", usageInstructions: "1 TL in Wasser, langsam einschleichen.", dosageLabel: "1 TL (5 g)" },
    { name: "Flohsamenschalen", brand: "Terra", category: "fuel", pillar: "fuel", triggerTags: ["fiber", "gut_health"], evidenceTier: 1, priceCents: 1290, blurb: "Reine Ballaststoffe", reason: "Einfache, gut belegte Ballaststoffquelle.", usageInstructions: "1 TL mit reichlich Wasser, langsam steigern.", safetyNotes: "Immer mit viel Flüssigkeit einnehmen.", dosageLabel: "1 TL (5 g)" },
    { name: "Elektrolyt-Komplex", brand: "Atmos", category: "fuel", pillar: "fuel", triggerTags: ["hydration"], evidenceTier: 2, priceCents: 1990, blurb: "Ohne Zucker", reason: "Unterstützt die Flüssigkeitsbalance an Trainingstagen.", usageInstructions: "1 Stick in 0,5 l Wasser an intensiven Tagen." },
    { name: "Trinkflasche 1 l mit Markierung", brand: "Atmos", category: "fuel", pillar: "fuel", triggerTags: ["hydration"], evidenceTier: 3, priceCents: 1490, blurb: "Tagesziel im Blick", reason: "Macht deine Trinkmenge sichtbar — simpler Nudge.", usageInstructions: "Zweimal täglich auffüllen und leeren." },
    { name: "Omega-3 Algenöl", brand: "Terra", category: "fuel", pillar: "fuel", pillarTags: ["fuel", "mind"], triggerTags: ["micro_supplement"], evidenceTier: 1, priceCents: 3290, blurb: "Vegan, EPA/DHA", reason: "Deckt eine häufige Lücke in der Fettsäureversorgung.", usageInstructions: "1 Portion täglich zu einer Mahlzeit.", dosageLabel: "500 mg EPA/DHA", takingTime: "Mittags", mechanism: ["EPA und DHA sind Bausteine von Zellmembranen im Gehirn und in Muskelzellen.", "Wirkt regulierend auf Entzündungsmarker — relevant für Erholung und kognitive Funktion.", "Algenöl liefert dieselben Fettsäuren wie Fischöl, ohne marine Rückstände."], faqItems: [{ question: "Warum Algenöl statt Fischöl?", answer: "Algen sind die ursprüngliche Quelle — Fisch akkumuliert diese Fettsäuren durch Algenfressen. Algenöl ist vegan, nachhaltiger und enthält keine Schwermetalle." }, { question: "Muss ich es kühlen?", answer: "Ja — nach dem Öffnen im Kühlschrank aufbewahren, um Oxidation zu vermeiden." }, { question: "Wann merke ich etwas?", answer: "Omega-3 reichert sich über 4–8 Wochen an. Effekte auf Entzündungsmarker sind oft erst nach 6+ Wochen messbar." }] },
    { name: "Vitamin D3 + K2 Tropfen", brand: "Vital Standard", category: "fuel", pillar: "fuel", triggerTags: ["micro_supplement"], evidenceTier: 1, priceCents: 1890, blurb: "Für die dunkle Jahreszeit", reason: "In Wintermonaten oft niedrig — einfache Ergänzung.", usageInstructions: "Tropfen laut Packung zu einer fetthaltigen Mahlzeit.", safetyNotes: "Dosierung nicht ohne Bedarf überschreiten.", dosageLabel: "2000 IE D3 + 200 µg K2", takingTime: "Morgens", mechanism: ["Vitamin D3 wird in der Leber und Niere zur aktiven Form umgewandelt und reguliert hunderte Gene.", "K2 (MK-7) sorgt dafür, dass Kalzium in Knochen eingebaut wird — nicht in Gefäßwände.", "Im Winter fehlt ausreichend UVB-Strahlung für die körpereigene Synthese."], faqItems: [{ question: "Brauche ich K2 dazu?", answer: "Ja — bei hohen D3-Dosen fördert K2 die korrekte Kalziumverwertung und reduziert potenziell nachteilige Einlagerung in Weichteilen." }, { question: "Wie messe ich meinen Status?", answer: "Ein einfacher 25-OH-Vitamin-D-Bluttest (Hausarzt oder Selbsttest) zeigt deinen tatsächlichen Spiegel." }, { question: "Wie lange sollte ich es nehmen?", answer: "Saisonal von Oktober bis April in mitteleuropäischen Breitengraden — im Sommer ggf. pausieren und Spiegel kontrollieren." }] },
    { name: "Mikronährstoff-Daily", brand: "Vital Standard", category: "fuel", pillar: "fuel", triggerTags: ["micro_supplement"], evidenceTier: 3, priceCents: 2790, blurb: "Basis-Multi", reason: "Grundabdeckung, wenn die Ernährung mal einseitig ist.", usageInstructions: "1 Kapsel täglich zum Frühstück.", dosageLabel: "1 Kapsel", takingTime: "Morgens" },
    { name: "Kreatin Monohydrat", brand: "Pure Form", category: "fuel", pillar: "fuel", pillarTags: ["fuel", "move"], triggerTags: ["micro_supplement", "load_balance"], evidenceTier: 1, priceCents: 1990, blurb: "5 g pro Portion", reason: "Eines der bestuntersuchten Supplemente für Trainingsleistung.", usageInstructions: "5 g täglich, Zeitpunkt egal.", dosageLabel: "5 g", takingTime: "Täglich", mechanism: ["Kreatin erhöht die Phosphokreatin-Speicher in Muskeln — Treibstoff für kurze, intensive Belastungen.", "Studien zeigen konsistent +5–15 % Kraftsteigerung über Wochen der Supplementierung.", "Neuere Forschung deutet auf kognitive Vorteile hin, besonders bei Schlafentzug."], faqItems: [{ question: "Brauche ich eine Ladephase?", answer: "Nein — 5 g täglich funktioniert genauso gut wie eine Ladephase; die Speicher sind nach 3–4 Wochen gesättigt." }, { question: "Nehme ich an Gewicht zu?", answer: "Typisch 0,5–2 kg in den ersten Wochen durch Wassereinlagerung im Muskelgewebe — kein Körperfett." }, { question: "Wann sollte ich es nehmen?", answer: "Der Zeitpunkt ist wissenschaftlich wenig relevant — wähle, was du täglich einhalten kannst." }] },
    { name: "Casein Nacht-Protein", brand: "Pure Form", category: "fuel", pillar: "fuel", pillarTags: ["fuel", "recover"], triggerTags: ["protein", "meal_timing"], evidenceTier: 2, priceCents: 3490, blurb: "Langsam verdaulich", reason: "Spätes Protein ohne schwere Mahlzeit vor dem Schlafen.", usageInstructions: "1 Portion 1–2 h vor dem Schlafen.", dosageLabel: "30 g", takingTime: "22:00 Uhr" },
    { name: "Haferflocken-Vorratspack", brand: "Terra", category: "fuel", pillar: "fuel", triggerTags: ["fiber", "calorie_consistency"], evidenceTier: 1, priceCents: 990, blurb: "Komplexe Kohlenhydrate", reason: "Günstige Basis für stabile Energie und Ballaststoffe.", usageInstructions: "60 g als Frühstück oder Pre-Workout." },
    { name: "Mahlzeiten-Box (5 Tage)", brand: "FoodLoop Kitchen", partner: "FoodLoop Kitchen", partnerId: "foodloop-kitchen", category: "fuel", pillar: "fuel", pillarTags: ["fuel"], triggerTags: ["calorie_consistency", "protein"], evidenceTier: 2, priceCents: 4990, blurb: "Vorgeplant & ausgewogen", reason: "Stabilisiert Kalorien und Protein, wenn der Alltag eng ist.", usageInstructions: "Eine Box pro Tag, frisch zubereiten.", requiresConsent: true },
    { name: "Grüntee-Sortiment", brand: "Atmos", category: "fuel", pillar: "fuel", pillarTags: ["fuel", "mind"], triggerTags: ["hydration", "focus"], evidenceTier: 3, priceCents: 1690, blurb: "Sanftes Koffein", reason: "Hydration mit mildem, gleichmäßigem Koffein.", usageInstructions: "1–2 Tassen am Vormittag." },

    // ---------------- MOVE ----------------
    { name: "Mini-Resistance-Bänder Set", brand: "Helix", category: "move", pillar: "move", triggerTags: ["activity", "mobility_balance"], evidenceTier: 2, priceCents: 1990, blurb: "3 Stärken", reason: "Senkt die Hürde für kurze Kräftigungseinheiten zuhause.", usageInstructions: "10 min Aktivierung vor dem Training." },
    { name: "Faszienrolle", brand: "Helix", category: "move", pillar: "move", pillarTags: ["move", "recover"], triggerTags: ["soreness", "mobility_balance"], evidenceTier: 3, priceCents: 2490, blurb: "Mittlere Härte", reason: "Kann Muskelkater und Beweglichkeit nach Belastung unterstützen.", usageInstructions: "5–10 min nach dem Training, langsam rollen." },
    { name: "Springseil Speed", brand: "Helix", category: "move", pillar: "move", triggerTags: ["activity"], evidenceTier: 2, priceCents: 1590, blurb: "Verstellbar", reason: "Schnelle Cardio-Einheit für mehr aktive Minuten.", usageInstructions: "3 × 3 min als Warm-up oder Finisher." },
    { name: "Mobility-Stick", brand: "Helix", category: "move", pillar: "move", triggerTags: ["mobility_balance"], evidenceTier: 3, priceCents: 1790, blurb: "Schulter & Hüfte", reason: "Hilft bei geführten Mobility-Drills.", usageInstructions: "8–10 min Mobility-Flow am Morgen." },
    { name: "Laufsocken 3er-Pack", brand: "Stride", category: "move", pillar: "move", triggerTags: ["activity", "goal_adherence"], evidenceTier: 4, priceCents: 2290, blurb: "Atmungsaktiv", reason: "Kleiner Komfort-Boost, der Bewegung angenehmer macht.", usageInstructions: "Bei Läufen und langen Walks tragen." },
    { name: "Kettlebell 12 kg", brand: "Helix", category: "move", pillar: "move", triggerTags: ["load_balance", "goal_adherence"], evidenceTier: 2, priceCents: 4490, blurb: "Vollkörper-Training", reason: "Effizientes Krafttraining mit nur einem Gerät.", usageInstructions: "2–3 Einheiten pro Woche, Technik zuerst.", safetyNotes: "Auf saubere Ausführung achten." },
    { name: "Yogamatte rutschfest", brand: "Atmos", category: "move", pillar: "move", pillarTags: ["move", "mind"], triggerTags: ["mobility_balance", "stress"], evidenceTier: 3, priceCents: 3290, blurb: "6 mm Dämpfung", reason: "Macht Mobility und Atemarbeit zuhause angenehm.", usageInstructions: "Für Mobility, Yoga und Atemübungen." },
    { name: "Massagepistole Kompakt", brand: "Helix", category: "move", pillar: "move", pillarTags: ["move", "recover"], triggerTags: ["soreness"], evidenceTier: 3, priceCents: 5990, blurb: "4 Aufsätze", reason: "Kann verspannte Muskulatur nach harten Einheiten lockern.", usageInstructions: "1–2 min pro Muskelgruppe, sanft." },
    { name: "Pre-Workout (koffeinfrei)", brand: "Pure Form", category: "move", pillar: "move", triggerTags: ["activity", "load_balance"], evidenceTier: 3, priceCents: 2890, blurb: "Citrullin & Beta-Alanin", reason: "Unterstützt das Training an müden Tagen ohne Koffein-Spätfolgen.", usageInstructions: "1 Portion 20 min vor dem Training." },
    { name: "Gewichtswesten-Set 5 kg", brand: "Helix", category: "move", pillar: "move", triggerTags: ["activity", "load_balance"], evidenceTier: 4, priceCents: 3990, blurb: "Für Walks & Bodyweight", reason: "Steigert die Intensität von Spaziergängen sanft.", usageInstructions: "Bei Walks und leichtem Krafttraining, langsam steigern.", safetyNotes: "Nicht bei Gelenkbeschwerden verwenden." },
    { name: "Kompressions-Waden", brand: "Stride", category: "move", pillar: "move", pillarTags: ["move", "recover"], triggerTags: ["soreness", "acwr"], evidenceTier: 4, priceCents: 2790, blurb: "Für lange Läufe", reason: "Wird mit angenehmerem Beingefühl nach Belastung in Verbindung gebracht.", usageInstructions: "Während oder nach langen Einheiten tragen." },
    { name: "Trainingsplan-Karten Kraft", brand: "FoodLoop", category: "move", pillar: "move", triggerTags: ["goal_adherence", "load_balance"], evidenceTier: 2, priceCents: 1490, blurb: "12 Workouts", reason: "Struktur erhöht die Zielerreichung im Training.", usageInstructions: "Eine Karte pro Einheit abarbeiten." },

    // ---------------- RECOVER ----------------
    { name: "Magnesium Glycinat", brand: "Vital Standard", category: "recover", pillar: "recover", pillarTags: ["recover", "mind"], triggerTags: ["sleep_efficiency", "hrv"], evidenceTier: 2, priceCents: 2490, blurb: "Gut verträglich", reason: "Wird mit abendlicher Entspannung in Verbindung gebracht.", usageInstructions: "1 Portion am Abend, 1 h vor dem Schlafen.", dosageLabel: "400 mg", takingTime: "21:30 Uhr", mechanism: ["Magnesium ist Cofaktor für über 300 enzymatische Reaktionen — darunter Muskelentspannung und Nervensignalübertragung.", "Glycinat-Form wird besonders gut aufgenommen und hat kaum den abführenden Effekt anderer Magnesium-Formen.", "Abendliches Magnesium wird mit ruhigerer Herzfrequenzvariabilität und entspannterem Einschlafen in Verbindung gebracht."], faqItems: [{ question: "Warum Glycinat statt Oxid?", answer: "Magnesiumoxid hat eine schlechte Bioverfügbarkeit von ~4 %. Glycinat erreicht 40–60 % — du nimmst also mehr auf, bei weniger GI-Beschwerden." }, { question: "Wie lange, bis ich etwas merke?", answer: "Manche bemerken nach 1–2 Wochen ruhigere Nächte. Für stabile Gewebespiegel sind 4–8 Wochen sinnvoll." }, { question: "Kann ich es auch morgens nehmen?", answer: "Ja — aber der entspannende Effekt ist abends besonders nützlich. Trenne es vom Kaffee, der die Aufnahme leicht hemmt." }] },
    { name: "Schlafmaske Konturschnitt", brand: "Nocturne", category: "recover", pillar: "recover", triggerTags: ["sleep_efficiency", "sleep_duration"], evidenceTier: 2, priceCents: 1990, blurb: "Komplett dunkel", reason: "Dunkelheit ist einer der stärksten Schlaf-Hebel.", usageInstructions: "Jede Nacht tragen." },
    { name: "Ohrstöpsel wiederverwendbar", brand: "Nocturne", category: "recover", pillar: "recover", triggerTags: ["sleep_efficiency"], evidenceTier: 2, priceCents: 1690, blurb: "Sanfte Dämpfung", reason: "Reduziert Lärm, der die Schlafeffizienz stört.", usageInstructions: "Bei Lärm in der Nacht tragen." },
    { name: "Sleep Routine Kit", brand: "Nocturne", category: "recover", pillar: "recover", triggerTags: ["sleep_duration", "sleep_consistency"], evidenceTier: 3, priceCents: 4900, blurb: "Maske, Tee & Guide", reason: "Bündelt mehrere Schlaf-Hebel in einer Abendroutine.", usageInstructions: "Abendroutine 30 min vor dem Schlafen." },
    { name: "Verdunkelungsvorhang", brand: "Nocturne", category: "recover", pillar: "recover", triggerTags: ["sleep_efficiency", "sleep_duration"], evidenceTier: 2, priceCents: 3990, blurb: "Thermo & blickdicht", reason: "Hält das Schlafzimmer dunkel und kühl.", usageInstructions: "Am Schlafzimmerfenster anbringen." },
    { name: "Kräutertee Gute Nacht", brand: "Atmos", category: "recover", pillar: "recover", pillarTags: ["recover", "mind"], triggerTags: ["sleep_duration", "stress"], evidenceTier: 3, priceCents: 1290, blurb: "Koffeinfrei", reason: "Ritualisiert das Herunterfahren am Abend.", usageInstructions: "1 Tasse 1 h vor dem Schlafen." },
    { name: "Glycin Pulver", brand: "Vital Standard", category: "recover", pillar: "recover", triggerTags: ["sleep_efficiency", "hrv"], evidenceTier: 3, priceCents: 2190, blurb: "Geschmacksneutral", reason: "Aufkommende Evidenz für Schlafqualität.", usageInstructions: "3 g in Wasser vor dem Schlafen.", dosageLabel: "3 g", takingTime: "22:00 Uhr", mechanism: ["Glycin senkt die Körperkerntemperatur durch Förderung der peripheren Durchblutung — ein natürlicher Schlafauslöser.", "Hemmt exzitatorische Neurotransmitter im Hirnstamm, was zu ruhigerem REM-Schlaf beitragen kann.", "Wird gut verträglich in Studien auch bei Menschen mit Schlafproblemen eingesetzt."], faqItems: [{ question: "Ist Glycin sicher?", answer: "Ja — Glycin ist eine körpereigene Aminosäure und gilt bei den üblichen Dosen (3–5 g) als sehr gut verträglich." }, { question: "Macht es am nächsten Tag schläfrig?", answer: "Nein — in Studien wurde keine Restmüdigkeit berichtet. Manche beschreiben das Gegenteil: mehr Frische am Morgen." }, { question: "Kann ich es mit Magnesium kombinieren?", answer: "Ja — Glycin und Magnesium haben unterschiedliche Wirkmechanismen und ergänzen sich gut." }] },
    { name: "L-Theanin Kapseln", brand: "Vital Standard", category: "recover", pillar: "recover", pillarTags: ["recover", "mind"], triggerTags: ["hrv", "stress"], evidenceTier: 3, priceCents: 2390, blurb: "Ruhig & wach", reason: "Wird mit ruhiger Entspannung ohne Müdigkeit verbunden.", usageInstructions: "1 Kapsel am Abend oder bei Stress.", dosageLabel: "200 mg", takingTime: "21:00 Uhr", mechanism: ["L-Theanin ist eine Aminosäure aus Grüntee, die Alpha-Wellen im EEG fördert — entspannter Wachzustand, keine Sedierung.", "Moduliert exzitatorische Glutamat-Rezeptoren und erhöht GABA, was Stress dämpft.", "In Kombination mit Koffein zeigt es den Synergieeffekt: fokussiert ohne Nervosität."], faqItems: [{ question: "Macht L-Theanin schläfrig?", answer: "Nicht direkt — es fördert Entspannung ohne zu sedieren. Viele nehmen es tagsüber ohne Beeinträchtigung der Wachheit." }, { question: "Kann ich es mit Koffein kombinieren?", answer: "Ja — 100–200 mg L-Theanin + Koffein ist eine gut untersuchte Kombination für fokussierte Energie ohne Jitter." }, { question: "Wie schnell wirkt es?", answer: "Meist innerhalb von 30–60 Minuten spürbar — kürzere Anflutzeit als viele andere Supplemente." }] },
    { name: "Kühlendes Kissen-Topper", brand: "Nocturne", category: "recover", pillar: "recover", triggerTags: ["sleep_efficiency"], evidenceTier: 4, priceCents: 4490, blurb: "Temperaturausgleich", reason: "Eine kühlere Schlafumgebung kann die Effizienz unterstützen.", usageInstructions: "Auf dem Kopfkissen verwenden." },
    { name: "Lichtwecker Sonnenaufgang", brand: "Atmos", category: "recover", pillar: "recover", pillarTags: ["recover", "mind"], triggerTags: ["sleep_consistency", "mood"], evidenceTier: 3, priceCents: 5490, blurb: "Sanftes Aufwachen", reason: "Unterstützt einen konstanten Aufwach-Rhythmus.", usageInstructions: "Feste Weckzeit einstellen, jeden Tag gleich." },
    { name: "Magnesium-Badesalz", brand: "Atmos", category: "recover", pillar: "recover", pillarTags: ["recover", "move"], triggerTags: ["soreness", "sleep_efficiency"], evidenceTier: 4, priceCents: 1790, blurb: "Entspannendes Ritual", reason: "Warmes Bad als Abend-Ritual zum Herunterfahren.", usageInstructions: "1 Handvoll ins warme Bad, abends." },
    { name: "Recovery-Sandalen", brand: "Stride", category: "recover", pillar: "recover", pillarTags: ["recover", "move"], triggerTags: ["soreness"], evidenceTier: 4, priceCents: 3490, blurb: "Dämpfende Sohle", reason: "Komfort für die Füße an langen Steh- und Trainingstagen.", usageInstructions: "Nach dem Training und zuhause tragen." },

    // ---------------- MIND ----------------
    { name: "Meditation Premium (Jahr)", brand: "FoodLoop", category: "mind", pillar: "mind", triggerTags: ["mind_adherence", "stress"], evidenceTier: 1, priceCents: 5990, blurb: "Geführte Programme", reason: "Geführte Praxis erhöht die Regelmäßigkeit deutlich.", usageInstructions: "10 min täglich, am besten morgens." },
    { name: "Atem-Trainer", brand: "Atmos", category: "mind", pillar: "mind", pillarTags: ["mind", "recover"], triggerTags: ["hrv_stress", "stress"], evidenceTier: 3, priceCents: 2990, blurb: "Visuelles Tempo", reason: "Hilft, das Ausatmen zu verlangsamen und Stress zu senken.", usageInstructions: "5 min langsames Atmen, 1–2× täglich." },
    { name: "Journal Tagesfokus", brand: "FoodLoop", category: "mind", pillar: "mind", triggerTags: ["focus", "mood"], evidenceTier: 2, priceCents: 1990, blurb: "Geführte Seiten", reason: "Strukturierte Reflexion unterstützt Stimmung und Fokus.", usageInstructions: "Morgens 3 Zeilen, abends 3 Zeilen." },
    { name: "Tageslichtlampe 10.000 Lux", brand: "Atmos", category: "mind", pillar: "mind", pillarTags: ["mind", "recover"], triggerTags: ["mood", "sleep_consistency"], evidenceTier: 1, priceCents: 5990, blurb: "Morgenlicht", reason: "Morgenlicht ist ein starker, gut belegter Stimmungs-Hebel.", usageInstructions: "20 min am Morgen, in Blickrichtung." },
    { name: "Fokus-Playlist (Jahr)", brand: "Atmos", category: "mind", pillar: "mind", triggerTags: ["focus"], evidenceTier: 4, priceCents: 1990, blurb: "Konzentrations-Sound", reason: "Gleichmäßiger Klang kann Fokusblöcke unterstützen.", usageInstructions: "Während Deep-Work-Blöcken hören." },
    { name: "Achtsamkeits-Kartenset", brand: "FoodLoop", category: "mind", pillar: "mind", triggerTags: ["stress", "mind_adherence"], evidenceTier: 3, priceCents: 1690, blurb: "52 Impulse", reason: "Kleine tägliche Achtsamkeits-Anker.", usageInstructions: "Eine Karte pro Tag ziehen und umsetzen." },
    { name: "Adaptogen-Tee Ruhe", brand: "Terra", category: "mind", pillar: "mind", pillarTags: ["mind", "recover"], triggerTags: ["stress", "hrv_stress"], evidenceTier: 4, priceCents: 1790, blurb: "Koffeinfrei", reason: "Aufkommende Evidenz, vor allem als beruhigendes Ritual.", usageInstructions: "1 Tasse am Nachmittag oder Abend." },
    { name: "Blaulichtfilter-Brille", brand: "Nocturne", category: "mind", pillar: "mind", pillarTags: ["mind", "recover"], triggerTags: ["focus", "sleep_efficiency"], evidenceTier: 4, priceCents: 3290, blurb: "Für Abend-Bildschirme", reason: "Kann Bildschirmzeit am Abend angenehmer machen.", usageInstructions: "2 h vor dem Schlafen tragen." },
    { name: "Fokus-Timer (Würfel)", brand: "Helix", category: "mind", pillar: "mind", triggerTags: ["focus"], evidenceTier: 3, priceCents: 2490, blurb: "Pomodoro physisch", reason: "Macht Fokusblöcke greifbar und ablenkungsärmer.", usageInstructions: "25 min Fokus, 5 min Pause." },
    { name: "Gewichtsdecke 7 kg", brand: "Nocturne", category: "mind", pillar: "mind", pillarTags: ["mind", "recover"], triggerTags: ["stress", "sleep_efficiency"], evidenceTier: 3, priceCents: 6990, blurb: "Beruhigender Druck", reason: "Wird mit ruhigerem Einschlafen in Verbindung gebracht.", usageInstructions: "Abends auf der Couch oder im Bett." },

    // ---------------- PROGRAMS ----------------
    { name: "8-Wochen Schlaf-Programm", brand: "FoodLoop", category: "programs", pillar: "recover", pillarTags: ["recover", "mind"], triggerTags: ["sleep_duration", "sleep_consistency"], evidenceTier: 2, priceCents: 3900, blurb: "Geführter Kurs", reason: "Strukturierter Plan, der Schlaf-Hebel Schritt für Schritt aufbaut.", usageInstructions: "Eine Lektion pro Woche, täglich kurze Aufgaben." },
    { name: "Protein-Meisterkurs", brand: "FoodLoop", category: "programs", pillar: "fuel", triggerTags: ["protein", "calorie_consistency"], evidenceTier: 2, priceCents: 2900, blurb: "Praktische Rezepte", reason: "Lernen, das Proteinziel ohne Pulver zu erreichen.", usageInstructions: "Wöchentliche Module plus Einkaufslisten." },
    { name: "Lauf-Einstieg 6 Wochen", brand: "Stride", partner: "Stride Run Club", partnerId: "p4", category: "programs", pillar: "move", triggerTags: ["activity", "goal_adherence"], evidenceTier: 1, priceCents: 3490, blurb: "Couch-to-5k", reason: "Progressiver Plan steigert Aktivität sicher.", usageInstructions: "Drei geführte Läufe pro Woche.", requiresConsent: true },
    { name: "Stress-Resilienz Kurs", brand: "FoodLoop", category: "programs", pillar: "mind", pillarTags: ["mind", "recover"], triggerTags: ["stress", "hrv_stress"], evidenceTier: 2, priceCents: 3200, blurb: "Atem & Routinen", reason: "Baut praktische Stress-Werkzeuge über 4 Wochen auf.", usageInstructions: "Tägliche 10-min-Übung, wöchentliche Lektion." },
    { name: "Mobility-Reset 4 Wochen", brand: "Helix", category: "programs", pillar: "move", pillarTags: ["move", "recover"], triggerTags: ["mobility_balance", "soreness"], evidenceTier: 2, priceCents: 2700, blurb: "Tägliche Flows", reason: "Kurze tägliche Mobility-Routine mit Progression.", usageInstructions: "10 min Mobility pro Tag, geführt." },
    { name: "Coaching-Call (60 min)", brand: "FoodLoop", partner: "FoodLoop Coaches", partnerId: "foodloop-coaches", category: "programs", pillar: "mind", pillarTags: ["recover", "move", "fuel", "mind"], triggerTags: ["mind_adherence", "goal_adherence"], evidenceTier: 3, priceCents: 7900, blurb: "1:1 mit Coach", reason: "Persönliche Begleitung für deine schwächste Säule.", usageInstructions: "Einmaliger Termin nach Vereinbarung.", requiresConsent: true },

    // ---------------- HARDWARE (placeholders) ----------------
    { name: "Bluttest Basis", brand: "Helix Labs", category: "hardware", pillar: "fuel", pillarTags: ["fuel", "recover"], triggerTags: ["micro_supplement"], evidenceTier: 1, priceCents: 8900, blurb: "Kommt später", reason: "Optionale Standortbestimmung für mehr Score-Präzision.", usageInstructions: "Wird in einer späteren Version verfügbar.", placeholder: true },
    { name: "CGM Glukose-Sensor", brand: "Helix Labs", category: "hardware", pillar: "fuel", triggerTags: ["calorie_consistency", "meal_timing"], evidenceTier: 2, priceCents: 12900, blurb: "Kommt später", reason: "Kontinuierliche Glukosedaten für präziseres Fuel-Tuning.", usageInstructions: "Wird in einer späteren Version verfügbar.", placeholder: true },
    { name: "Schlaf-Tracker Ring", brand: "Helix Labs", category: "hardware", pillar: "recover", triggerTags: ["sleep_duration", "hrv"], evidenceTier: 2, priceCents: 29900, blurb: "Kommt später", reason: "Genauere Schlaf- und HRV-Daten für den Recover-Score.", usageInstructions: "Wird in einer späteren Version verfügbar.", placeholder: true },
    { name: "EKG-Brustgurt", brand: "Helix Labs", category: "hardware", pillar: "move", pillarTags: ["move", "recover"], triggerTags: ["load_balance", "resting_hr"], evidenceTier: 1, priceCents: 9900, blurb: "Kommt später", reason: "Präzise Herzfrequenz für Zonen- und Belastungssteuerung.", usageInstructions: "Wird in einer späteren Version verfügbar.", placeholder: true },
    { name: "Smarte Körperwaage", brand: "Helix Labs", category: "hardware", pillar: "fuel", triggerTags: ["calorie_consistency"], evidenceTier: 3, priceCents: 6900, blurb: "Kommt später", reason: "Trend-Daten zur Körperzusammensetzung.", usageInstructions: "Wird in einer späteren Version verfügbar.", placeholder: true },
    { name: "HRV-Brustsensor", brand: "Helix Labs", category: "hardware", pillar: "recover", pillarTags: ["recover", "mind"], triggerTags: ["hrv", "hrv_stress"], evidenceTier: 1, priceCents: 8900, blurb: "Kommt später", reason: "Morgendliche HRV-Messung für genauere Erholung.", usageInstructions: "Wird in einer späteren Version verfügbar.", placeholder: true },
  ];

  return seeds.map((s, i) => {
    const trigger = s.triggerTags[0];
    return {
      id: `prod${i + 1}`,
      name: s.name,
      brand: s.brand,
      partner: s.partner,
      category: s.category,
      pillar: s.pillar,
      pillarTags: s.pillarTags ?? [s.pillar],
      triggerTags: s.triggerTags,
      evidenceTier: s.evidenceTier,
      priceCents: s.priceCents,
      blurb: s.blurb,
      reason: s.reason,
      medicalClaimFree: true,
      requiresConsent: s.requiresConsent ?? false,
      freeAlternative: s.freeAlternative ?? FREE_ALT[trigger] ?? PILLAR_FREE_FALLBACK[s.pillar],
      usageInstructions: s.usageInstructions,
      observe: s.observe ?? OBSERVE[trigger] ?? `Deinen ${s.pillar}-Score über die nächste Woche.`,
      safetyNotes: s.safetyNotes,
      affiliateUrl: undefined,
      active: !s.placeholder,
      placeholder: s.placeholder ?? false,
      tierAccess: s.tierAccess ?? "free",
      refillAfterDays: s.refillAfterDays,
      suitableFor: s.suitableFor,
      notSuitableFor: s.notSuitableFor,
      ingredients: s.ingredients,
      warningText: s.warningText,
      qualityScore: s.qualityScore,
      demoRating: s.demoRating,
      subscriptionAvailable: s.subscriptionAvailable,
      dosageLabel: s.dosageLabel,
      takingTime: s.takingTime,
      mechanism: s.mechanism,
      faqItems: s.faqItems,
      partnerId: s.partnerId,
    } satisfies Product;
  });
}

export const demoProducts: Product[] = buildProducts();

// ---------- shop bundles ----------
// Five curated bundles with a price advantage vs buying items individually.
export const shopBundles: ShopBundle[] = [
  {
    id: "bundle-runner-recovery",
    name: "Runner Recovery Bundle",
    description: "Alles für schnellere Erholung nach langen Läufen: Muskelkater reduzieren, Schlaf verbessern, Hydration optimieren.",
    targetAudience: "Läufer & Ausdauersportler",
    pillars: ["recover", "move"],
    productIds: ["prod5", "prod2", "prod8", "prod13", "prod22"], // Fiber, Vegan Protein, Magnesium, Kompressions-Waden, Faszienrolle
    originalPriceCents: 12450,
    bundlePriceCents: 9990,
    highlight: "−20 % auf 5 Produkte",
    tierAccess: "free",
  },
  {
    id: "bundle-sleep-support",
    name: "Sleep Support Bundle",
    description: "Dein Schlaf-Stack: Abendroutine, Dunkelheit, Entspannung und das richtige Mikronährstoff-Fundament.",
    targetAudience: "Menschen mit Schlafproblemen",
    pillars: ["recover", "mind"],
    productIds: ["prod17", "prod18", "prod19", "prod20", "prod25"], // Magnesium, Schlafmaske, Ohrstöpsel, Sleep Kit, Kräutertee
    originalPriceCents: 10360,
    bundlePriceCents: 7990,
    highlight: "−23 % · Top-Seller",
    tierAccess: "free",
  },
  {
    id: "bundle-longevity-starter",
    name: "Longevity Starter Bundle",
    description: "Biomarker-informiertes Supplement-Fundament für langfristige Gesundheit: Omega-3, D3+K2, Kreatin und Mikronährstoffe.",
    targetAudience: "Longevity-Enthusiasten",
    pillars: ["fuel", "recover", "mind"],
    productIds: ["prod9", "prod10", "prod12", "prod11", "prod27"], // Omega-3, D3+K2, Kreatin, Mikro-Daily, Glycin
    originalPriceCents: 11360,
    bundlePriceCents: 8990,
    highlight: "Exklusiv · Longevity",
    tierAccess: "longevity",
  },
  {
    id: "bundle-gym-performance",
    name: "Gym Performance Bundle",
    description: "Maximale Trainingsleistung: Pre-Workout, Kreatin, Protein, Elektrolyte und Faszienarbeit.",
    targetAudience: "Kraftsportler & Fitness-Enthusiasten",
    pillars: ["move", "fuel"],
    productIds: ["prod1", "prod12", "prod7", "prod29", "prod22"], // Whey, Kreatin, Elektrolyte, Pre-Workout, Faszienrolle
    originalPriceCents: 14860,
    bundlePriceCents: 11990,
    highlight: "−19 % · Bestseller",
    tierAccess: "athlete",
  },
  {
    id: "bundle-mind-reset",
    name: "Mind Reset Bundle",
    description: "Fokus, Stressresistenz und mentale Klarheit: Tageslicht, Journal, Atem-Trainer, L-Theanin und Meditation.",
    targetAudience: "Wissensarbeiter & Gestresste",
    pillars: ["mind", "recover"],
    productIds: ["prod37", "prod36", "prod35", "prod28", "prod24"], // Tageslichtlampe, Journal, Meditation, L-Theanin, Kräutertee
    originalPriceCents: 17650,
    bundlePriceCents: 13990,
    highlight: "−21 % · Mind-Fokus",
    tierAccess: "free",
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
  { id: "H", title: "Prävention & Erstattung", purpose: "Teilen mit Kasse/Versicherung — nur nach Opt-in", enabled: false },
  { id: "I", title: "Push-Erinnerungen", purpose: "Tagesplan, Check-in & Coach als Push", enabled: false },
  { id: "J", title: "KI-Verarbeitung", purpose: "Coach-Antworten von einer KI generieren (pseudonymisiert)", enabled: true },
  { id: "K", title: "Shop-Personalisierung", purpose: "Gesundheitsdaten für personalisierte Produktempfehlungen nutzen", enabled: false },
  { id: "L", title: "Digitaler Zwilling", purpose: "Körpermodell, pillarübergreifende Muster & Szenarien — nur auf deinem Gerät verarbeitet", enabled: true },
  { id: "M", title: "Klinische Daten", purpose: "CGM-Glukose, Laborwerte & EKG — nur für dich sichtbar, nie geteilt", enabled: false },
  { id: "N", title: "FoodLoop E-Mails", purpose: "Transaktionale E-Mails: Bericht, Zahlungshinweise, Willkommen", enabled: true },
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

// ---------- Connect feed (privacy-first social layer) ----------
// A deterministic seed mixing partner posts (bookable → existing booking flow)
// with opt-in user/community achievement posts (relative progress only — never
// absolute health values, never follower/like counts). Newest first.
export const demoFeedPosts: FeedPost[] = [
  {
    id: "fp1",
    kind: "partner",
    author: "Flow Mobility Studio",
    initial: "F",
    pillar: "recover",
    category: "Recovery",
    intensity: "recovery",
    timeAgo: "vor 20 Min",
    text: "Heute Abend: Mobility Flow für aktive Erholung. Kleine Gruppe, individuelle Korrektur — ideal an Tagen mit niedriger Recovery.",
    metric: "Noch 3 Plätze frei · 19:30",
    partnerId: "p2",
    sessionId: "p2s1",
  },
  {
    id: "fp2",
    kind: "achievement",
    author: "Lea M.",
    initial: "L",
    pillar: "move",
    intensity: "easy",
    timeAgo: "vor 1 Std",
    text: "Zone-2-Block beendet — Belastung sauber im grünen Bereich gehalten. Fünf Tage in Folge dran geblieben.",
    metric: "Move-Streak: 5 Tage",
  },
  {
    id: "fp3",
    kind: "partner",
    author: "Isar Recovery Lab",
    initial: "I",
    pillar: "recover",
    category: "Recovery",
    intensity: "recovery",
    timeAgo: "vor 2 Std",
    text: "Contrast & Breath heute um 17:30 — Wechsel aus Wärme/Kälte plus Atemarbeit, HRV-fördernd nach intensiven Tagen.",
    metric: "Noch 2 Plätze frei · 17:30",
    partnerId: "p3",
    sessionId: "p3s1",
  },
  {
    id: "fp4",
    kind: "achievement",
    author: "Sven R.",
    initial: "S",
    pillar: "mind",
    intensity: "recovery",
    timeAgo: "vor 3 Std",
    text: "Atemprotokoll vor dem Deep-Work-Block hat den Fokus spürbar verbessert. Mache das jetzt jeden Morgen.",
    metric: "Mind +5 % vs. letzte Woche",
  },
  {
    id: "fp5",
    kind: "partner",
    author: "München Run Club",
    initial: "M",
    pillar: "move",
    category: "Laufen",
    intensity: "easy",
    timeAgo: "vor 4 Std",
    text: "Easy Run 6 km an der Isar heute um 18:00 — Plausch-Pace, alle Levels willkommen. Treffpunkt Praterinsel.",
    metric: "Gratis · 18:00 · 12 Plätze",
    partnerId: "p4",
    sessionId: "p4s1",
  },
  {
    id: "fp6",
    kind: "achievement",
    author: "Mara T.",
    initial: "M",
    pillar: "fuel",
    intensity: "easy",
    timeAgo: "vor 6 Std",
    text: "Protein konstant über Ziel an Trainingstagen. Meal-Prep am Sonntag macht den ganzen Unterschied.",
    metric: "Fuel-Konstanz: 90 %",
  },
  {
    id: "fp7",
    kind: "achievement",
    author: "Jonas K.",
    initial: "J",
    pillar: "recover",
    intensity: "recovery",
    timeAgo: "vor 9 Std",
    text: "Drei Nächte am Stück über meiner Schlaf-Baseline. Abendroutine zahlt sich aus — Bildschirm aus ab 22 Uhr.",
    metric: "Recover +8 % diese Woche",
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

// ---------- Standardmahlzeiten demo seeds ----------
// Three pre-filled reusable meal templates so the Fuel-Track section is alive
// on first launch. Totals are the exact sum of the ingredients (deterministic,
// no randomness). createdAt is a fixed timestamp so reseeds are stable.
export const demoStandardMeals: StandardMeal[] = [
  {
    id: "sm-breakfast",
    name: "Mein Frühstück",
    ingredients: [
      { id: "sm-b1", name: "Skyr natur (300 g)", kcal: 190, protein: 33, carbs: 12, fat: 1, fiber: 0 },
      { id: "sm-b2", name: "Haferflocken (40 g)", kcal: 150, protein: 5, carbs: 24, fat: 3, fiber: 4 },
      { id: "sm-b3", name: "Blaubeeren (100 g)", kcal: 60, protein: 1, carbs: 12, fat: 0, fiber: 2 },
      { id: "sm-b4", name: "Walnüsse (15 g)", kcal: 100, protein: 2, carbs: 2, fat: 10, fiber: 1 },
    ],
    estimatedKcal: 500,
    estimatedProtein: 41,
    estimatedCarbs: 50,
    estimatedFat: 14,
    estimatedFiber: 7,
    precision: "exact",
    createdAt: 1750000000000,
  },
  {
    id: "sm-postworkout",
    name: "Post-Workout Bowl",
    ingredients: [
      { id: "sm-p1", name: "Hähnchenbrust (150 g)", kcal: 165, protein: 35, carbs: 0, fat: 4, fiber: 0 },
      { id: "sm-p2", name: "Basmatireis, gekocht (180 g)", kcal: 230, protein: 5, carbs: 50, fat: 1, fiber: 1 },
      { id: "sm-p3", name: "Brokkoli (150 g)", kcal: 50, protein: 4, carbs: 7, fat: 1, fiber: 4 },
      { id: "sm-p4", name: "Olivenöl (10 g)", kcal: 90, protein: 0, carbs: 0, fat: 10, fiber: 0 },
    ],
    estimatedKcal: 535,
    estimatedProtein: 44,
    estimatedCarbs: 57,
    estimatedFat: 16,
    estimatedFiber: 5,
    precision: "exact",
    createdAt: 1750000100000,
  },
  {
    id: "sm-snack",
    name: "Abend-Snack",
    ingredients: [
      { id: "sm-s1", name: "Magerquark (200 g)", kcal: 140, protein: 24, carbs: 8, fat: 1, fiber: 0 },
      { id: "sm-s2", name: "Honig (10 g)", kcal: 30, protein: 0, carbs: 8, fat: 0, fiber: 0 },
      { id: "sm-s3", name: "Mandeln (20 g)", kcal: 120, protein: 4, carbs: 2, fat: 10, fiber: 2 },
    ],
    estimatedKcal: 290,
    estimatedProtein: 28,
    estimatedCarbs: 18,
    estimatedFat: 11,
    estimatedFiber: 2,
    precision: "rough",
    createdAt: 1750000200000,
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

// ---------- prevention hub (Prävention / Versicherung) ----------
// Deterministic demo catalog. Subsidies are illustrative (demo only) — no real
// insurer/employer APIs and no reimbursement processing. Every offer is framed
// medizin-sicher (claim-free) and nothing is shared without an explicit opt-in.
export const demoPreventionOffers: PreventionOffer[] = [
  {
    id: "pv-kurs-sleep",
    title: "Schlaf- & Erholungskurs",
    provider: "AOK · Präventionskurs §20 SGB V",
    category: "kurs",
    pillar: "recover",
    pillarTags: ["recover", "mind"],
    triggerTags: ["sleep_duration", "hrv", "subjective_recovery"],
    summary:
      "8-wöchiger zertifizierter Kurs zu Schlafhygiene und Erholung, vor Ort oder online.",
    payoff: "Stärkt deine Recover-Routine (Schlaf & Erholung).",
    subsidyCents: 12000,
    subsidyLabel: "bis zu 100 % erstattet (2 Kurse/Jahr)",
    requiresConsent: false,
    evidenceNote:
      "Zertifizierter §20-Präventionskurs. Allgemeine Wellness-Maßnahme, keine Heilbehandlung.",
    actionLabel: "Kurs anfragen",
  },
  {
    id: "pv-erstattung-yoga",
    title: "Yoga & Stressreduktion (8 Einheiten)",
    provider: "Techniker Krankenkasse · erstattungsfähig",
    category: "erstattung",
    pillar: "mind",
    pillarTags: ["mind", "recover"],
    triggerTags: ["stress", "mood", "focus"],
    summary:
      "Anerkannter Entspannungskurs; Beleg einreichen und Erstattung erhalten.",
    payoff: "Zahlt auf deinen Mind-Score ein (Stress & Fokus).",
    subsidyCents: 8000,
    subsidyLabel: "bis zu 80 % erstattet",
    requiresConsent: true,
    evidenceNote:
      "Allgemeine Stressreduktion. Ersetzt keine Therapie bei anhaltenden Beschwerden.",
    actionLabel: "Erstattung beantragen",
  },
  {
    id: "pv-kasse-bewegung",
    title: "Bewegungsprogramm Rücken & Ausdauer",
    provider: "Barmer · Krankenkassenprogramm",
    category: "kasse",
    pillar: "move",
    pillarTags: ["move"],
    triggerTags: ["activity", "goal_adherence", "load_balance"],
    summary:
      "Begleitetes 12-Wochen-Programm mit Check-ins, Übungsplan und Fortschritt.",
    payoff: "Unterstützt deinen Move-Score (Aktivität & Belastung).",
    subsidyCents: 0,
    subsidyLabel: "kostenfrei im Tarif enthalten",
    requiresConsent: true,
    evidenceNote:
      "Allgemeines Bewegungsangebot. Bei Schmerzen oder Vorerkrankungen ärztlich abklären.",
    actionLabel: "Programm aktivieren",
  },
  {
    id: "pv-corporate-bgm",
    title: "BGM-Budget deines Arbeitgebers",
    provider: "Helix Labs GmbH · Corporate Benefit",
    category: "corporate",
    pillar: "move",
    pillarTags: ["move", "recover", "mind"],
    triggerTags: ["activity", "stress", "goal_adherence"],
    summary:
      "Jährliches Gesundheitsbudget für Kurse, Studios und Recovery — frei einsetzbar.",
    payoff: "Flexibel für Move, Recover oder Mind einsetzbar.",
    subsidyCents: 30000,
    subsidyLabel: "300 € Budget/Jahr",
    requiresConsent: true,
    evidenceNote:
      "Arbeitgeber sieht nur aggregierte, anonymisierte Werte (n≥10) — niemals deine Einzeldaten.",
    actionLabel: "Budget einlösen",
  },
  {
    id: "pv-versicherung-zusatz",
    title: "Zusatzversicherung Vorsorge Plus",
    provider: "Allianz · Zusatzversicherung",
    category: "versicherung",
    pillar: "recover",
    pillarTags: ["recover", "fuel", "mind"],
    triggerTags: ["subjective_recovery", "micro_supplement"],
    summary:
      "Ergänzt Vorsorgeuntersuchungen, Check-ups und Gesundheitsleistungen.",
    payoff: "Breite Absicherung für Vorsorge & Check-ups.",
    subsidyCents: 0,
    subsidyLabel: "Beitrag ab 12 €/Monat (Demo)",
    requiresConsent: true,
    evidenceNote:
      "Versicherungsangebot, keine Gesundheitsempfehlung. Konditionen sind beispielhaft.",
    actionLabel: "Angebot anfordern",
  },
  {
    id: "pv-vorsorge-checkup",
    title: "Gesundheits-Check-up 35+",
    provider: "Hausärztliche Versorgung · Vorsorge",
    category: "vorsorge",
    pillar: "fuel",
    pillarTags: ["fuel", "recover"],
    triggerTags: ["micro_supplement", "calorie_consistency"],
    summary:
      "Regelmäßiger Vorsorge-Check (Blut, Blutdruck, Stoffwechsel) — alle 3 Jahre erstattet.",
    payoff: "Vorsorge-Reminder rund um Stoffwechsel & Ernährung.",
    subsidyCents: 0,
    subsidyLabel: "Kassenleistung",
    requiresConsent: false,
    evidenceNote:
      "Reiner Termin-Reminder. Befunde und Beratung erfolgen ausschließlich ärztlich.",
    actionLabel: "Erinnerung setzen",
    reminderCadence: "alle 3 Jahre",
  },
  {
    id: "pv-bonus-programm",
    title: "Bonusprogramm Aktiv",
    provider: "DAK · Bonusprogramm",
    category: "bonus",
    pillar: "move",
    pillarTags: ["move", "fuel", "recover"],
    triggerTags: ["activity", "goal_adherence"],
    summary:
      "Sammle Punkte für gesunde Aktivitäten und Vorsorge; jährliche Prämienauszahlung.",
    payoff: "Belohnt konsequente Move- & Vorsorge-Routinen.",
    subsidyCents: 15000,
    subsidyLabel: "bis zu 150 € Prämie/Jahr",
    requiresConsent: true,
    evidenceNote:
      "Bonusabrechnung nutzt nur die von dir freigegebenen Nachweise — nichts darüber hinaus.",
    actionLabel: "Punkte aktivieren",
  },
  {
    id: "pv-kurs-ernaehrung",
    title: "Ernährungskurs Ausgewogen",
    provider: "AOK · Präventionskurs §20 SGB V",
    category: "kurs",
    pillar: "fuel",
    pillarTags: ["fuel"],
    triggerTags: ["protein", "fiber", "micro_supplement"],
    summary:
      "Zertifizierter Kurs zu ausgewogener Ernährung und Alltagsumsetzung.",
    payoff: "Stärkt deinen Fuel-Score (Protein & Ballaststoffe).",
    subsidyCents: 10000,
    subsidyLabel: "bis zu 100 % erstattet",
    requiresConsent: false,
    evidenceNote:
      "Allgemeine Ernährungsbildung, keine Diät- oder Heilversprechen.",
    actionLabel: "Kurs anfragen",
  },
];

// =============================================================
// CONNECT SOCIAL HEALTH NETWORK — deterministic demo data
// Seeded with mulberry32 + hashStr for stable, reload-proof content.
// =============================================================

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Demo connect profiles (3–4 users from PEER_ROSTER analogs)
export const demoConnectProfiles: ConnectProfile[] = [
  {
    id: "cp-lena",
    displayName: "Lena W.",
    username: "lena.w",
    bio: "Läuferin · Yoga-Fan · Zone-2-Junkie. Recovery first.",
    initial: "L",
    followersCount: 214,
    followingCount: 87,
    postsCount: 43,
    streakDays: 12,
    primaryGoal: "Performance & Recovery",
    badges: ["12-Tage-Serie", "Recovery Pro", "Läuferin"],
    pillar: "recover",
    isDemo: true,
  },
  {
    id: "cp-tobias",
    displayName: "Tobias R.",
    username: "tobias.run",
    bio: "Marathon-Prep 2026. Zone 2 all day. Meal-Prep-Enthusiast.",
    initial: "T",
    followersCount: 382,
    followingCount: 121,
    postsCount: 78,
    streakDays: 21,
    primaryGoal: "Ausdauer & Marathonvorbereitung",
    badges: ["21-Tage-Serie", "Move-Champion", "Läufer"],
    pillar: "move",
    isDemo: true,
  },
  {
    id: "cp-mira",
    displayName: "Mira S.",
    username: "mira.health",
    bio: "Ernährungscoach · Pilates · Longevity-Fokus.",
    initial: "M",
    followersCount: 541,
    followingCount: 203,
    postsCount: 112,
    streakDays: 34,
    primaryGoal: "Longevity & Wohlbefinden",
    badges: ["34-Tage-Serie", "Fuel-Expert", "Longevity"],
    pillar: "fuel",
    isDemo: true,
  },
  {
    id: "cp-jonas",
    displayName: "Jonas K.",
    username: "jonas.mind",
    bio: "Mental Performance · Atemarbeit · Fokus-Training.",
    initial: "J",
    followersCount: 167,
    followingCount: 54,
    postsCount: 29,
    streakDays: 8,
    primaryGoal: "Mentale Stärke & Fokus",
    badges: ["8-Tage-Serie", "Mind-Master"],
    pillar: "mind",
    isDemo: true,
  },
];

// Demo stories (7 story items, each with 2–3 slides)
export const demoConnectStories: ConnectStory[] = [
  {
    id: "st-morning-score",
    authorId: "cp-lena",
    authorName: "Lena W.",
    initial: "L",
    type: "score",
    typeLabel: "Morning Score",
    seen: false,
    slides: [
      { id: "sl-1", headline: "Heutiger Score", subtext: "Recover ist heute limitierend", stat: "61 / 100", icon: "activity" },
      { id: "sl-2", headline: "HRV: 54 bpm", subtext: "Etwas unter Baseline — sanfter Tag empfohlen", icon: "heart" },
    ],
  },
  {
    id: "st-workout-tobias",
    authorId: "cp-tobias",
    authorName: "Tobias R.",
    initial: "T",
    type: "workout",
    typeLabel: "Workout",
    seen: false,
    slides: [
      { id: "sl-1", headline: "Morgenlauf abgehakt", subtext: "10 km · Zone 2 · 58 Min", stat: "10,0 km", icon: "wind" },
      { id: "sl-2", headline: "Move Score +4", subtext: "Wöchentliche Last im grünen Bereich", icon: "trending-up" },
    ],
  },
  {
    id: "st-meal-mira",
    authorId: "cp-mira",
    authorName: "Mira S.",
    initial: "M",
    type: "meal",
    typeLabel: "Mahlzeit",
    seen: false,
    slides: [
      { id: "sl-1", headline: "Protein Bowl", subtext: "38 g Protein · 490 kcal", stat: "38 g Protein", icon: "coffee" },
      { id: "sl-2", headline: "Fuel Score stabil", subtext: "Makros heute im Zielbereich", icon: "check-circle" },
    ],
  },
  {
    id: "st-run-tobias",
    authorId: "cp-tobias",
    authorName: "Tobias R.",
    initial: "T",
    type: "run",
    typeLabel: "Lauf",
    seen: true,
    slides: [
      { id: "sl-1", headline: "Zone-2-Lauf", subtext: "Aerobe Basis aufgebaut", stat: "12,4 km", icon: "map" },
    ],
  },
  {
    id: "st-recovery-lena",
    authorId: "cp-lena",
    authorName: "Lena W.",
    initial: "L",
    type: "recovery",
    typeLabel: "Recovery",
    seen: false,
    slides: [
      { id: "sl-1", headline: "Yin Yoga Session", subtext: "60 Min Mobility & Dehnung — HRV steigt", icon: "moon" },
      { id: "sl-2", headline: "Recover-Score", subtext: "Heute aktiver Erholungstag", stat: "67 / 100", icon: "heart" },
    ],
  },
  {
    id: "st-mind-jonas",
    authorId: "cp-jonas",
    authorName: "Jonas K.",
    initial: "J",
    type: "mind",
    typeLabel: "Mind",
    seen: false,
    slides: [
      { id: "sl-1", headline: "Box Breathing", subtext: "10 Min · Fokus-Protokoll", stat: "10 Min", icon: "wind" },
      { id: "sl-2", headline: "Stress sinkt", subtext: "Regelmäßige Atemarbeit zahlt sich aus", icon: "trending-down" },
    ],
  },
  {
    id: "st-challenge",
    authorId: "cp-mira",
    authorName: "Mira S.",
    initial: "M",
    type: "challenge",
    typeLabel: "Challenge",
    seen: false,
    slides: [
      { id: "sl-1", headline: "7-Tage-Hydration-Challenge", subtext: "Tag 5 / 7 — voll dabei", stat: "5 / 7 Tage", icon: "droplet" },
    ],
  },
];

// Demo posts (10 posts covering all major post types)
export const demoConnectPosts: ConnectPost[] = [
  {
    id: "post-1",
    type: "workout",
    authorId: "cp-tobias",
    authorName: "Tobias R.",
    authorUsername: "tobias.run",
    initial: "T",
    pillar: "move",
    caption: "Morgenlauf durch den Englischen Garten — Zone 2 bis die Sonne rauskommt. Diese Woche alles im Plan.",
    stats: [
      { label: "Distanz", value: "10,2 km", icon: "map" },
      { label: "Pace", value: "5:42 /km", icon: "clock" },
      { label: "HF-Zone", value: "Zone 2", icon: "heart" },
    ],
    privacy: "selected_stats",
    likeCount: 24,
    commentCount: 3,
    saveCount: 5,
    timeAgo: "vor 2 Std",
    createdAt: Date.now() - 2 * 3600 * 1000,
    isFollowing: true,
    isDemo: true,
  },
  {
    id: "post-2",
    type: "meal",
    authorId: "cp-mira",
    authorName: "Mira S.",
    authorUsername: "mira.health",
    initial: "M",
    pillar: "fuel",
    caption: "Meal-Prep Sonntag: Quinoa-Bowl mit Kichererbsen und Avocado. 38g Protein pro Portion — einfach und sättigend.",
    stats: [
      { label: "Protein", value: "38 g", icon: "coffee" },
      { label: "Kalorien", value: "490 kcal", icon: "zap" },
      { label: "Ballaststoffe", value: "12 g", icon: "leaf" },
    ],
    privacy: "selected_stats",
    likeCount: 41,
    commentCount: 7,
    saveCount: 18,
    timeAgo: "vor 4 Std",
    createdAt: Date.now() - 4 * 3600 * 1000,
    isFollowing: true,
    isDemo: true,
  },
  {
    id: "post-3",
    type: "recovery",
    authorId: "cp-lena",
    authorName: "Lena W.",
    authorUsername: "lena.w",
    initial: "L",
    pillar: "recover",
    caption: "Yin Yoga + Atemarbeit im Prana Yoga Haus. Genau was ich heute gebraucht habe. HRV morgen früh wird es zeigen.",
    stats: [
      { label: "Dauer", value: "60 Min", icon: "clock" },
      { label: "Session", value: "Yin & Restore", icon: "moon" },
      { label: "Recover-Score", value: "67 / 100", icon: "activity" },
    ],
    privacy: "selected_stats",
    likeCount: 19,
    commentCount: 2,
    saveCount: 8,
    timeAgo: "vor 6 Std",
    createdAt: Date.now() - 6 * 3600 * 1000,
    partnerId: "p1",
    isFollowing: true,
    isDemo: true,
  },
  {
    id: "post-4",
    type: "biological_score",
    authorId: "cp-lena",
    authorName: "Lena W.",
    authorUsername: "lena.w",
    initial: "L",
    pillar: "recover",
    caption: "Wochencheck-in: Score stabil bei 74. Recover bleibt meine Schwäche — aber ich arbeite daran. Wer kennt das?",
    stats: [
      { label: "Score", value: "74 / 100", icon: "activity" },
      { label: "Recover", value: "67 / 100", icon: "moon" },
      { label: "Move", value: "81 / 100", icon: "zap" },
    ],
    privacy: "achievement_only",
    likeCount: 33,
    commentCount: 8,
    saveCount: 4,
    timeAgo: "gestern",
    createdAt: Date.now() - 22 * 3600 * 1000,
    isFollowing: true,
    isDemo: true,
  },
  {
    id: "post-5",
    type: "run",
    authorId: "cp-tobias",
    authorName: "Tobias R.",
    authorUsername: "tobias.run",
    initial: "T",
    pillar: "move",
    caption: "Long Run Sonntag: 21 km durch die Isar. Marathon-Prep läuft. 12 Wochen bis München.",
    stats: [
      { label: "Distanz", value: "21,1 km", icon: "map" },
      { label: "Zeit", value: "1:58:34", icon: "clock" },
      { label: "Avg Pace", value: "5:36 /km", icon: "trending-up" },
    ],
    privacy: "full_stats",
    likeCount: 67,
    commentCount: 14,
    saveCount: 22,
    timeAgo: "vor 2 Tagen",
    createdAt: Date.now() - 2 * 24 * 3600 * 1000,
    isFollowing: true,
    isDemo: true,
  },
  {
    id: "post-6",
    type: "mind",
    authorId: "cp-jonas",
    authorName: "Jonas K.",
    authorUsername: "jonas.mind",
    initial: "J",
    pillar: "mind",
    caption: "Box Breathing morgens — 10 Minuten und der Tag startet ganz anders. Mind-Score heute: 78. Probier's aus.",
    stats: [
      { label: "Protokoll", value: "Box 4-4-4-4", icon: "wind" },
      { label: "Dauer", value: "10 Min", icon: "clock" },
      { label: "Mind-Score", value: "+6 Punkte", icon: "trending-up" },
    ],
    privacy: "achievement_only",
    likeCount: 28,
    commentCount: 5,
    saveCount: 11,
    timeAgo: "vor 2 Tagen",
    createdAt: Date.now() - 2.2 * 24 * 3600 * 1000,
    isFollowing: false,
    isDemo: true,
  },
  {
    id: "post-7",
    type: "challenge",
    authorId: "cp-mira",
    authorName: "Mira S.",
    authorUsername: "mira.health",
    initial: "M",
    pillar: "fuel",
    caption: "Tag 5 von 7 der Hydrations-Challenge — 3L Wasser jeden Tag. Heute geschafft! Wer macht mit?",
    stats: [
      { label: "Fortschritt", value: "5 / 7 Tage", icon: "target" },
      { label: "Tagesziel", value: "3,0 L", icon: "droplet" },
      { label: "Streak", value: "5 Tage", icon: "zap" },
    ],
    privacy: "achievement_only",
    likeCount: 15,
    commentCount: 9,
    saveCount: 3,
    timeAgo: "vor 3 Tagen",
    createdAt: Date.now() - 3 * 24 * 3600 * 1000,
    challengeId: "ch-hydration",
    isFollowing: true,
    isDemo: true,
  },
  {
    id: "post-8",
    type: "partner_post",
    authorId: "partner-p1",
    authorName: "Prana Yoga Haus",
    authorUsername: "prana.yoga",
    initial: "P",
    pillar: "recover",
    caption: "Neue Yin & Restore Sessions ab Juli: Montag, Mittwoch und Freitag um 19:30. Perfekt für Recovery-Tage. Plätze limitiert.",
    stats: [
      { label: "Nächste Session", value: "Heute · 18:45", icon: "calendar" },
      { label: "Plätze frei", value: "4 von 12", icon: "users" },
      { label: "Intensität", value: "Sanft", icon: "moon" },
    ],
    privacy: "full_stats",
    likeCount: 52,
    commentCount: 11,
    saveCount: 26,
    timeAgo: "vor 4 Tagen",
    createdAt: Date.now() - 4 * 24 * 3600 * 1000,
    partnerId: "p1",
    isFollowing: false,
    isDemo: true,
  },
  {
    id: "post-9",
    type: "coach_tip",
    authorId: "foodloop-coach",
    authorName: "FoodLoop Coach",
    authorUsername: "foodloop.coach",
    initial: "F",
    pillar: "recover",
    caption: "Tipp des Tages: Wenn dein HRV 10% unter Baseline liegt, ist ein aktiver Erholungstag produktiver als hartes Training. Dein Körper baut in der Pause, nicht im Training.",
    stats: [
      { label: "Kategorie", value: "Recovery", icon: "moon" },
      { label: "Quelle", value: "HRV-Forschung", icon: "book" },
      { label: "Pillar", value: "Recover", icon: "heart" },
    ],
    privacy: "full_stats",
    likeCount: 89,
    commentCount: 16,
    saveCount: 44,
    timeAgo: "vor 5 Tagen",
    createdAt: Date.now() - 5 * 24 * 3600 * 1000,
    isFollowing: false,
    isDemo: true,
  },
  {
    id: "post-10",
    type: "progress",
    authorId: "cp-jonas",
    authorName: "Jonas K.",
    authorUsername: "jonas.mind",
    initial: "J",
    pillar: "mind",
    caption: "30-Tage-Rückblick: Stresslevel von 3.8 auf 2.4 gesenkt. Atemarbeit + digitale Auszeiten — das macht den Unterschied.",
    stats: [
      { label: "Stress vorher", value: "3.8 / 5", icon: "alert-circle" },
      { label: "Stress jetzt", value: "2.4 / 5", icon: "smile" },
      { label: "Streak", value: "30 Tage", icon: "zap" },
    ],
    privacy: "achievement_only",
    likeCount: 44,
    commentCount: 12,
    saveCount: 19,
    timeAgo: "vor 6 Tagen",
    createdAt: Date.now() - 6 * 24 * 3600 * 1000,
    isFollowing: false,
    isDemo: true,
  },
];

// Demo clubs (6 clubs)
export const demoClubs: Club[] = [
  {
    id: "club-runclub-munich",
    name: "FoodLoop Run Club München",
    category: "Laufen",
    pillar: "move",
    memberCount: 247,
    description: "Wöchentliche Läufe durch München — alle Paces willkommen. Von Easy bis Tempo, immer mit Gesundheits-Score-Fokus.",
    icon: "wind",
    location: "München · Englischer Garten",
    schedule: "Di & Do · 18:30, So · 09:00",
    joined: true,
    isDemo: true,
  },
  {
    id: "club-zone2",
    name: "Zone 2 Running Club",
    category: "Laufen",
    pillar: "move",
    memberCount: 128,
    description: "Ausschließlich Zone-2-Training. Aerobe Basis, Longevity-Fokus. Kein Ego, nur Ausdauer.",
    icon: "map",
    location: "München · Isar",
    schedule: "Mi & Sa · 07:00",
    joined: false,
    isDemo: true,
  },
  {
    id: "club-prime-fitness",
    name: "Prime Fitness Community",
    category: "Fitness",
    pillar: "move",
    memberCount: 312,
    description: "Kraft, Athletik und funktionelles Training. Kleine Gruppen, individuelle Programme.",
    icon: "activity",
    location: "München · Schwabing",
    schedule: "Mo, Mi, Fr · 06:30 & 18:00",
    joined: false,
    isDemo: true,
  },
  {
    id: "club-longevity",
    name: "Longevity Circle Berlin",
    category: "Recovery",
    pillar: "recover",
    memberCount: 89,
    description: "Longevity-Protokolle, Sauna, Kältetherapie und wissenschaftliche Ansätze zur Lebensdauerverlängerung.",
    icon: "moon",
    location: "Berlin · Mitte",
    schedule: "Sa & So · 10:00",
    joined: false,
    isDemo: true,
  },
  {
    id: "club-acl-rehab",
    name: "ACL Rehab Group",
    category: "Recovery",
    pillar: "recover",
    memberCount: 43,
    description: "Support-Gruppe für ACL- und Knie-Reha. Geführte Sessions, physiotherapeutische Begleitung.",
    icon: "heart",
    location: "München · Online & Lokal",
    schedule: "Di & Fr · 17:00",
    joined: false,
    isDemo: true,
  },
  {
    id: "club-mindful",
    name: "Mindful Performance Club",
    category: "Mind",
    pillar: "mind",
    memberCount: 176,
    description: "Meditation, Atemarbeit und mentale Performance für Athleten und Berufstätige.",
    icon: "wind",
    location: "München · Online",
    schedule: "Mo–Fr · 07:00 (Live-Atemarbeit)",
    joined: true,
    isDemo: true,
  },
];

// Demo connect events (6 events)
export const demoConnectEvents: ConnectEvent[] = [
  {
    id: "ev-runclub-thu",
    title: "Run Club Thursday · Easy 8 km",
    category: "Laufen",
    pillar: "move",
    icon: "wind",
    dateLabel: "Do, 3. Jul · 18:30",
    dateISO: "2026-07-03",
    time: "18:30",
    durationMin: 60,
    location: "Englischer Garten, München",
    participantCount: 34,
    maxParticipants: 50,
    partnerId: "p4",
    clubId: "club-runclub-munich",
    description: "Lockerer 8-km-Lauf durch den Englischen Garten. Zone-2-Pace, alle Levels willkommen.",
    joined: false,
    isDemo: true,
  },
  {
    id: "ev-yoga-workshop",
    title: "Yin Yoga Workshop",
    category: "Yoga",
    pillar: "recover",
    icon: "moon",
    dateLabel: "Sa, 5. Jul · 10:00",
    dateISO: "2026-07-05",
    time: "10:00",
    durationMin: 120,
    location: "Prana Yoga Haus, München",
    participantCount: 11,
    maxParticipants: 16,
    partnerId: "p1",
    description: "2-stündiger Intensiv-Workshop: Yin Yoga + Atemarbeit für tiefe Regeneration.",
    joined: true,
    isDemo: true,
  },
  {
    id: "ev-nutrition-workshop",
    title: "Ernährungs-Workshop: Meal Prep",
    category: "Nutrition",
    pillar: "fuel",
    icon: "coffee",
    dateLabel: "Di, 8. Jul · 18:00",
    dateISO: "2026-07-08",
    time: "18:00",
    durationMin: 90,
    location: "FoodLoop HQ, München",
    participantCount: 22,
    maxParticipants: 30,
    description: "Praktischer Workshop: Meal Prep für die Woche. Makros planen, kochen, vorbereiten.",
    joined: false,
    isDemo: true,
  },
  {
    id: "ev-recovery-session",
    title: "Recovery Protocol · Contrast & Breath",
    category: "Recovery",
    pillar: "recover",
    icon: "heart",
    dateLabel: "Mi, 2. Jul · 17:30",
    dateISO: "2026-07-02",
    time: "17:30",
    durationMin: 60,
    location: "Isar Recovery Lab, München",
    participantCount: 6,
    maxParticipants: 8,
    partnerId: "p3",
    description: "Geführtes Recovery-Protokoll: Wärme-Kälte-Wechsel + Atemarbeit. HRV-fördernd.",
    joined: false,
    isDemo: true,
  },
  {
    id: "ev-mindfulness",
    title: "Mindfulness Morning · Gruppenmeditation",
    category: "Mind",
    pillar: "mind",
    icon: "wind",
    dateLabel: "So, 6. Jul · 08:30",
    dateISO: "2026-07-06",
    time: "08:30",
    durationMin: 45,
    location: "Online · FoodLoop Live",
    participantCount: 87,
    description: "Geführte Gruppenmeditation live. Fokus auf Stressregulation und mentale Klarheit.",
    joined: false,
    isDemo: true,
  },
  {
    id: "ev-strength-workshop",
    title: "Strength & Skill Workshop",
    category: "Fitness",
    pillar: "move",
    icon: "activity",
    dateLabel: "Sa, 12. Jul · 09:00",
    dateISO: "2026-07-12",
    time: "09:00",
    durationMin: 90,
    location: "Athletic Club, München",
    participantCount: 18,
    maxParticipants: 24,
    partnerId: "p5",
    clubId: "club-prime-fitness",
    description: "Intensiver Workshop: Grundlagen Krafttraining, Technik & Progression. Alle Levels.",
    joined: false,
    isDemo: true,
  },
];

// ============================================================
// Demo Running Data — 12 Läufe der letzten 30 Tage
// ============================================================

function buildSplits(distKm: number, avgPace: number, seed: number): RunSplit[] {
  const rng = mulberry32(seed);
  const splits: RunSplit[] = [];
  let elapsed = 0;
  for (let i = 1; i <= Math.floor(distKm); i++) {
    const variation = (rng() - 0.5) * 20;
    const pace = Math.round(Math.max(200, avgPace + variation));
    elapsed += pace;
    splits.push({ km: i, paceSecPerKm: pace, elapsedSec: elapsed });
  }
  return splits;
}

function buildHRDist(
  zones: [number, number, number, number, number],
  durationSec: number,
): RunHRZoneDistribution[] {
  return zones.map((pct, i) => ({
    zone: (i + 1) as 1 | 2 | 3 | 4 | 5,
    pct,
    durationSec: Math.round(durationSec * (pct / 100)),
  }));
}

export const demoRunActivities: RunActivity[] = [
  {
    id: "ra-01",
    date: isoDay(-29),
    kind: "easy",
    distanceKm: 6.2,
    durationSec: 2356,
    avgPaceSecPerKm: 380,
    bestKmPaceSecPerKm: 368,
    avgHeartRateBpm: 142,
    maxHeartRateBpm: 158,
    hrZoneDistribution: buildHRDist([4, 68, 22, 5, 1], 2356),
    calories: 390,
    load: 52,
    splits: buildSplits(6, 380, 1001),
    rpe: 5,
    feeling: 4,
    note: "Lockerer Lauf an der Isar, gute Beine.",
    planId: "plan-10k-demo",
    workoutId: "rw-10k-w1-d1",
    at: Date.now() - 29 * 86400000,
  },
  {
    id: "ra-02",
    date: isoDay(-27),
    kind: "zone2",
    distanceKm: 8.1,
    durationSec: 3159,
    avgPaceSecPerKm: 390,
    bestKmPaceSecPerKm: 378,
    avgHeartRateBpm: 138,
    maxHeartRateBpm: 152,
    hrZoneDistribution: buildHRDist([8, 75, 14, 2, 1], 3159),
    calories: 512,
    load: 68,
    splits: buildSplits(8, 390, 1002),
    rpe: 5,
    feeling: 4,
    note: "Zone 2 Session — super Fettstoffwechsel-Training.",
    planId: "plan-10k-demo",
    workoutId: "rw-10k-w1-d3",
    at: Date.now() - 27 * 86400000,
  },
  {
    id: "ra-03",
    date: isoDay(-24),
    kind: "tempo",
    distanceKm: 5.4,
    durationSec: 1836,
    avgPaceSecPerKm: 340,
    bestKmPaceSecPerKm: 328,
    avgHeartRateBpm: 162,
    maxHeartRateBpm: 178,
    hrZoneDistribution: buildHRDist([2, 10, 22, 52, 14], 1836),
    calories: 348,
    load: 95,
    splits: buildSplits(5, 340, 1003),
    rpe: 8,
    feeling: 4,
    note: "Tempolauf mit 3 km race pace. Beine fühlten sich gut an.",
    planId: "plan-10k-demo",
    workoutId: "rw-10k-w1-d4",
    at: Date.now() - 24 * 86400000,
  },
  {
    id: "ra-04",
    date: isoDay(-22),
    kind: "easy",
    distanceKm: 7.0,
    durationSec: 2688,
    avgPaceSecPerKm: 384,
    bestKmPaceSecPerKm: 374,
    avgHeartRateBpm: 140,
    maxHeartRateBpm: 155,
    hrZoneDistribution: buildHRDist([5, 70, 20, 4, 1], 2688),
    calories: 441,
    load: 58,
    splits: buildSplits(7, 384, 1004),
    rpe: 5,
    feeling: 5,
    planId: "plan-10k-demo",
    workoutId: "rw-10k-w2-d1",
    at: Date.now() - 22 * 86400000,
  },
  {
    id: "ra-05",
    date: isoDay(-20),
    kind: "long",
    distanceKm: 14.2,
    durationSec: 5538,
    avgPaceSecPerKm: 390,
    bestKmPaceSecPerKm: 378,
    avgHeartRateBpm: 145,
    maxHeartRateBpm: 162,
    hrZoneDistribution: buildHRDist([3, 62, 28, 6, 1], 5538),
    calories: 897,
    load: 128,
    splits: buildSplits(14, 390, 1005),
    rpe: 7,
    feeling: 4,
    note: "Long Run an der Isar — schöne Route, leichter Wind.",
    planId: "plan-10k-demo",
    workoutId: "rw-10k-w2-d6",
    at: Date.now() - 20 * 86400000,
  },
  {
    id: "ra-06",
    date: isoDay(-17),
    kind: "intervall",
    distanceKm: 5.6,
    durationSec: 1848,
    avgPaceSecPerKm: 330,
    bestKmPaceSecPerKm: 298,
    avgHeartRateBpm: 168,
    maxHeartRateBpm: 185,
    hrZoneDistribution: buildHRDist([2, 8, 12, 38, 40], 1848),
    calories: 362,
    load: 118,
    splits: buildSplits(5, 330, 1006),
    rpe: 9,
    feeling: 3,
    note: "8×400 m. Letzten 2 Wiederholungen schwer.",
    planId: "plan-10k-demo",
    workoutId: "rw-10k-w3-d1",
    at: Date.now() - 17 * 86400000,
  },
  {
    id: "ra-07",
    date: isoDay(-15),
    kind: "easy",
    distanceKm: 6.0,
    durationSec: 2340,
    avgPaceSecPerKm: 390,
    bestKmPaceSecPerKm: 381,
    avgHeartRateBpm: 136,
    maxHeartRateBpm: 148,
    hrZoneDistribution: buildHRDist([10, 72, 16, 2, 0], 2340),
    calories: 378,
    load: 48,
    splits: buildSplits(6, 390, 1007),
    rpe: 4,
    feeling: 5,
    note: "Regenerationslauf nach dem Intervall-Tag.",
    planId: "plan-10k-demo",
    workoutId: "rw-10k-w3-d3",
    at: Date.now() - 15 * 86400000,
  },
  {
    id: "ra-08",
    date: isoDay(-12),
    kind: "tempo",
    distanceKm: 6.4,
    durationSec: 2176,
    avgPaceSecPerKm: 340,
    bestKmPaceSecPerKm: 324,
    avgHeartRateBpm: 164,
    maxHeartRateBpm: 180,
    hrZoneDistribution: buildHRDist([2, 8, 20, 56, 14], 2176),
    calories: 412,
    load: 108,
    splits: buildSplits(6, 340, 1008),
    rpe: 8,
    feeling: 4,
    planId: "plan-10k-demo",
    workoutId: "rw-10k-w3-d4",
    at: Date.now() - 12 * 86400000,
  },
  {
    id: "ra-09",
    date: isoDay(-10),
    kind: "long",
    distanceKm: 16.0,
    durationSec: 6240,
    avgPaceSecPerKm: 390,
    bestKmPaceSecPerKm: 374,
    avgHeartRateBpm: 148,
    maxHeartRateBpm: 166,
    hrZoneDistribution: buildHRDist([3, 58, 30, 8, 1], 6240),
    calories: 1010,
    load: 142,
    splits: buildSplits(16, 390, 1009),
    rpe: 8,
    feeling: 3,
    note: "Schwerster Long Run bisher. Km 14-16 wurden zäh.",
    planId: "plan-10k-demo",
    workoutId: "rw-10k-w4-d6",
    at: Date.now() - 10 * 86400000,
  },
  {
    id: "ra-10",
    date: isoDay(-7),
    kind: "recovery",
    distanceKm: 4.0,
    durationSec: 1680,
    avgPaceSecPerKm: 420,
    bestKmPaceSecPerKm: 412,
    avgHeartRateBpm: 128,
    maxHeartRateBpm: 140,
    hrZoneDistribution: buildHRDist([22, 72, 5, 1, 0], 1680),
    calories: 252,
    load: 28,
    splits: buildSplits(4, 420, 1010),
    rpe: 3,
    feeling: 5,
    note: "Schöner Regenerationslauf — Beine erholen sich gut.",
    planId: "plan-10k-demo",
    workoutId: "rw-10k-w5-d2",
    at: Date.now() - 7 * 86400000,
  },
  {
    id: "ra-11",
    date: isoDay(-5),
    kind: "zone2",
    distanceKm: 9.2,
    durationSec: 3588,
    avgPaceSecPerKm: 390,
    bestKmPaceSecPerKm: 378,
    avgHeartRateBpm: 140,
    maxHeartRateBpm: 153,
    hrZoneDistribution: buildHRDist([5, 76, 16, 2, 1], 3588),
    calories: 581,
    load: 76,
    splits: buildSplits(9, 390, 1011),
    rpe: 5,
    feeling: 4,
    planId: "plan-10k-demo",
    workoutId: "rw-10k-w5-d3",
    at: Date.now() - 5 * 86400000,
  },
  {
    id: "ra-12",
    date: isoDay(-3),
    kind: "intervall",
    distanceKm: 5.8,
    durationSec: 1914,
    avgPaceSecPerKm: 330,
    bestKmPaceSecPerKm: 304,
    avgHeartRateBpm: 170,
    maxHeartRateBpm: 186,
    hrZoneDistribution: buildHRDist([1, 6, 10, 40, 43], 1914),
    calories: 374,
    load: 122,
    splits: buildSplits(5, 330, 1012),
    rpe: 9,
    feeling: 4,
    note: "6×600 m — deutliche Verbesserung vs. letztes Mal.",
    planId: "plan-10k-demo",
    workoutId: "rw-10k-w5-d5",
    at: Date.now() - 3 * 86400000,
  },
];

export const demoRunningGoal: RunningGoal = {
  id: "goal-10k-anna",
  type: "10k",
  label: "10 km unter 38:00 min",
  targetDistanceKm: 10,
  targetPaceSecPerKm: 228,
  targetDate: isoDay(42),
  currentPaceSecPerKm: 340,
  planId: "plan-10k-demo",
  createdAt: Date.now() - 30 * 86400000,
};

// ---------- Demo rehab case seeder ----------

/** Subtracts whole days from a YYYY-MM-DD base date, returning YYYY-MM-DD. */
function isoMinus(baseISO: string, days: number): string {
  const ms = Date.parse(`${baseISO}T00:00:00Z`);
  return new Date(ms - days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Seeds a realistic ACL rehab case mid-phase-2 (Beweglichkeit) for demos and
 * TestFlight. The case is always 8 weeks post-OP with 14 days of logged entries
 * showing gradual improvement. Stable, deterministic (seeded RNG).
 *
 * @param todayISO  The app's "today" date (YYYY-MM-DD), from `today.date`.
 */
export function seedDemoRehabCase(todayISO: string): {
  rehabCase: RehabCase;
  rehabEntries: RehabEntry[];
} {
  const rng = mulberry32(0x52454841); // hex for "REHA" — stable across calls
  const CASE_ID = "demo-rehab-acl-2026";

  // 8 weeks after VKB-OP → time-window is "restore" (Beweglichkeit) for ACL
  const injuryDate = isoMinus(todayISO, 56);

  const rehabCase: RehabCase = {
    id: CASE_ID,
    type: "acl",
    label: "Kreuzband (ACL)",
    bodyArea: "Knie",
    injuryDate,
    note: "Demo: VKB-Rekonstruktion links — Woche 8 nach OP",
    createdAt: Date.parse(`${injuryDate}T08:00:00Z`),
    active: true,
  };

  // 14 daily entries from day -13 (oldest) to day 0 (today).
  // Pain: 4 → 2, Mobility: 65 → 79, Symmetry: 60 → 73, Reps: 8 → 20 (with noise).
  const rehabEntries: RehabEntry[] = Array.from({ length: 14 }, (_, k) => {
    const dayOffset = 13 - k; // k=0 → 13 days ago, k=13 → today
    const date = isoMinus(todayISO, dayOffset);
    const t = k / 13; // 0 = oldest, 1 = latest
    const noise = () => (rng() - 0.5) * 0.6;
    const pain = Math.round(Math.max(0, Math.min(10, 4 - t * 2 + noise())));
    // Reps increase as pain decreases and phase advances: 8 → 20 over 14 days
    const reps = Math.round(Math.max(0, Math.min(30, 8 + t * 12 + noise() * 2)));
    return {
      id: `${CASE_ID}-entry-${k}`,
      date,
      pain,
      swelling: pain >= 3 ? 1 : 0,
      mobility: Math.round(Math.max(55, Math.min(100, 65 + t * 14 + noise() * 4))),
      symmetry: Math.round(Math.max(50, Math.min(100, 60 + t * 13 + noise() * 4))),
      reps,
      at: Date.parse(`${date}T08:00:00Z`),
    };
  });

  return { rehabCase, rehabEntries };
}

// 10-km Trainingsplan — Woche 5 von 10 (aktuelle Demo-Situation)
export const demoRunningPlan: RunningPlan = {
  id: "plan-10k-demo",
  goalType: "10k",
  title: "10-km-Plan",
  subtitle: "Systematischer Aufbau auf 10 km · Woche 5 / 10",
  totalWeeks: 10,
  currentWeek: 5,
  runsPerWeek: 4,
  startDate: isoDay(-30),
  targetDate: isoDay(42),
  adaptedForRecovery: false,
  rationale: "10-Wochen-Plan für 10 km. Startet bei 5:40/km und zielt auf 3:48/km ab. Aufbau 10 % / Woche, Peak in Woche 8, Tapering vor dem Rennen.",
  workouts: [
    // Week 5 (current) — nächste Einheit ist noch planned
    { id: "rw-10k-w5-d1", week: 5, day: 1, kind: "easy",     title: "Lockerer Dauerlauf",  description: "Aerobe Basis, Regeneration nach dem Wochenende.", distanceKm: 7.5, targetPaceSecPerKm: 370, targetHRZone: 2, durationMin: 46, warmupMin: 5, cooldownMin: 5, status: "completed", rationale: "Woche 5/10 · 38 km/Woche Zielvolumen · Zielpace 6:10.", completedActivityId: "ra-07" },
    { id: "rw-10k-w5-d2", week: 5, day: 2, kind: "recovery",  title: "Regenerationslauf",   description: "Lockerer Lauf zur Förderung der Durchblutung.", distanceKm: 4.0, targetPaceSecPerKm: 420, targetHRZone: 1, durationMin: 28, warmupMin: 0, cooldownMin: 5, status: "completed", rationale: "Woche 5/10 · Regeneration.", completedActivityId: "ra-10" },
    { id: "rw-10k-w5-d3", week: 5, day: 3, kind: "zone2",     title: "Zone-2-Lauf",         description: "Sauerstoffeffizienz und Fettstoffwechsel verbessern.", distanceKm: 9.2, targetPaceSecPerKm: 385, targetHRZone: 2, durationMin: 59, warmupMin: 5, cooldownMin: 5, status: "completed", rationale: "Woche 5/10 · Zone 2.", completedActivityId: "ra-11" },
    { id: "rw-10k-w5-d4", week: 5, day: 4, kind: "tempo",     title: "Tempolauf",            description: "Laktatschwelle: 4–6 km im 10k-Zieltempo.", distanceKm: 7.0, targetPaceSecPerKm: 345, targetHRZone: 4, durationMin: 40, warmupMin: 10, cooldownMin: 10, status: "completed", rationale: "Woche 5/10 · Tempo.", completedActivityId: "ra-08" },
    { id: "rw-10k-w5-d5", week: 5, day: 5, kind: "intervall", title: "Intervalltraining",    description: "VO₂max verbessern — 6×600 m.", distanceKm: 5.8, targetPaceSecPerKm: 330, targetHRZone: 5, durationMin: 32, warmupMin: 10, cooldownMin: 10, status: "completed", rationale: "Woche 5/10 · Intervall.", completedActivityId: "ra-12", intervals: [{ reps: 6, distanceM: 600, targetPaceSecPerKm: 310, recoveryDurationSec: 120, recoveryPaceSecPerKm: 420 }] },
    { id: "rw-10k-w5-d6", week: 5, day: 6, kind: "long",      title: "Langer Lauf",         description: "Grundlagenausdauer aufbauen — ruhiges, konstantes Tempo.", distanceKm: 17.0, targetPaceSecPerKm: 390, targetHRZone: 2, durationMin: 111, warmupMin: 5, cooldownMin: 10, status: "planned", rationale: "Woche 5/10 · 38 km/Woche · Long Run." },
    // Week 6 preview
    { id: "rw-10k-w6-d1", week: 6, day: 1, kind: "easy",     title: "Lockerer Dauerlauf",  description: "Aerobe Basis — Woche 6 beginnt.", distanceKm: 8.2, targetPaceSecPerKm: 365, targetHRZone: 2, durationMin: 50, warmupMin: 5, cooldownMin: 5, status: "planned", rationale: "Woche 6/10 · 42 km/Woche · Zielpace 6:05." },
    { id: "rw-10k-w6-d3", week: 6, day: 3, kind: "zone2",     title: "Zone-2-Lauf",         description: "Fettstoffwechsel auf erhöhtem Niveau.", distanceKm: 10.0, targetPaceSecPerKm: 385, targetHRZone: 2, durationMin: 64, warmupMin: 5, cooldownMin: 5, status: "planned", rationale: "Woche 6/10 · Zone 2." },
    { id: "rw-10k-w6-d4", week: 6, day: 4, kind: "tempo",     title: "Tempolauf",            description: "Laktatschwelle: 5 km im Zieltempo.", distanceKm: 7.5, targetPaceSecPerKm: 340, targetHRZone: 4, durationMin: 43, warmupMin: 10, cooldownMin: 10, status: "planned", rationale: "Woche 6/10 · Tempo." },
    { id: "rw-10k-w6-d6", week: 6, day: 6, kind: "long",      title: "Langer Lauf",         description: "Wöchentlicher Long Run — Haupttraining.", distanceKm: 18.5, targetPaceSecPerKm: 388, targetHRZone: 2, durationMin: 120, warmupMin: 5, cooldownMin: 10, status: "planned", rationale: "Woche 6/10 · 42 km/Woche." },
  ],
};
