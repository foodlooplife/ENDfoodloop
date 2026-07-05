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

/**
 * Rule 4 — Spätes Essen + schlechter Schlaf -> Fuel/Recover-Kopplung.
 * A poor meal-timing score alongside inefficient/short sleep is a classic
 * late-eating-disrupts-sleep pattern that no single pillar would connect.
 */
function lateMealPoorSleep(
  day: DayMetrics,
  _pillars: Record<PillarKey, PillarResult>,
): CrossPillarSignal | null {
  const lateMeals = day.mealTimingScore < 50;
  const poorSleep = day.sleepEfficiency < 85 || day.sleepDuration < 420;
  if (!(lateMeals && poorSleep)) return null;
  return {
    id: "late_meal_poor_sleep",
    observation: `Mahlzeiten-Timing bei ${Math.round(day.mealTimingScore)}/100 und Schlaf mit ${Math.round(day.sleepEfficiency)} % Effizienz.`,
    hypothesis: "Späte letzte Mahlzeit könnte die Schlafqualität mindern (Verdauung vs. Tiefschlaf).",
    pillarsAffected: ["fuel", "recover"],
    effect: "Fuel und Recover werden zusammen betrachtet — Timing zuerst, nicht die Menge.",
    recommendation: "Letzte größere Mahlzeit 2-3 h vor dem Schlafen, abends leichter essen.",
  };
}

/**
 * Rule 5 — Wenig Protein + hohe Trainingslast -> Fuel/Move-Kopplung.
 * Training hard while protein sits well under target undercuts the very
 * adaptation the training is meant to drive.
 */
function lowProteinHighLoad(
  day: DayMetrics,
  pillars: Record<PillarKey, PillarResult>,
): CrossPillarSignal | null {
  const target = day.proteinTarget || 1;
  const lowProtein = day.protein < 0.7 * target;
  const acwr = Number(metricRaw(pillars, "move", "acwr") ?? 1);
  const highLoad = day.trainingLoad > 120 || acwr > 1.15;
  if (!(lowProtein && highLoad)) return null;
  return {
    id: "low_protein_high_load",
    observation: `Protein ${Math.round(day.protein)} g von ${Math.round(day.proteinTarget)} g bei erhöhter Trainingslast.`,
    hypothesis: "Proteinzufuhr liegt unter dem, was die aktuelle Belastung für Reparatur braucht.",
    pillarsAffected: ["fuel", "move"],
    effect: "Move-Nutzen wird durch die Fuel-Lücke gebremst — Protein hat heute Priorität.",
    recommendation: "Protein über drei Mahlzeiten je 25-35 g auffüllen, bevor Volumen weiter steigt.",
  };
}

/**
 * Rule 6 — Wenig Wasser + erhöhter Ruhepuls -> Fuel/Recover-Kopplung.
 * Low hydration is a plausible driver of an elevated resting HR; the signal
 * links a Fuel input to a Recover marker.
 */
function lowHydrationElevatedRhr(
  day: DayMetrics,
  pillars: Record<PillarKey, PillarResult>,
): CrossPillarSignal | null {
  const rhrZ = pillars.recover.metrics.find((m) => m.key === "resting_hr")?.z ?? 0;
  const lowHydration = day.hydration < 1.5;
  const elevatedRhr = rhrZ > 0.5;
  if (!(lowHydration && elevatedRhr)) return null;
  return {
    id: "low_hydration_elevated_rhr",
    observation: `Nur ${day.hydration.toLocaleString("de-DE")} l Flüssigkeit bei über der Baseline liegendem Ruhepuls.`,
    hypothesis: "Unzureichende Hydration kann den Ruhepuls anheben und die Erholung belasten.",
    pillarsAffected: ["fuel", "recover"],
    effect: "Ein Recover-Marker wird als teils Fuel-getrieben eingeordnet — Trinken zuerst prüfen.",
    recommendation: "Über den Tag verteilt 0,5 l mehr trinken, morgens mit einem Glas Wasser starten.",
  };
}

