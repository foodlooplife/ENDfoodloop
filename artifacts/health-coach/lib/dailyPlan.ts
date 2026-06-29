// FoodLoop deterministic AI "Today" operating plan.
//
// Answers a single question — "Was soll ich heute tun?" — by composing the
// existing deterministic pillar engines into one ordered daily plan:
//   • Tagesziel + Last-Direktive (reduce / halten / steigern)
//   • je eine Recover/Move/Fuel/Mind-Empfehlung mit kurzem Grund + Route
//   • Tagesablauf: Trainingsfenster, Mahlzeiten, Koffein-Stopp, Wasserziel,
//     Supplement, Fokus-Fenster, Social-Media-Stopp, Schlafenszeit
//   • Warnungen (Belastung / Überlastung / Schlafschuld / mentale Last)
//
// Everything is derived from existing demo metrics + the day's check-in, so the
// plan is fully deterministic and recomputes live when the score moves. No
// invented metrics, no integrations. Wording stays medically safe (Hinweise,
// keine Diagnosen).

import { PILLAR_META } from "./scoreEngine";
import {
  caffeineModel,
  chronoNutrition,
  cognitiveForecast,
  dopamineState,
  injuryRisk,
  burnoutRisk,
  loadStatus,
  mentalNextAction,
  micronutrients,
  recoveryReadiness,
  supplementIntelligence,
  trainingCalibration,
} from "./pillarEngines";
import { macroTargets } from "./fuelPlanner";
import { DayMetrics, PillarKey, ScoreResult, WeatherContext } from "./types";

/** Minimal info from a purchased product needed to inject a schedule row. */
export interface PurchasedScheduleItem {
  id: string;
  name: string;
  dosageLabel?: string;
  takingTime?: string;
  usageInstructions: string;
  pillar: PillarKey;
}

// ---------------------------------------------------------------- helpers
function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** Human-friendly hour+minute, e.g. 95 → "1 h 35 Min". */
function fmtHM(min: number): string {
  const m = Math.round(Math.abs(min));
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (h <= 0) return `${mm} Min`;
  if (mm === 0) return `${h} h`;
  return `${h} h ${mm} Min`;
}

/** "HH:MM" → minutes since midnight. */
function timeToMin(t: string): number {
  const [h, m] = t.split(":").map((x) => parseInt(x, 10));
  return (h || 0) * 60 + (m || 0);
}

