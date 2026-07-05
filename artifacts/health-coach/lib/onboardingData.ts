// FoodLoop onboarding configuration + defaults.
//
// Option lists, a default HealthProfile factory (used for migration + new
// users), a seeded demo profile for Anna, and deterministic profile insights.
// NONE of this touches the Biological Score — it is pure context/defaults.

import { goalOptions } from "./demoData";
import type {
  ActivityLevel,
  DailyPatternId,
  Gender,
  GoalPriority,
  HealthProfile,
  LifeContextId,
  ProblemTag,
  WeekdayKey,
} from "./types";

// ---------- selectable option sets ----------

export const genderOptions: { id: Gender; label: string }[] = [
  { id: "weiblich", label: "Weiblich" },
  { id: "maennlich", label: "Männlich" },
  { id: "divers", label: "Divers" },
  { id: "keine_angabe", label: "Keine Angabe" },
];

export const lifeContextOptions: { id: LifeContextId; label: string; detail: string; icon: string }[] = [
  { id: "student", label: "Studium", detail: "Unregelmäßiger Tagesablauf, knappes Budget", icon: "book-open" },
  { id: "parent", label: "Elternteil", detail: "Wenig planbare Zeit für dich selbst", icon: "users" },
  { id: "shift_worker", label: "Schichtarbeit", detail: "Wechselnde Arbeits- & Schlafzeiten", icon: "clock" },
  { id: "office", label: "Büroalltag", detail: "Viel Sitzen, feste Arbeitszeiten", icon: "briefcase" },
  { id: "athlete", label: "Sportlich aktiv", detail: "Training ist fester Bestandteil", icon: "activity" },
  { id: "other", label: "Andere Situation", detail: "Nichts davon trifft genau zu", icon: "compass" },
];

export const dailyPatternOptions: {
  id: DailyPatternId;
  label: string;
  detail: string;
  icon: string;
}[] = [
  { id: "early_riser", label: "Früh aktiv", detail: "Am produktivsten am Morgen", icon: "sunrise" },
  { id: "night_owl", label: "Abendmensch", detail: "Kommt abends erst in Schwung", icon: "moon" },
  { id: "structured", label: "Fester Rhythmus", detail: "Planbarer Tagesablauf", icon: "calendar" },
  { id: "irregular", label: "Unregelmäßig", detail: "Wechselnde Tage, wenig Routine", icon: "shuffle" },
];

export const timeBudgetOptions: { minutes: number; label: string }[] = [
  { minutes: 10, label: "~10 min/Tag" },
  { minutes: 20, label: "~20 min/Tag" },
  { minutes: 40, label: "~40 min/Tag" },
  { minutes: 60, label: "60+ min/Tag" },
];

export const problemOptions: { id: ProblemTag; label: string; icon: string }[] = [
  { id: "sleep", label: "Schlaf & Erholung", icon: "moon" },
  { id: "energy", label: "Energielevel tagsüber", icon: "zap" },
  { id: "motivation", label: "Motivation durchhalten", icon: "trending-up" },
  { id: "nutrition", label: "Ernährung im Alltag", icon: "coffee" },
  { id: "stress", label: "Stress & Kopf frei bekommen", icon: "wind" },
  { id: "time", label: "Zeit für Gesundheit finden", icon: "clock" },
  { id: "consistency", label: "Dranbleiben, nicht abbrechen", icon: "repeat" },
];

export const countryOptions = [
  "Deutschland",
  "Österreich",
  "Schweiz",
  "Andere",
];

export const languageOptions = ["Deutsch", "English"];

export const activityLevelOptions: {
  id: ActivityLevel;
  label: string;
  detail: string;
}[] = [
  { id: "sitzend", label: "Sitzend", detail: "Überwiegend Schreibtisch, wenig Bewegung" },
  { id: "leicht_aktiv", label: "Leicht aktiv", detail: "Gelegentliche Bewegung im Alltag" },
  { id: "aktiv", label: "Aktiv", detail: "Regelmäßig auf den Beinen oder Sport" },
  { id: "sehr_aktiv", label: "Sehr aktiv", detail: "Körperliche Arbeit oder tägliches Training" },
];

export const jobStrainOptions: {
  id: "sitzend" | "gemischt" | "koerperlich";
  label: string;
}[] = [
  { id: "sitzend", label: "Sitzend" },
  { id: "gemischt", label: "Gemischt" },
  { id: "koerperlich", label: "Körperlich" },
];

export const dietTypeOptions = [
  "Ausgewogen",
  "High-Protein",
  "Pflanzenbasiert",
  "Vegetarisch",
  "Vegan",
  "Low-Carb",
  "Keto",
  "Mediterran",
];

