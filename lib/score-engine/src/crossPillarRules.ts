// FoodLoop Cross-Pillar Rulebook (Kap. 10) — named signal clusters that link
// data across pillars in a way no single-pillar engine would surface.
// Every rule follows the same chain: Beobachtung -> Hypothese -> Effekt ->
// Empfehlung. Rules are pure/deterministic and never invent data — they only
// re-read values already computed by the pillar engines.
//
// Note on "viele Termine" (busy-calendar) signals: DayMetrics has no calendar
// integration, so any rule that references a busy day proxies it with the
// closest available signals (low steps + high subjective stress).

import { DayMetrics, CrossPillarSignal, PillarKey, PillarResult } from "./types";

function metricRaw(pillars: Record<PillarKey, PillarResult>, pillar: PillarKey, key: string) {
  return pillars[pillar].metrics.find((m) => m.key === key)?.rawValue;
}

/**
 * Rule 1 — Schlaf + HRV + Ruhepuls -> Move-Cap.
 * Poor sleep combined with a depressed HRV and elevated resting HR is a
 * classic autonomic-fatigue signature: training hard on top of it raises
 * injury/illness risk without a fitness payoff.
 */
function sleepHrvRhrMoveCap(
  day: DayMetrics,
  pillars: Record<PillarKey, PillarResult>,
): CrossPillarSignal | null {
  const hrvZ = pillars.recover.metrics.find((m) => m.key === "hrv")?.z ?? 0;
  const rhrZ = pillars.recover.metrics.find((m) => m.key === "resting_hr")?.z ?? 0;
  const poorSleep = day.sleepDuration < 400 || day.sleepEfficiency < 80;
  const depressedHrv = hrvZ < -0.8;
  const elevatedRhr = rhrZ > 0.8;
  if (!(poorSleep && depressedHrv && elevatedRhr)) return null;
  return {
    id: "sleep_hrv_rhr_move_cap",
    observation: `Schlafdauer ${Math.round(day.sleepDuration)} min bei ${Math.round(day.sleepEfficiency)} % Effizienz, HRV unter und Ruhepuls über deiner Baseline.`,
    hypothesis: "Deutet auf unvollständige autonome Erholung hin (Schlaf + HRV + Ruhepuls stimmen überein).",
    pillarsAffected: ["recover", "move"],
    effect: "Move wird auf Zone 1/2 begrenzt, intensive Einheiten werden für heute nicht empfohlen.",
    recommendation: "Heute lockere Bewegung oder Mobility statt intensivem Training, früh schlafen gehen.",
  };
}

/**
 * Rule 2 — Kaloriendefizit + hohe Trainingslast + gedrückte Stimmung -> Fuel-Penalty.
 * A meaningful energy deficit while training load is high and mood is low is
 * a common under-fueling pattern; the diet needs to loosen before load can.
 */
function deficitLoadMoodFuelPenalty(
  day: DayMetrics,
  pillars: Record<PillarKey, PillarResult>,
): CrossPillarSignal | null {
  const calDeficitPct = (day.calorieTarget - day.calories) / (day.calorieTarget || 1);
  const acwr = Number(metricRaw(pillars, "move", "acwr") ?? 1);
  const highLoad = acwr > 1.15;
  const lowMood = day.mood <= 2;
  const meaningfulDeficit = calDeficitPct > 0.15;
  if (!(meaningfulDeficit && highLoad && lowMood)) return null;
  return {
    id: "deficit_load_mood_fuel_penalty",
    observation: `Kalorien ${Math.round(calDeficitPct * 100)} % unter Ziel bei erhöhter Trainingslast (ACWR ${acwr.toFixed(2)}) und gedrückter Stimmung.`,
    hypothesis: "Möglicherweise Unterversorgung relativ zur aktuellen Belastung (Energieverfügbarkeit zu niedrig).",
    pillarsAffected: ["fuel", "move", "mind"],
    effect: "Fuel-Score wird als weniger belastbar bewertet, aggressive Diät-Empfehlungen werden unterdrückt.",
    recommendation: "Kalorienziel heute anheben, keine weitere Reduktion, Trainingslast vorübergehend stabil halten.",
  };
}

/**
 * Rule 3 — Wenig Bewegung + hoher Stress (proxy für volle Termine) -> Micro-Workout.
 * When steps are low and stress is high, a full training session is
 * unrealistic; a tiny, frictionless movement snack is the higher-feasibility
 * intervention.
 */
function busyStressLowMoveMicroWorkout(
  day: DayMetrics,
  pillars: Record<PillarKey, PillarResult>,
): CrossPillarSignal | null {
  const lowMove = day.steps < 4000 && day.activeMinutes < 15;
  const highStress = day.stress >= 4;
  if (!(lowMove && highStress)) return null;
  return {
    id: "busy_stress_low_move_micro_workout",
    observation: `Nur ${day.steps.toLocaleString("de-DE")} Schritte und ${day.activeMinutes} aktive Minuten bei Stress ${day.stress}/5.`,
    hypothesis: "Vermutlich ein dicht getakteter Tag ohne Raum für längere Bewegungseinheiten.",
    pillarsAffected: ["move", "mind"],
    effect: "Statt eines vollen Trainingsblocks wird ein 5-10 Min Micro-Workout priorisiert.",
    recommendation: "5-10 Min Micro-Workout (Treppen, kurzer Spaziergang, Mobility) zwischen zwei Terminen einschieben.",
  };
}

const RULES: ((day: DayMetrics, pillars: Record<PillarKey, PillarResult>) => CrossPillarSignal | null)[] = [
  sleepHrvRhrMoveCap,
  deficitLoadMoodFuelPenalty,
  busyStressLowMoveMicroWorkout,
];

/** Evaluate the full cross-pillar rulebook against today's computed pillars. */
export function evaluateCrossPillarRules(
  day: DayMetrics,
  pillars: Record<PillarKey, PillarResult>,
): CrossPillarSignal[] {
  return RULES.map((rule) => rule(day, pillars)).filter((s): s is CrossPillarSignal => s !== null);
}