/** minutes since midnight → "HH:MM". */
function minToTime(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

// ---------------------------------------------------------------- weather helpers

/**
 * True when conditions are severe enough to warrant an indoor alternative
 * (storm / heavy rain / extreme heat ≥ 33 °C).
 */
function isIndoorCondition(w: WeatherContext): boolean {
  return (
    w.condition === "storm" ||
    w.condition === "rain" ||
    w.temperatureCelsius >= 33
  );
}

/**
 * True when heat warrants distance/intensity reduction but outdoor is still
 * possible (28–32 °C).
 */
function isHeatReduced(w: WeatherContext): boolean {
  return w.temperatureCelsius >= 28 && w.temperatureCelsius < 33;
}

/**
 * True when extreme cold (≤ −5 °C) requires a modified warm-up approach.
 */
function isExtremeCold(w: WeatherContext): boolean {
  return w.temperatureCelsius <= -5;
}

// ---------------------------------------------------------------- types
export type PlanRowKind = "pillar" | "schedule" | "warning";

/** One actionable line in the operating plan: action + short why + deep link. */
export interface DailyPlanRow {
  id: string;
  kind: PlanRowKind;
  icon: string; // Feather icon name
  label: string; // short action / title
  reason: string; // short "why" — e.g. "HRV 11 % unter Baseline → Zone 2"
  time?: string; // optional schedule time / window
  pillar?: PillarKey;
  route: string; // deep link target (pillar / protocol / detail)
}

export type LoadDirective = "reduce" | "maintain" | "build";

/** Weather badge attached to the Move row when a weather-driven adaptation is active. */
export interface WeatherAdaptation {
  active: boolean;
  badge: string; // short chip text, e.g. "35 °C · Indoor empfohlen"
  icon: string; // Feather icon name
}

export interface DailyOperatingPlan {
  date: string;
  goal: string; // Tagesziel headline
  goalDetail: string; // one-line explanation
  load: LoadDirective;
  loadLabel: string; // "Last reduzieren" | "Last halten" | "Last steigern"
  loadIcon: string; // Feather icon
  limitingPillar: PillarKey | null;
  pillarRows: DailyPlanRow[]; // exactly 4: recover, move, fuel, mind
  scheduleRows: DailyPlanRow[]; // training, meals, caffeine, water, …
  warnings: DailyPlanRow[];
  weatherAdaptation: WeatherAdaptation;
}

// ---------------------------------------------------------------- builder
const WATER_TARGET_L = 2.5;

/**
 * Build the deterministic daily operating plan. `hist` INCLUDES today as its
 * last element (FoodLoop history contract); the engines below already respect
 * that, and HRV baselines here EXCLUDE today before comparing today against it.
 *
 * `weather` is optional — when absent the plan behaves exactly as before.
 * When present, extreme conditions adjust the Move recommendation and the
 * Trainingsfenster schedule row.
 */
export function buildDailyOperatingPlan(
  day: DayMetrics,
  hist: DayMetrics[],
  score: ScoreResult,
  goal: string,
  weather?: WeatherContext,
  purchasedSupplements?: PurchasedScheduleItem[],
): DailyOperatingPlan {
  const recoverScore = score.pillars.recover.score;

  const limiting = score.drivers.find((d) => d.direction === "negative") ?? null;
  const limitingPillar = limiting ? limiting.pillar : null;

  // --- engines (all deterministic) ---
  const calib = trainingCalibration(day, hist, recoverScore);
  const readiness = recoveryReadiness(day, hist, recoverScore);
  const load = loadStatus(day, hist);
  const caf = caffeineModel(day, recoverScore);
  const chrono = chronoNutrition(day);
  const macros = macroTargets(day, goal);
  const cog = cognitiveForecast(day, hist);
  const dop = dopamineState(day);
  const supps = supplementIntelligence(day, micronutrients(day));
  const mind = mentalNextAction(day, hist, recoverScore);
  const injury = injuryRisk(day, hist);
  const burnout = burnoutRisk(day, hist);

  // HRV vs. baseline (exclude today), as a percentage — the "HRV X % unter
  // Baseline" phrasing the plan leans on.
  const priorHist = hist.length >= 2 ? hist.slice(0, -1) : hist;
  const hrvBase = mean(priorHist.slice(-30).map((d) => d.hrv)) || day.hrv;
  const hrvDeltaPct = hrvBase > 0 ? Math.round(((day.hrv - hrvBase) / hrvBase) * 100) : 0;

  // --- load directive ---
  const directive: LoadDirective =
    calib.capLevel === 1 ? "reduce" : calib.capLevel === 3 ? "build" : "maintain";
  const loadLabel =
    directive === "reduce"
      ? "Last reduzieren"
      : directive === "build"
        ? "Last steigern"
        : "Last halten";
  const loadIcon =
    directive === "reduce" ? "trending-down" : directive === "build" ? "trending-up" : "minus";

  const limitingLabel = limitingPillar ? PILLAR_META[limitingPillar].label : null;
  let goalHeadline: string;
  let goalDetail: string;
  if (directive === "reduce") {
    goalHeadline = "Heute zählt Erholung";
    goalDetail = `${limitingLabel ?? "Recover"} limitiert dich — nimm die Belastung bewusst zurück und tanke dein System auf.`;
  } else if (directive === "build") {
    goalHeadline = "Heute Leistung abrufen";
    goalDetail = `Deine Bereitschaft ist hoch (Score ${score.total}) — du kannst heute eine Schlüsseleinheit setzen.`;
  } else {
    goalHeadline = "Heute Qualität halten";
    goalDetail = limitingLabel
      ? `${limitingLabel} hält dich etwas zurück — saubere, kontrollierte Routine statt Maximallast.`
      : "Deine Systeme sind in Balance — halte das Niveau mit Konstanz.";
  }

  // --- pillar recommendations (exactly 4) ---
  // Recover
  let recoverReason: string;
  if (hrvDeltaPct <= -5) recoverReason = "Herz-Rhythmus heute niedriger als gewohnt — sanft bleiben";
  else if (readiness.rhrDelta >= 3) recoverReason = "Ruhepuls heute etwas erhöht — mehr Regeneration nötig";
  else if (readiness.sleepDebtMin >= 120) recoverReason = "Schlaf der letzten Woche noch nicht aufgeholt";
  else if (hrvDeltaPct >= 5) recoverReason = "Herz-Rhythmus besser als gewohnt — guter Start";
  else recoverReason = "Erholung ist stabil — Rhythmus beibehalten";
  const recoverLabel =
    readiness.band === "niedrig"
      ? "Erholungstag: Sanft bewegen und früh schlafen"
      : readiness.band === "mittel"
        ? "Aktive Erholung einplanen"
        : "Regeneration auf Kurs halten";

  // Move — base labels from calibration, then weather overlay
  let moveLabel =
    calib.capLevel === 1
      ? "Locker: Spaziergang oder Mobility"
      : calib.capLevel === 2
        ? "Moderate, kontrollierte Einheit"
        : "Anspruchsvolles Training heute möglich";
  let moveReason =
    calib.capLevel === 1
      ? "Dein Körper braucht heute Pause — leichte Bewegung genügt"
      : calib.capLevel === 2
        ? "Gute Voraussetzungen, aber noch nicht auf dem Höchststand"
        : "Erholung und Form stimmen — du kannst Gas geben";

  // Weather-driven Move adaptation
  const weatherActive =
    weather != null &&
    (isIndoorCondition(weather) || isHeatReduced(weather) || isExtremeCold(weather));
  const temp = weather?.temperatureCelsius ?? null;

  if (weather != null && isIndoorCondition(weather)) {
    // Extreme: full indoor switch
    if (weather.condition === "storm") {
      moveLabel = "Indoor-Einheit: Mobility oder Kraft";
      moveReason = `Sturm draußen — sicher drinnen trainieren`;
    } else if (weather.condition === "rain") {
      moveLabel = "Indoor-Einheit empfohlen";
      moveReason = `Starker Regen — Outdoor-Lauf auf Indoor-Einheit umstellen`;
    } else {
      // heat ≥ 33 °C
      moveLabel = "Indoor-Einheit: ${temp} °C draußen".replace("${temp}", String(temp));
      moveReason = `${temp} °C — Outdoor-Lauf heute zu heiß; Indoor oder Mobility`;
    }
  } else if (weather != null && isHeatReduced(weather)) {
    // Moderate heat: reduce intensity
    moveLabel =
      calib.capLevel >= 2
        ? `Verkürzte Einheit bei ${temp} °C — frühmorgens oder abends`
        : moveLabel;
    moveReason = `${temp} °C — Distanz und Intensität reduziert; Training vor 09:00 oder nach 19:00`;
  } else if (weather != null && isExtremeCold(weather)) {
    moveLabel =
      calib.capLevel >= 2 ? `Verlängerte Aufwärmphase bei ${temp} °C` : moveLabel;
    moveReason = `${temp} °C — Aufwärmen verlängern, winddichte Kleidung, Intensität moderat halten`;
  }

  // Build weather badge string (shown in OperatingPlan on the Move row)
  let weatherBadge = "";
  let weatherBadgeIcon = "thermometer";
  if (weather != null && isIndoorCondition(weather)) {
    if (weather.condition === "storm")
      weatherBadge = `Sturm · Indoor empfohlen`;
    else if (weather.condition === "rain")
      weatherBadge = `Regen · Indoor empfohlen`;
    else
      weatherBadge = `${temp} °C · Indoor empfohlen`;
    weatherBadgeIcon = weather.condition === "storm" ? "cloud-lightning" : weather.condition === "rain" ? "cloud-rain" : "thermometer";
  } else if (weather != null && isHeatReduced(weather)) {
    weatherBadge = `${temp} °C · Intensität reduziert`;
    weatherBadgeIcon = "thermometer";
  } else if (weather != null && isExtremeCold(weather)) {
    weatherBadge = `${temp} °C · Aufwärmen verlängern`;
    weatherBadgeIcon = "thermometer";
  }

  // Fuel
  let fuelLabel: string;
  let fuelReason: string;
  if (macros.remainingProtein > 15) {
    fuelLabel = "Protein priorisieren";
    fuelReason = `Noch ${macros.remainingProtein} g Protein bis zum Tagesziel`;
  } else if (day.mealTimingScore < 60) {
    fuelLabel = "Früher zu Abend essen";
    fuelReason = "Zu spätes Essen stört den Tiefschlaf — Küche früher schließen";
  } else {
    fuelLabel = "Ausgewogen essen";
    fuelReason = "Ernährung und Mahlzeiten-Timing sind heute auf Kurs";
  }

  // Mind
  let mindReason: string;
  switch (mind.key) {
    case "breath":
      mindReason = "Stress heute erhöht — eine kurze Pause macht den Unterschied";
      break;
    case "nsdr":
      mindReason = "Erholung gering — kurze Entspannungsübung gibt neue Energie";
      break;
    case "calm":
      mindReason = "Stimmung heute gedrückt — ruhige Routine hilft wieder in die Balance";
      break;
    case "focus":
      mindReason = "Fokus eingeschränkt — ein strukturierter Block bringt Klarheit";
      break;
    default:
      mindReason = "Zustand stabil — Bewegung hält die Klarheit";
  }

  const pillarRows: DailyPlanRow[] = [
    {
      id: "pillar-recover",
      kind: "pillar",
      icon: PILLAR_META.recover.icon,
      label: recoverLabel,
      reason: recoverReason,
      pillar: "recover",
      route: "/pillar/recover",
    },
    {
      id: "pillar-move",
      kind: "pillar",
      icon: PILLAR_META.move.icon,
      label: moveLabel,
      reason: moveReason,
      pillar: "move",
      route: "/pillar/move",
    },
    {
      id: "pillar-fuel",
      kind: "pillar",
      icon: PILLAR_META.fuel.icon,
      label: fuelLabel,
      reason: fuelReason,
      pillar: "fuel",
      route: "/pillar/fuel",
    },
    {
      id: "pillar-mind",
      kind: "pillar",
      icon: PILLAR_META.mind.icon,
      label: mind.title,
      reason: mindReason,
      pillar: "mind",
      route: mind.href,
    },
  ];

  // --- schedule (Tagesablauf) ---
  // Training window: default is based on calibration; shift for weather extremes.
  let trainingTime = calib.capLevel === 1 ? "Sanft, vormittags" : "16:30–18:00";
  let trainingReason =
    calib.capLevel === 1
      ? "Niedrige Bereitschaft → heute kein Leistungsfenster"
      : "Körpertemperatur & Kraftleistung am späten Nachmittag am höchsten";

  if (weather != null && isIndoorCondition(weather)) {
    if (weather.condition === "storm") {
      trainingTime = "Indoor, flexibel";
      trainingReason = "Sturm — kein Outdoor-Training; Indoor-Einheit zu einer beliebigen Uhrzeit";
    } else if (weather.condition === "rain") {
      trainingTime = "Indoor, 09:00–11:00";
      trainingReason = "Regen — Indoor-Einheit am Vormittag, Outdoor-Fenster ggf. abends prüfen";
    } else {
      // extreme heat ≥ 33 °C
      trainingTime = "06:00–08:00 oder 20:00+";
      trainingReason = `${weather.temperatureCelsius} °C — Mittagshitze (11–19 Uhr) meiden; nur sehr früh oder spätabends outdoor`;
    }
  } else if (weather != null && isHeatReduced(weather)) {
    trainingTime = "06:30–08:30 oder 19:00–20:30";
    trainingReason = `${weather.temperatureCelsius} °C — 11–17 Uhr meiden; Training in die kühleren Randstunden verlagern`;
  } else if (weather != null && isExtremeCold(weather)) {
    trainingTime = calib.capLevel === 1 ? "Sanft, drinnen" : "11:00–14:00";
    trainingReason = `${weather.temperatureCelsius} °C — Kälte: Mittagsfenster bevorzugen, Aufwärmzeit verdoppeln`;
  }

  const waterRemaining = Math.max(0, Math.round((WATER_TARGET_L - day.hydration) * 10) / 10);
  const waterReason =
    waterRemaining > 0
      ? `Noch ${waterRemaining.toFixed(1)} L bis zum Ziel`
      : `Ziel erreicht (${day.hydration.toFixed(1)} L)`;

  const topSupp = supps[0];
  const socialCutoffMin = timeToMin(caf.bedtime) - 90;

  const scheduleRows: DailyPlanRow[] = [
    {
      id: "sch-training",
      kind: "schedule",
      icon: "activity",
      label: "Trainingsfenster",
      reason: trainingReason,
      time: trainingTime,
      pillar: "move",
      route: "/pillar/move",
    },
    {
      id: "sch-meals",
      kind: "schedule",
      icon: "clock",
      label: "Mahlzeiten-Fenster",
      reason: `Essfenster ~${chrono.eatingWindowH} h, letzte Mahlzeit ${chrono.lastMealGapH} h vor dem Schlafen`,
      time: `${chrono.meals[0].time} · ${chrono.meals[1].time} · ${chrono.meals[3].time}`,
      pillar: "fuel",
      route: "/pillar/fuel",
    },
    {
      id: "sch-focus",
      kind: "schedule",
      icon: "target",
      label: "Deep-Work-Fenster",
      reason: `Kognitive Spitze ~${cog.peakHour}:00, Nachmittagstief ~${cog.dipHour}:00`,
      time: cog.peakWindow,
      pillar: "mind",
      route: "/pillar/mind",
    },
    {
      id: "sch-water",
      kind: "schedule",
      icon: "droplet",
      label: "Wasserziel",
      reason: waterReason,
      time: `${WATER_TARGET_L.toFixed(1)} L`,
      pillar: "fuel",
      route: "/pillar/fuel",
    },
    {
      id: "sch-caffeine",
      kind: "schedule",
      icon: "coffee",
      label: "Koffein-Stopp",
      reason: `Halbwertszeit ~${caf.halfLifeH} h → bis zur Schlafenszeit abgebaut`,
      time: caf.cutoff,
      pillar: "recover",
      route: "/pillar/recover",
    },
    {
      id: "sch-supplement",
      kind: "schedule",
      icon: "plus-circle",
      label: topSupp ? `Supplement: ${topSupp.name}` : "Supplemente",
      reason: topSupp ? `${topSupp.reason} (${topSupp.timing})` : "Keine Lücken — keine Ergänzung nötig",
      time: topSupp ? `Evidenz: ${topSupp.evidence}` : undefined,
      pillar: "fuel",
      route: "/pillar/fuel",
    },
    {
      id: "sch-social",
      kind: "schedule",
      icon: "smartphone",
      label: "Social-Media-Stopp",
      reason: `${dop.signals[0]} → 90 Min vor dem Schlaf Schluss`,
      time: minToTime(socialCutoffMin),
      pillar: "mind",
      route: "/pillar/mind",
    },
    {
      id: "sch-bedtime",
      kind: "schedule",
      icon: "moon",
      label: "Schlafenszeit",
      reason:
        readiness.band === "niedrig"
          ? "Niedrige Recovery → heute früher ins Bett"
          : "Gleiche Zeit stabilisiert deinen Rhythmus",
      time: caf.bedtime,
      pillar: "recover",
      route: "/pillar/recover",
    },
  ];

  // --- purchased supplement rows (injected after schedule if product has takingTime) ---
  if (purchasedSupplements && purchasedSupplements.length > 0) {
    for (const p of purchasedSupplements) {
      if (p.takingTime) {
        scheduleRows.push({
          id: `sch-purchased-${p.id}`,
          kind: "schedule",
          icon: "package",
          label: `${p.name}${p.dosageLabel ? ` · ${p.dosageLabel}` : ""}`,
          reason: p.usageInstructions,
          time: p.takingTime,
          pillar: p.pillar,
          route: `/product/${p.id}`,
        });
      }
    }
  }

  // --- warnings (only when a marker is actually elevated) ---
  const warnings: DailyPlanRow[] = [];
  if (injury.level !== "niedrig") {
    warnings.push({
      id: "warn-injury",
      kind: "warning",
      icon: "alert-triangle",
      label: "Erhöhtes Überlastungsrisiko",
      reason: injury.drivers[0] ?? injury.note,
      pillar: "move",
      route: "/pillar/move",
    });
  } else if (load.zone === "hoch") {
    warnings.push({
      id: "warn-load",
      kind: "warning",
      icon: "alert-triangle",
      label: "Belastung steigt zu schnell",
      reason: `ACWR ${load.acwr.toFixed(2)} über Schwelle 1,3`,
      pillar: "move",
      route: "/pillar/move",
    });
  }
  if (readiness.sleepDebtMin >= 180) {
    warnings.push({
      id: "warn-sleepdebt",
      kind: "warning",
      icon: "moon",
      label: "Schlafschuld baut sich auf",
      reason: `${fmtHM(readiness.sleepDebtMin)} über die letzten 7 Nächte`,
      pillar: "recover",
      route: "/pillar/recover",
    });
  }
  if (burnout.level !== "niedrig") {
    warnings.push({
      id: "warn-burnout",
      kind: "warning",
      icon: "alert-triangle",
      label: "Mentale Last steigt",
      reason: burnout.drivers[0] ?? burnout.note,
      pillar: "mind",
      route: "/pillar/mind",
    });
  }

  return {
    date: day.date,
    goal: goalHeadline,
    goalDetail,
    load: directive,
    loadLabel,
    loadIcon,
    limitingPillar,
    pillarRows,
    scheduleRows,
    warnings,
    weatherAdaptation: {
      active: weatherActive,
      badge: weatherBadge,
      icon: weatherBadgeIcon,
    },
  };
}