export const cookingTimeOptions: {
  id: "wenig" | "mittel" | "viel";
  label: string;
}[] = [
  { id: "wenig", label: "Wenig (<15 min)" },
  { id: "mittel", label: "Mittel" },
  { id: "viel", label: "Gern viel" },
];

export const foodPreferenceOptions = [
  "Geflügel",
  "Fisch",
  "Rind",
  "Eier",
  "Hülsenfrüchte",
  "Tofu",
  "Gemüse",
  "Obst",
  "Vollkorn",
  "Nüsse",
  "Joghurt/Quark",
  "Reis",
];

export const foodNoGoOptions = [
  "Schweinefleisch",
  "Rotes Fleisch",
  "Laktose",
  "Gluten",
  "Zucker",
  "Alkohol",
  "Scharf",
  "Meeresfrüchte",
];

export const supplementOptions = [
  "Protein",
  "Kreatin",
  "Omega-3",
  "Vitamin D3",
  "Magnesium",
  "Zink",
  "Koffein",
  "Elektrolyte",
  "Multivitamin",
];

export const sportOptions = [
  "Laufen",
  "Krafttraining",
  "Radfahren",
  "Schwimmen",
  "Yoga",
  "Pilates",
  "Mobility",
  "HIIT",
  "Calisthenics",
  "Wandern",
  "Fußball",
  "Klettern",
];

export const equipmentOptions = [
  "Kurzhanteln",
  "Langhantel",
  "Kettlebell",
  "Widerstandsbänder",
  "Klimmzugstange",
  "Laufband",
  "Rudergerät",
  "Kein Equipment",
];

export const trainingTimeOptions: {
  id: "morgens" | "mittags" | "abends" | "flexibel";
  label: string;
}[] = [
  { id: "morgens", label: "Morgens" },
  { id: "mittags", label: "Mittags" },
  { id: "abends", label: "Abends" },
  { id: "flexibel", label: "Flexibel" },
];

export const alcoholOptions: {
  id: "nie" | "selten" | "regelmaessig";
  label: string;
}[] = [
  { id: "nie", label: "Nie" },
  { id: "selten", label: "Selten" },
  { id: "regelmaessig", label: "Regelmäßig" },
];

export const mentalLoadOptions: {
  id: "niedrig" | "mittel" | "hoch";
  label: string;
}[] = [
  { id: "niedrig", label: "Niedrig" },
  { id: "mittel", label: "Mittel" },
  { id: "hoch", label: "Hoch" },
];

export const mindInterestOptions = [
  "Atemarbeit",
  "Meditation",
  "Journaling",
  "Naturzeit",
  "Digital Detox",
  "Kältetraining",
];

export const coachingStyleOptions: {
  id: "sanft" | "direkt" | "analytisch" | "motivierend";
  label: string;
  detail: string;
}[] = [
  { id: "sanft", label: "Sanft", detail: "Behutsam & ermutigend" },
  { id: "direkt", label: "Direkt", detail: "Klar & ohne Umschweife" },
  { id: "analytisch", label: "Analytisch", detail: "Daten & Begründungen" },
  { id: "motivierend", label: "Motivierend", detail: "Energie & Antrieb" },
];

export const homeOfficeOptions: {
  id: "nie" | "teilweise" | "immer";
  label: string;
}[] = [
  { id: "nie", label: "Nie" },
  { id: "teilweise", label: "Teilweise" },
  { id: "immer", label: "Immer" },
];

export const weekdayOptions: { id: WeekdayKey; label: string }[] = [
  { id: "mo", label: "Mo" },
  { id: "di", label: "Di" },
  { id: "mi", label: "Mi" },
  { id: "do", label: "Do" },
  { id: "fr", label: "Fr" },
  { id: "sa", label: "Sa" },
  { id: "so", label: "So" },
];

export const HEALTH_PROFILE_VERSION = 1;

// ---------- default factory (new users + migration merge base) ----------