/**
 * Rule 7 — Hoher Stress + schlechter Schlaf -> Mind/Recover-Schleife.
 * Elevated stress and degraded sleep reinforce each other; breaking the loop
 * on the Mind side is the higher-leverage move.
 */
function stressSleepLoop(
  day: DayMetrics,
  _pillars: Record<PillarKey, PillarResult>,
): CrossPillarSignal | null {
  const highStress = day.stress >= 4 || (day.anxiety ?? 0) >= 4;
  const poorSleep = day.sleepEfficiency < 85 || day.subjectiveRecovery <= 2;
  if (!(highStress && poorSleep)) return null;
  return {
    id: "stress_sleep_loop",
    observation: `Stress ${day.stress}/5 bei ${Math.round(day.sleepEfficiency)} % Schlafeffizienz und niedriger gefühlter Erholung.`,
    hypothesis: "Stress und Schlaf verstärken sich gegenseitig — eine sich selbst tragende Schleife.",
    pillarsAffected: ["mind", "recover"],
    effect: "Recover wird als teils Mind-getrieben gelesen — die Schleife wird auf der Mind-Seite gelöst.",
    recommendation: "Abends 8 Min Atemprotokoll (4-7-8) und Bildschirm 60 Min vor dem Schlafen dimmen.",
  };
}

/**
 * Rule 8 — Sehr gute Erholung -> Move-Freigabe (positives Signal).
 * When sleep, HRV and resting HR all line up above baseline, the body is
 * primed for a harder session — the one signal that opens a door instead of
 * closing one.
 */
function primedRecoveryMoveGreenLight(
  day: DayMetrics,
  pillars: Record<PillarKey, PillarResult>,
): CrossPillarSignal | null {
  const hrvZ = pillars.recover.metrics.find((m) => m.key === "hrv")?.z ?? 0;
  const rhrZ = pillars.recover.metrics.find((m) => m.key === "resting_hr")?.z ?? 0;
  const acwr = Number(metricRaw(pillars, "move", "acwr") ?? 1);
  const primed =
    day.sleepEfficiency >= 88 &&
    day.sleepDuration >= 440 &&
    hrvZ > 0.8 &&
    rhrZ < -0.3;
  const loadHeadroom = acwr < 1.3;
  if (!(primed && loadHeadroom)) return null;
  return {
    id: "primed_recovery_move_green_light",
    observation: `Schlaf ${Math.round(day.sleepDuration)} min bei ${Math.round(day.sleepEfficiency)} %, HRV über und Ruhepuls unter der Baseline.`,
    hypothesis: "Die autonome Erholung ist heute besonders gut — der Körper ist auf Belastung vorbereitet.",
    pillarsAffected: ["recover", "move"],
    effect: "Move erhält heute Freigabe für einen intensiveren Block, solange die Last im Rahmen bleibt.",
    recommendation: "Wenn geplant, heute den fordernden Trainingsreiz setzen — mit sauberer Technik.",
  };
}

const RULES: ((day: DayMetrics, pillars: Record<PillarKey, PillarResult>) => CrossPillarSignal | null)[] = [
  sleepHrvRhrMoveCap,
  deficitLoadMoodFuelPenalty,
  busyStressLowMoveMicroWorkout,
  lateMealPoorSleep,
  lowProteinHighLoad,
  lowHydrationElevatedRhr,
  stressSleepLoop,
  primedRecoveryMoveGreenLight,
];

/** Evaluate the full cross-pillar rulebook against today's computed pillars. */
export function evaluateCrossPillarRules(
  day: DayMetrics,
  pillars: Record<PillarKey, PillarResult>,
): CrossPillarSignal[] {
  return RULES.map((rule) => rule(day, pillars)).filter((s): s is CrossPillarSignal => s !== null);
}
