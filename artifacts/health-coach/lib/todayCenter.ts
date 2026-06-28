// FoodLoop "AI Health Command Center" — deterministic Today-screen builders.
//
// Pure, deterministic helpers that turn the existing score/pillar engines, the
// onboarding HealthProfile and the (optional) weather snapshot into the premium
// Today surface: a contextual greeting subline, a combined cross-pillar "Main
// Insight", the single most important measurable action, a profile-aware day
// timeline, and contextual coach quick-questions.
//
// NOTHING here touches the Biological Score. Weather is pure context. Everything
// is derived from data the app already holds, so the screen stays deterministic
// and recomputes live when the score moves.

import { caffeineModel } from "./pillarEngines";
import { PILLAR_META } from "./scoreEngine";
import type {
  DayMetrics,
  HealthProfile,
  PillarKey,
  ScoreResult,
  WeekdayKey,
} from "./types";
import type { WeatherData } from "./weather";
import { weatherSummary } from "./weatherHints";

// ---------------------------------------------------------------- time helpers
function timeToMin(t: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
  if (!m) return 0;
  return (Number(m[1]) || 0) * 60 + (Number(m[2]) || 0);
}

function minToTime(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function addMin(t: string, delta: number): string {
  return minToTime(timeToMin(t) + delta);
}

const WEEKDAY_KEYS: WeekdayKey[] = ["so", "mo", "di", "mi", "do", "fr", "sa"];

function isWorkdayToday(hp: HealthProfile, now: Date): boolean {
  const key = WEEKDAY_KEYS[now.getDay()];
  return hp.work.workDays.includes(key);
}

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

/** HRV vs. 30-day baseline (excluding today) as a signed integer percent. */
export function hrvDeltaPct(day: DayMetrics, hist: DayMetrics[]): number {
  const prior = hist.length >= 2 ? hist.slice(0, -1) : hist;
  const base = mean(prior.slice(-30).map((d) => d.hrv)) || day.hrv;
  return base > 0 ? Math.round(((day.hrv - base) / base) * 100) : 0;
}

function partOfDay(now: Date): "morning" | "midday" | "evening" {
  const h = now.getHours();
  if (h < 11) return "morning";
  if (h < 17) return "midday";
  return "evening";
}

// ---------------------------------------------------------------- greeting subline
/**
 * One contextual health status sentence for the header, derived from time of
 * day + the most salient signal (sleep / HRV / stress / yesterday's load) and a
 * short trailing weather clause when available. Deterministic.
 */
export function buildGreetingSubline(args: {
  now: Date;
  day: DayMetrics;
  hist: DayMetrics[];
  score: ScoreResult;
  hp: HealthProfile;
  weather: WeatherData | null;
}): string {
  const { now, day, hist, score, hp, weather } = args;
  const part = partOfDay(now);
  const sleepH = Math.round((day.sleepDuration / 60) * 10) / 10;
  const dHrv = hrvDeltaPct(day, hist);
  const stress = day.stress;
  const prior = hist.length >= 2 ? hist[hist.length - 2] : undefined;

  let base: string;
  if (part === "morning") {
    if (sleepH > 0 && sleepH < 6.5) {
      base = `Nur ${sleepH} h Schlaf — heute hat Erholung Priorität.`;
    } else if (dHrv <= -8) {
      base = `HRV ${dHrv} % unter Baseline — starte heute bewusst ruhig.`;
    } else if (sleepH >= 7.5 && dHrv >= 0) {
      base = `${sleepH} h Schlaf, HRV stabil — starke Basis für heute.`;
    } else {
      base = `${sleepH} h Schlaf — solide Grundlage für deinen Tag.`;
    }
  } else if (part === "midday") {
    if (stress >= 4) {
      base = "Stress ist erhöht — plane bewusst eine kurze Pause ein.";
    } else if (isWorkdayToday(hp, now)) {
      base = `Fokusfenster läuft — Arbeit bis ${hp.work.workEnd}, dann Erholung.`;
    } else {
      base = "Energie steht — nutze dein produktivstes Fenster.";
    }
  } else {
    const trainedHard = (prior?.trainingLoad ?? 0) >= 90 || day.trainingLoad >= 90;
    if (trainedHard) {
      base = "Intensiver Tag — Wind-Down & Schlafroutine jetzt vorbereiten.";
    } else if (stress >= 4) {
      base = "Lass den Tag ruhig ausklingen — Koffein-Stopp beachten.";
    } else {
      base = "Tag ausklingen lassen — Schlaf ist dein bester Score-Hebel.";
    }
  }

  // limiting-pillar colouring if nothing more salient fired
  const limiting = score.drivers.find((d) => d.direction === "negative");
  if (
    limiting &&
    part === "midday" &&
    stress < 4 &&
    !isWorkdayToday(hp, now)
  ) {
    base = `${PILLAR_META[limiting.pillar].label} limitiert heute — ${limiting.title}.`;
  }

  const w = weatherSummary(weather);
  return w ? `${base} · ${w}` : base;
}

// ---------------------------------------------------------------- main insight
export interface MainInsightConnection {
  to: PillarKey;
  text: string;
  route: string;
}

export interface MainInsight {
  headline: string;
  body: string;
  connections: MainInsightConnection[];
}

const CONNECTION_TEXT: Record<PillarKey, MainInsightConnection[]> = {
  recover: [
    { to: "move", text: "Erholung steuert deine heutige Belastbarkeit", route: "/pillar/move" },
    { to: "mind", text: "Schlaf trägt Fokus & Stressresistenz", route: "/pillar/mind" },
  ],
  move: [
    { to: "recover", text: "Trainingslast bestimmt deinen Erholungsbedarf", route: "/pillar/recover" },
    { to: "fuel", text: "Bewegung erhöht deinen Protein- & Energiebedarf", route: "/pillar/fuel" },
  ],
  fuel: [
    { to: "recover", text: "Mahlzeiten-Timing beeinflusst deinen Schlaf", route: "/pillar/recover" },
    { to: "move", text: "Ernährung treibt deine Trainingsqualität", route: "/pillar/move" },
  ],
  mind: [
    { to: "recover", text: "Mentale Last verschlechtert die Schlafqualität", route: "/pillar/recover" },
    { to: "fuel", text: "Stress verändert dein Ess- & Koffeinverhalten", route: "/pillar/fuel" },
  ],
};

/**
 * A single combined cross-pillar insight: which pillar leads today, how it
 * pulls the others, and two tappable connections. Derived from the score's
 * limiting driver (falls back to the weakest pillar).
 */
export function buildMainInsight(args: {
  day: DayMetrics;
  hist: DayMetrics[];
  score: ScoreResult;
}): MainInsight {
  const { day, hist, score } = args;
  const pillars: PillarKey[] = ["recover", "move", "fuel", "mind"];
  const sorted = [...pillars].sort(
    (a, b) => score.pillars[a].score - score.pillars[b].score,
  );
  const weakest = sorted[0];
  const strongest = sorted[sorted.length - 1];

  const limiting = score.drivers.find((d) => d.direction === "negative");
  const lead: PillarKey = limiting ? limiting.pillar : weakest;

  const leadLabel = PILLAR_META[lead].label;
  const strongLabel = PILLAR_META[strongest].label;
  const dHrv = hrvDeltaPct(day, hist);
  const sleepH = Math.round((day.sleepDuration / 60) * 10) / 10;

  let detail: string;
  switch (lead) {
    case "recover":
      detail = `${sleepH} h Schlaf und HRV ${dHrv >= 0 ? "+" : ""}${dHrv} % gegenüber Baseline ziehen heute Move und Mind mit. `;
      break;
    case "move":
      detail = `Deine Trainingslast (${Math.round(day.trainingLoad)}) bestimmt heute deinen Erholungs- und Energiebedarf. `;
      break;
    case "fuel": {
      const gap = Math.max(0, Math.round(day.proteinTarget - day.protein));
      detail = gap > 0
        ? `Dir fehlen noch ${gap} g Protein — das bremst Recovery und Trainingsqualität. `
        : `Dein Fuel-Timing entscheidet heute über Schlaf und Trainingsqualität. `;
      break;
    }
    case "mind":
      detail = `Mentale Last (Stress ${day.stress}/5) wirkt heute direkt auf Schlaf und Essverhalten. `;
      break;
  }

  const headline = limiting
    ? `${leadLabel} führt heute deinen Score`
    : `${leadLabel} ist heute dein Hebel`;

  const body =
    detail +
    `${strongLabel} (${Math.round(score.pillars[strongest].score)}) ist deine Stärke — nutze sie, um ${leadLabel} (${Math.round(score.pillars[lead].score)}) gezielt zu heben.`;

  return { headline, body, connections: CONNECTION_TEXT[lead] };
}

// ---------------------------------------------------------------- one action
export interface OneAction {
  id: string; // stable per pillar+date so the check survives reloads
  pillar: PillarKey;
  title: string; // the single most important action
  measurable: string; // concrete, measurable target
  lever: string; // which score lever it moves
  icon: string;
  route: string;
  /** True when today's data already satisfies the target. */
  alreadyDone: boolean;
}

/**
 * The one action that matters most today: derived from the limiting pillar
 * (falls back to the weakest), with a concrete measurable target and the exact
 * score lever it moves. Deterministic.
 */
export function buildOneAction(args: {
  day: DayMetrics;
  score: ScoreResult;
  load: "reduce" | "maintain" | "build";
  hp: HealthProfile;
}): OneAction {
  const { day, score, load, hp } = args;
  const pillars: PillarKey[] = ["recover", "move", "fuel", "mind"];
  const weakest = [...pillars].sort(
    (a, b) => score.pillars[a].score - score.pillars[b].score,
  )[0];
  const limiting = score.drivers.find((d) => d.direction === "negative");
  const pillar: PillarKey = limiting ? limiting.pillar : weakest;

  let title: string;
  let measurable: string;
  let lever: string;
  let icon: string;
  let route: string;
  let alreadyDone = false;

  switch (pillar) {
    case "recover": {
      const bed = hp.recovery.bedtime || "23:00";
      title = "Heute früher zur Ruhe kommen";
      measurable = `Vor ${bed} im Bett — Schlaffenster sichern`;
      lever = "Recover · Schlafdauer";
      icon = "moon";
      route = "/pillar/recover?tab=plan";
      break;
    }
    case "move": {
      if (load === "reduce") {
        title = "Belastung heute bewusst zurücknehmen";
        measurable = "Nur Zone 2, max. 45 Min";
        alreadyDone = day.trainingLoad > 0 && day.trainingLoad <= 70;
      } else if (load === "build") {
        title = "Eine Schlüsseleinheit setzen";
        measurable = "1 Qualitätseinheit bei RPE 7";
        alreadyDone = day.trainingLoad >= 90;
      } else {
        title = "In Bewegung bleiben";
        measurable = "8.000 Schritte erreichen";
        alreadyDone = day.steps >= 8000;
      }
      lever = "Move · Belastungssteuerung";
      icon = "activity";
      route = "/pillar/move?tab=track";
      break;
    }
    case "fuel": {
      const gap = Math.max(0, Math.round(day.proteinTarget - day.protein));
      title = "Proteinziel heute schließen";
      measurable = gap > 0 ? `Noch +${gap} g Protein` : "Proteinziel erreicht — halten";
      lever = "Fuel · Proteinzufuhr";
      icon = "plus-circle";
      route = "/pillar/fuel?tab=track";
      alreadyDone = gap === 0;
      break;
    }
    case "mind": {
      title = "Nervensystem herunterfahren";
      measurable = "10 Min Atemübung (Box 4-4-4-4)";
      lever = "Mind · Stress & Fokus";
      icon = "wind";
      route = "/breathwork";
      alreadyDone = day.breathworkDone;
      break;
    }
  }

  return {
    id: `${score.date}:${pillar}`,
    pillar,
    title,
    measurable,
    lever,
    icon,
    route,
    alreadyDone,
  };
}

// ---------------------------------------------------------------- profile timeline
export interface TimelineRow {
  id: string;
  time: string; // "HH:MM"
  icon: string;
  label: string;
  route: string;
}

/**
 * Profile-aware day timeline (Aufstehen → Frühstück → Fokus → Koffein-Cutoff →
 * Training → Mahlzeiten → Bewegungspause → Mind-Check-in → Schlafroutine).
 * Built from onboarding profile (sleep/work/nutrition/training) + caffeine
 * engine. Deterministic; sorted by time.
 */
export function buildProfileTimeline(args: {
  hp: HealthProfile;
  day: DayMetrics;
  recoverScore: number;
  now: Date;
}): TimelineRow[] {
  const { hp, day, recoverScore, now } = args;
  const rows: TimelineRow[] = [];
  const wake = hp.recovery.wakeTime || "06:30";
  const bedtime = hp.recovery.bedtime || "23:00";
  const workday = isWorkdayToday(hp, now);
  const caf = caffeineModel(day, recoverScore);

  rows.push({ id: "wake", time: wake, icon: "sunrise", label: "Aufstehen & Tageslicht", route: "/pillar/recover" });

  if (hp.nutrition.eatsBreakfast) {
    rows.push({ id: "breakfast", time: addMin(wake, 40), icon: "coffee", label: "Frühstück — Protein zuerst", route: "/pillar/fuel?tab=track" });
  }

  const focusStart = workday ? hp.work.workStart || "09:00" : "09:30";
  rows.push({ id: "focus", time: focusStart, icon: "target", label: "Fokus-Fenster", route: "/focus" });

  rows.push({ id: "lunch", time: "12:30", icon: "plus-circle", label: "Mittagessen — ausgewogen", route: "/pillar/fuel?tab=track" });

  // Caffeine cutoff (engine-derived)
  rows.push({ id: "caffeine", time: caf.cutoff, icon: "coffee", label: `Koffein-Stopp (${caf.cutoff})`, route: "/pillar/recover?tab=plan" });

  // Training window from preferred time
  const pref = hp.training.preferredTime || hp.work.preferredTrainingTime || "abends";
  const trainStart =
    pref === "morgens" ? addMin(wake, 60)
      : pref === "mittags" ? "12:45"
        : pref === "abends" ? "18:00"
          : "17:30";
  rows.push({ id: "training", time: trainStart, icon: "activity", label: `Training (${hp.training.sessionDurationMin} Min)`, route: "/pillar/move?tab=track" });

  // Movement break for sedentary jobs / home office
  if (hp.activity.jobStrain === "sitzend") {
    rows.push({ id: "break", time: "15:00", icon: "wind", label: "Bewegungspause — 5 Min gehen", route: "/pillar/move" });
  }

  rows.push({ id: "dinner", time: "19:00", icon: "plus-circle", label: "Abendessen — früh & leicht", route: "/pillar/fuel?tab=track" });
  rows.push({ id: "mind", time: "20:30", icon: "moon", label: "Mind-Check-in", route: "/checkin" });
  rows.push({ id: "winddown", time: addMin(bedtime, -45), icon: "moon", label: "Schlafroutine starten", route: "/pillar/recover?tab=plan" });

  return rows.sort((a, b) => timeToMin(a.time) - timeToMin(b.time));
}

// ---------------------------------------------------------------- coach quick-questions
export interface CoachQuickQuestion {
  label: string; // short chip label
  question: string; // full question sent to the coach
}

/** Up to 4 contextual coach questions derived from score + time + weather. */
export function coachQuickQuestions(args: {
  score: ScoreResult;
  now: Date;
  weather: WeatherData | null;
}): CoachQuickQuestion[] {
  const { score, now, weather } = args;
  const out: CoachQuickQuestion[] = [];

  out.push({
    label: "Warum dieser Score?",
    question: `Warum ist mein Score heute ${Math.round(score.total)}?`,
  });

  const limiting = score.drivers.find((d) => d.direction === "negative");
  if (limiting) {
    out.push({
      label: `${PILLAR_META[limiting.pillar].label} verbessern`,
      question: `Wie verbessere ich heute ${PILLAR_META[limiting.pillar].label}?`,
    });
  }

  const h = now.getHours();
  if (h >= 11 && h < 14) {
    out.push({ label: "Was essen?", question: "Was sollte ich jetzt zum Mittagessen essen?" });
  } else if (h >= 17 && h < 21) {
    out.push({ label: "Abend optimieren", question: "Wie optimiere ich meinen Abend für besseren Schlaf?" });
  }

  if (weather) {
    const dry = weather.weatherCode <= 3;
    out.push({
      label: dry ? "Draußen trainieren?" : "Indoor-Training?",
      question: dry
        ? `Bei ${weather.temperature} °C ${weather.condition} — soll ich heute draußen trainieren?`
        : `Es ist ${weather.condition} — wie trainiere ich heute am besten drinnen?`,
    });
  }

  return out.slice(0, 4);
}