export function makeDefaultHealthProfile(): HealthProfile {
  return {
    version: HEALTH_PROFILE_VERSION,
    completedAt: null,
    gender: "keine_angabe",
    dateOfBirth: "",
    country: "Deutschland",
    language: "Deutsch",
    goalPriorities: [{ goalId: goalOptions[0].id, rank: 1 }],
    email: "",
    lifeContext: "other",
    dailyPattern: "structured",
    availableMinutesPerDay: 20,
    problems: [],
    body: {
      heightCm: null,
      weightKg: null,
      targetWeightKg: null,
      bodyFatPct: null,
      muscleMassKg: null,
      injuries: [],
      allergies: [],
      intolerances: [],
      conditions: [],
      notes: "",
    },
    activity: {
      level: "aktiv",
      sportsPerWeek: 3,
      jobStrain: "sitzend",
      fitnessSelf: 3,
    },
    nutrition: {
      dietType: "Ausgewogen",
      mealsPerDay: 3,
      eatsBreakfast: true,
      intermittentFasting: false,
      fastingWindow: "",
      caffeinePerDay: 2,
      waterGoalL: 2.5,
      proteinTarget: 130,
      calorieTarget: 2250,
      preferences: [],
      noGos: [],
      supplements: [],
      cookingTime: "mittel",
    },
    training: {
      goal: "Allgemeine Fitness",
      sports: [],
      hasGym: false,
      equipment: [],
      level: "Fortgeschritten",
      sessionsPerWeek: 3,
      sessionDurationMin: 60,
      preferredTime: "abends",
      rehabActive: false,
      rehabNote: "",
    },
    recovery: {
      avgSleepHours: 7.5,
      bedtime: "23:00",
      wakeTime: "06:30",
      sleepQuality: 3,
      troubleFallingAsleep: false,
      nightWaking: false,
      alcoholEvening: "selten",
      caffeineAfter14: false,
      morningFeeling: 3,
    },
    mind: {
      stressLevel: 3,
      focusLevel: 3,
      energyLevel: 3,
      mood: 3,
      mentalLoad: "mittel",
      interests: [],
      coachingStyle: "motivierend",
    },
    work: {
      workDays: ["mo", "di", "mi", "do", "fr"],
      workStart: "09:00",
      workEnd: "18:00",
      shiftWork: false,
      homeOffice: "teilweise",
      preferredTrainingTime: "abends",
      weekendDiffers: true,
    },
  };
}

/** Merge a (possibly partial / older) persisted profile over current defaults. */
export function mergeHealthProfile(
  stored: Partial<HealthProfile> | null | undefined,
): HealthProfile {
  const base = makeDefaultHealthProfile();
  if (!stored) return base;
  return {
    ...base,
    ...stored,
    version: HEALTH_PROFILE_VERSION,
    body: { ...base.body, ...(stored.body ?? {}) },
    activity: { ...base.activity, ...(stored.activity ?? {}) },
    nutrition: { ...base.nutrition, ...(stored.nutrition ?? {}) },
    training: { ...base.training, ...(stored.training ?? {}) },
    recovery: { ...base.recovery, ...(stored.recovery ?? {}) },
    mind: { ...base.mind, ...(stored.mind ?? {}) },
    work: { ...base.work, ...(stored.work ?? {}) },
    goalPriorities:
      stored.goalPriorities && stored.goalPriorities.length > 0
        ? stored.goalPriorities
        : base.goalPriorities,
    lifeContext: stored.lifeContext ?? base.lifeContext,
    dailyPattern: stored.dailyPattern ?? base.dailyPattern,
    availableMinutesPerDay: stored.availableMinutesPerDay ?? base.availableMinutesPerDay,
    problems: stored.problems ?? base.problems,
  };
}

/** Seeded demo profile for Anna so the rest of the app has rich context. */
export const demoHealthProfile: HealthProfile = {
  ...makeDefaultHealthProfile(),
  completedAt: null,
  gender: "weiblich",
  dateOfBirth: "1994-04-12",
  country: "Deutschland",
  language: "Deutsch",
  goalPriorities: [
    { goalId: "recovery", rank: 1 },
    { goalId: "energy", rank: 2 },
    { goalId: "muscle", rank: 3 },
  ],
  lifeContext: "office",
  problems: ["sleep", "energy"],
  body: {
    heightCm: 172,
    weightKg: 71,
    targetWeightKg: 68,
    bodyFatPct: 24,
    muscleMassKg: null,
    injuries: [],
    allergies: [],
    intolerances: ["Laktose"],
    conditions: [],
    notes: "",
  },
  activity: {
    level: "aktiv",
    sportsPerWeek: 4,
    jobStrain: "sitzend",
    fitnessSelf: 4,
  },
  nutrition: {
    dietType: "High-Protein",
    mealsPerDay: 3,
    eatsBreakfast: true,
    intermittentFasting: false,
    fastingWindow: "",
    caffeinePerDay: 2,
    waterGoalL: 2.6,
    proteinTarget: 130,
    calorieTarget: 2250,
    preferences: ["Geflügel", "Fisch", "Joghurt/Quark", "Gemüse"],
    noGos: ["Laktose"],
    supplements: ["Protein", "Omega-3", "Vitamin D3"],
    cookingTime: "mittel",
  },
  training: {
    goal: "Performance & Recovery",
    sports: ["Laufen", "Krafttraining", "Mobility"],
    hasGym: true,
    equipment: ["Kurzhanteln", "Klimmzugstange"],
    level: "Fortgeschritten",
    sessionsPerWeek: 4,
    sessionDurationMin: 60,
    preferredTime: "abends",
    rehabActive: false,
    rehabNote: "",
  },
  recovery: {
    avgSleepHours: 7,
    bedtime: "23:15",
    wakeTime: "06:30",
    sleepQuality: 3,
    troubleFallingAsleep: false,
    nightWaking: true,
    alcoholEvening: "selten",
    caffeineAfter14: false,
    morningFeeling: 3,
  },
  mind: {
    stressLevel: 3,
    focusLevel: 4,
    energyLevel: 3,
    mood: 4,
    mentalLoad: "mittel",
    interests: ["Atemarbeit", "Naturzeit"],
    coachingStyle: "analytisch",
  },
  work: {
    workDays: ["mo", "di", "mi", "do", "fr"],
    workStart: "09:00",
    workEnd: "18:00",
    shiftWork: false,
    homeOffice: "teilweise",
    preferredTrainingTime: "abends",
    weekendDiffers: true,
  },
};

