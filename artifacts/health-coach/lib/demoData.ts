// FoodLoop demo "Health Graph" — deterministic 90-day generator for Anna,
// plus demo partners and products. Seeded RNG => stable across reloads.

import {
  AuditEntry,
  ConsentBlock,
  DataSource,
  DayMetrics,
  FreeAlternative,
  GoalOption,
  PartnerLocation,
  PillarKey,
  Product,
  ProductCategory,
  ProductTierAccess,
  ShopBundle,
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
  { id: "I", title: "Push-Erinnerungen", purpose: "Tagesplan, Check-in & Coach als Push", enabled: false },
  { id: "J", title: "KI-Verarbeitung", purpose: "Coach-Antworten von einer KI generieren (pseudonymisiert)", enabled: true },
  { id: "K", title: "Shop-Personalisierung", purpose: "Gesundheitsdaten für personalisierte Produktempfehlungen nutzen", enabled: false },
  { id: "L", title: "Digitaler Zwilling", purpose: "Körpermodell, pillarübergreifende Muster & Szenarien — nur auf deinem Gerät verarbeitet", enabled: true },
  { id: "M", title: "Klinische Daten", purpose: "CGM-Glukose, Laborwerte & EKG — nur für dich sichtbar, nie geteilt", enabled: false },
  { id: "N", title: "FoodLoop E-Mails", purpose: "Transaktionale E-Mails: Bericht, Zahlungshinweise, Willkommen", enabled: true },
];

// ---------- data sources ----------
export const defaultSources: DataSource[] = [
  { id: "applehealth", name: "Apple Health", sf: "heart.fill", connected: false, reliability: 0.95 },
  { id: "whoop", name: "WHOOP", sf: "bolt.heart.fill", connected: false, reliability: 0.92 },
  { id: "oura", name: "Oura Ring", sf: "circle.circle", connected: false, reliability: 0.92 },
  { id: "garmin", name: "Garmin", sf: "figure.run.circle", connected: false, reliability: 0.9 },
  { id: "strava", name: "Strava", sf: "figure.outdoor.cycle", connected: false, reliability: 0.85 },
];

export const defaultAudit: AuditEntry[] = [];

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

// Maps an onboarding goal id to the pillar it most directly loads. Drives the
// per-user preference profile (buildPreferenceProfile): recommendations in a
// prioritised goal's pillar get a fit boost. "longevity" spans all four pillars
// (balance), so it intentionally maps to null and adds no single-pillar boost.
export function goalPillar(goalId: string): PillarKey | null {
  switch (goalId) {
    case "recovery":
    case "sleep":
    case "energy":
      return "recover";
    case "fatloss":
      return "fuel";
    case "muscle":
      return "move";
    case "mind":
      return "mind";
    case "longevity":
    default:
      return null;
  }
}

export const trainingLevels = ["Einsteiger", "Fortgeschritten", "Athlet"];
export const dietaryStyles = ["Ausgewogen", "High-Protein", "Pflanzenbasiert", "Low-Carb"];