// ---------- deterministic profile insights (NEVER touch the score) ----------

export interface ProfileInsight {
  icon: string; // Feather icon
  label: string;
  value: string;
}

function parseTimeToMin(t: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** Sleep window length in hours derived from bedtime/wakeTime (handles overnight). */
export function sleepWindowHours(bedtime: string, wakeTime: string): number | null {
  const b = parseTimeToMin(bedtime);
  const w = parseTimeToMin(wakeTime);
  if (b == null || w == null) return null;
  let diff = w - b;
  if (diff <= 0) diff += 24 * 60;
  return Math.round((diff / 60) * 10) / 10;
}

export function bmiOf(heightCm: number | null, weightKg: number | null): number | null {
  if (!heightCm || !weightKg || heightCm <= 0) return null;
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

/** Deterministic, derived-from-inputs facts shown on the generation summary. */
export function profileInsights(hp: HealthProfile): ProfileInsight[] {
  const out: ProfileInsight[] = [];

  const bmi = bmiOf(hp.body.heightCm, hp.body.weightKg);
  if (bmi != null) {
    out.push({ icon: "user", label: "BMI", value: `${bmi}` });
  }

  if (hp.body.weightKg != null && hp.body.targetWeightKg != null) {
    const delta = Math.round((hp.body.targetWeightKg - hp.body.weightKg) * 10) / 10;
    if (delta !== 0) {
      out.push({
        icon: "target",
        label: "Zielgewicht",
        value: `${delta > 0 ? "+" : ""}${delta} kg`,
      });
    }
  }

  const sw = sleepWindowHours(hp.recovery.bedtime, hp.recovery.wakeTime);
  if (sw != null) {
    out.push({ icon: "moon", label: "Schlaffenster", value: `${sw} h` });
  }

  out.push({
    icon: "activity",
    label: "Trainingsvolumen",
    value: `${hp.training.sessionsPerWeek}×/Woche · ${hp.training.sessionDurationMin} min`,
  });

  out.push({
    icon: "droplet",
    label: "Wasserziel",
    value: `${hp.nutrition.waterGoalL} l`,
  });

  return out;
}

/** A deterministic first focus line keyed off the highest-priority goal. */
export function firstFocusForGoal(goalPriorities: GoalPriority[]): string {
  const top = [...goalPriorities].sort((a, b) => a.rank - b.rank)[0];
  const goal = goalOptions.find((g) => g.id === top?.goalId);
  switch (top?.goalId) {
    case "recovery":
    case "sleep":
      return "Wir starten mit deiner Erholung — Schlaf & HRV stehen zuerst im Fokus.";
    case "energy":
      return "Wir starten mit konstanter Tagesenergie — Schlaf, Fuel und Bewegung im Einklang.";
    case "fatloss":
      return "Wir starten mit einer nachhaltigen Energiebilanz — Fuel und Bewegung zuerst.";
    case "muscle":
      return "Wir starten mit Kraftaufbau — Protein und progressive Belastung zuerst.";
    case "mind":
      return "Wir starten mit mentaler Leistung — Fokus, Stress und Klarheit zuerst.";
    case "longevity":
      return "Wir starten mit langfristiger Gesundheit — Balance über alle vier Säulen.";
    default:
      return goal
        ? `Wir starten mit deinem Ziel „${goal.label}".`
        : "Wir starten mit deiner persönlichen Baseline.";
  }
}
