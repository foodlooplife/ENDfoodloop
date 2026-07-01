// FoodLoop — Digital Twin zone-to-metric mapping.
//
// Pure, deterministic function — no side effects, no LLM, no new metrics.
// Maps body zone keys to existing DayMetrics + ScoreResult data only.
// The output drives TwinZoneSheet, which opens when the user taps a zone.

import type { DayMetrics, ScoreResult } from "@/lib/types";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type ZoneKey = "head" | "chest" | "torso" | "hips" | "legs";

export type MetricTrend = "up" | "down" | "stable";

export interface ZoneMetric {
  label: string;
  value: string;
  unit: string;
  sub?: string; // secondary line, e.g. 7-day average
  trend?: MetricTrend;
}

export interface ZoneData {
  zone: ZoneKey;
  title: string;
  icon: string; // Feather icon name
  metrics: [ZoneMetric, ZoneMetric, ZoneMetric];
  loopyLine: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function mean(arr: number[]): number {
  if (!arr.length) return 0;
  return arr.reduce((s, x) => s + x, 0) / arr.length;
}

function trend(today: number, sevenDayMean: number, threshold = 0.04): MetricTrend {
  if (sevenDayMean === 0) return "stable";
  const pct = (today - sevenDayMean) / Math.abs(sevenDayMean);
  if (pct > threshold) return "up";
  if (pct < -threshold) return "down";
  return "stable";
}

function fmtH(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (m === 0) return `${h}`;
  return `${h}:${m.toString().padStart(2, "0")}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Main export
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Maps a body zone key to 3 compact metric cards and a Loopy insight line.
 *
 * Only uses already-computed DayMetrics and ScoreResult — never forks or
 * recomputes the Biological Score.
 *
 * @param zone     The tapped zone: "head" | "chest" | "torso" | "hips" | "legs"
 * @param today    Today's raw DayMetrics
 * @param history  Full history array (ends WITH today, same contract as pillarEngines)
 * @param score    Current ScoreResult from scoreEngine / context
 */
export function getZoneData(
  zone: ZoneKey,
  today: DayMetrics,
  history: DayMetrics[],
  score: ScoreResult,
): ZoneData {
  // Last 7 days INCLUDING today (or fewer if history is short).
  const last7 = history.slice(-7);
  // Prior days EXCLUDING today for baseline comparisons.
  const prior = history.length >= 2 ? history.slice(0, -1) : history;

  switch (zone) {
    // ── Kopf ─────────────────────────────────────────────────────────────────
    case "head": {
      const sleepH7 = mean(last7.map((d) => d.sleepDuration));
      const stressToday = Math.round((1 - (today.stress - 1) / 4) * 100);
      const stressBaseline = Math.round((1 - (mean(prior.slice(-7).map((d) => d.stress)) - 1) / 4) * 100);
      const mindScore = Math.round(score.pillars.mind.score);
      const mindBaseline = Math.round(mean(prior.slice(-7).map(() => score.pillars.mind.score)));

      const sleepHours = Math.floor(today.sleepDuration / 60);
      const sleepMins = today.sleepDuration % 60;
      const sleepStr = sleepMins === 0 ? `${sleepHours}` : `${sleepHours}:${sleepMins.toString().padStart(2, "0")}`;
      const sleepAvgH = fmtH(Math.round(sleepH7));

      const effToday = Math.round(today.sleepEfficiency);
      const effBase = Math.round(mean(prior.slice(-7).map((d) => d.sleepEfficiency)));

      return {
        zone,
        title: "Kopf & Geist",
        icon: "moon",
        metrics: [
          {
            label: "Schlafqualität",
            value: `${effToday}`,
            unit: "%",
            sub: `${sleepStr} h letzte Nacht · Ø ${sleepAvgH} h/7 Tage`,
            trend: trend(effToday, effBase),
          },
          {
            label: "Stresslevel",
            value: `${stressToday}`,
            unit: "/100",
            sub: `${stressToday >= 70 ? "Gut" : stressToday >= 50 ? "Moderat" : "Erhöht"} — Wert ${today.stress.toFixed(1)}/5`,
            trend: trend(stressToday, stressBaseline),
          },
          {
            label: "Mentale Energie",
            value: `${mindScore}`,
            unit: "/100",
            sub: `Mind-Säule · Stimmung ${today.mood}/5 · Fokus ${today.focus}/5`,
            trend: trend(mindScore, mindBaseline),
          },
        ],
        loopyLine:
          mindScore >= 75
            ? `Dein Kopf ist klar — Schlaf und Stresslevel stärken heute deine kognitive Energie.`
            : today.stress >= 3.5
            ? `Erhöhter Stress bremst deine mentale Energie. Eine Atemübung kann das Signal in wenigen Minuten verschieben.`
            : `Schlafqualität und Stimmung sind deine stärksten Hebel für den Mind-Score heute.`,
      };
    }

    // ── Brust ────────────────────────────────────────────────────────────────
    case "chest": {
      const hrvBaseline = Math.round(mean(prior.slice(-30).map((d) => d.hrv)));
      const rhrBaseline = Math.round(mean(prior.slice(-30).map((d) => d.restingHR)));
      const recoverScore = Math.round(score.pillars.recover.score);
      const recoverBaseline = Math.round(mean(prior.slice(-7).map(() => score.pillars.recover.score)));

      const hrvDelta = today.hrv - hrvBaseline;
      const rhrDelta = today.restingHR - rhrBaseline;

      return {
        zone,
        title: "Herz & Atmung",
        icon: "activity",
        metrics: [
          {
            label: "HRV",
            value: `${Math.round(today.hrv)}`,
            unit: "ms",
            sub: `Baseline ${hrvBaseline} ms · Delta ${hrvDelta >= 0 ? "+" : ""}${Math.round(hrvDelta)} ms`,
            trend: trend(today.hrv, hrvBaseline),
          },
          {
            label: "Ruhepuls",
            value: `${Math.round(today.restingHR)}`,
            unit: "bpm",
            sub: `Baseline ${rhrBaseline} bpm · ${rhrDelta > 2 ? "erhöht" : rhrDelta < -2 ? "gesenkt" : "stabil"}`,
            trend: rhrDelta > 2 ? "down" : rhrDelta < -2 ? "up" : "stable",
          },
          {
            label: "Regeneration",
            value: `${recoverScore}`,
            unit: "/100",
            sub: `Recover-Säule · subj. Erholung ${today.subjectiveRecovery}/5`,
            trend: trend(recoverScore, recoverBaseline),
          },
        ],
        loopyLine:
          today.hrv > hrvBaseline + 5
            ? `Dein autonomes Nervensystem ist gut erholt — HRV liegt über deiner Baseline. Nutze den Tag für intensivere Einheiten.`
            : today.hrv < hrvBaseline - 5
            ? `HRV unter Baseline: dein Körper signalisiert noch Erholungsbedarf. Halte die Belastung heute moderat.`
            : `HRV und Ruhepuls liegen im persönlichen Normbereich — Herzregeneration ist stabil.`,
      };
    }

    // ── Rumpf ────────────────────────────────────────────────────────────────
    case "torso": {
      const calDelta = today.calories - today.calorieTarget;
      const proteinPct = today.proteinTarget > 0
        ? Math.round((today.protein / today.proteinTarget) * 100)
        : 0;
      const proteinBase = Math.round(
        mean(prior.slice(-7).map((d) =>
          d.proteinTarget > 0 ? (d.protein / d.proteinTarget) * 100 : 0,
        )),
      );

      // Verdauungsregelmäßigkeit — derived from fiber + hydration adherence.
      // Both fiber (target 30 g/day) and hydration (target 2.5 L/day) are the
      // primary dietary drivers of digestive regularity in existing DayMetrics.
      const FIBER_TARGET = 30; // g
      const HYDRATION_TARGET = 2.5; // L
      const fiberPct = Math.round(Math.min((today.fiber / FIBER_TARGET) * 100, 100));
      const hydrationPct = Math.round(Math.min((today.hydration / HYDRATION_TARGET) * 100, 100));
      const digestionScore = Math.round(fiberPct * 0.6 + hydrationPct * 0.4);
      const digestionBase = Math.round(
        mean(prior.slice(-7).map((d) => {
          const fp = Math.min((d.fiber / FIBER_TARGET) * 100, 100);
          const hp = Math.min((d.hydration / HYDRATION_TARGET) * 100, 100);
          return fp * 0.6 + hp * 0.4;
        })),
      );

      const fuelScore = Math.round(score.pillars.fuel.score);

      return {
        zone,
        title: "Rumpf & Energie",
        icon: "zap",
        metrics: [
          {
            label: "Kalorienbalance",
            value: calDelta >= 0 ? `+${Math.round(calDelta)}` : `${Math.round(calDelta)}`,
            unit: "kcal",
            sub: `${Math.round(today.calories)} kcal · Ziel ${Math.round(today.calorieTarget)} kcal`,
            trend: Math.abs(calDelta) < 100 ? "stable" : calDelta > 0 ? "up" : "down",
          },
          {
            label: "Protein-Adherence",
            value: `${proteinPct}`,
            unit: "%",
            sub: `${Math.round(today.protein)} g von ${Math.round(today.proteinTarget)} g · Ø ${Math.round(proteinBase)} %`,
            trend: trend(proteinPct, proteinBase),
          },
          {
            label: "Verdauungsregelmäßigkeit",
            value: `${digestionScore}`,
            unit: "/100",
            sub: `Ballaststoffe ${today.fiber} g · Wasser ${today.hydration.toFixed(1)} L`,
            trend: trend(digestionScore, digestionBase),
          },
        ],
        loopyLine:
          fuelScore >= 75
            ? `Energiebalance und Protein stimmen heute — dein Verdauungssystem bekommt genug Bausteine.`
            : proteinPct < 75
            ? `Dein Proteinziel liegt noch ${100 - proteinPct} % unter dem Soll. Eine proteinreiche Mahlzeit jetzt kann das schließen.`
            : digestionScore < 60
            ? `Mehr Ballaststoffe oder Wasser heute stärken dein Verdauungssystem und deine Energie.`
            : `Kalorienbalance und Verdauungsversorgung liegen heute im grünen Bereich.`,
      };
    }

    // ── Hüften + Beine — gleiches 4-Zonen-Modell ("Beine") ──────────────────
    // Both hips and legs map to the same "Beine & Stand" content as per the
    // 4-zone product contract (Kopf / Brust / Rumpf / Beine).
    case "hips":
    case "legs": {
      const stepsAvg7 = Math.round(mean(last7.map((d) => d.steps)));
      const stepsAvg7Base = Math.round(mean(prior.slice(-14).map((d) => d.steps)));
      const loadBaseline = Math.round(mean(prior.slice(-14).map((d) => d.trainingLoad)));

      const loadStatus =
        today.trainingLoad > loadBaseline * 1.3
          ? "Hoch"
          : today.trainingLoad < loadBaseline * 0.5
          ? "Niedrig"
          : "Normal";

      // Recovery-Empfehlung — text metric derived from soreness + trainingLoad vs baseline.
      const recoveryRec =
        today.soreness >= 4
          ? "Regenerieren"
          : today.trainingLoad > loadBaseline * 1.25
          ? "Leicht aktiv"
          : today.soreness <= 2 && today.trainingLoad < loadBaseline * 0.9
          ? "Voll trainieren"
          : "Moderat";
      const recoveryRecSub =
        today.soreness >= 4
          ? `Muskelkater ${today.soreness}/5 — Mobilität vor Belastung`
          : today.trainingLoad > loadBaseline * 1.25
          ? `Trainingslast ${Math.round(today.trainingLoad)} TSS über Baseline — Superkompensation läuft`
          : `Kater ${today.soreness}/5 · Aktive Min ${today.activeMinutes}`;

      return {
        zone: "legs",
        title: "Beine & Stand",
        icon: "trending-up",
        metrics: [
          {
            label: "Muskelbelastungs-Score",
            value: `${Math.round(today.trainingLoad)}`,
            unit: "TSS",
            sub: `Baseline ${loadBaseline} TSS · ${loadStatus}`,
            trend: trend(today.trainingLoad, loadBaseline),
          },
          {
            label: "Schritte 7-Tage",
            value: `${stepsAvg7.toLocaleString("de-DE")}`,
            unit: "",
            sub: `Heute ${Math.round(today.steps / 100) * 100} Schritte · Trend ${stepsAvg7 >= stepsAvg7Base ? "steigend" : "fallend"}`,
            trend: trend(stepsAvg7, stepsAvg7Base),
          },
          {
            label: "Recovery-Empfehlung",
            value: recoveryRec,
            unit: "",
            sub: recoveryRecSub,
          },
        ],
        loopyLine:
          today.soreness >= 4
            ? `Hoher Muskelkater — Regeneration hat heute Vorrang. Leichte Mobilität bringt mehr als eine volle Einheit.`
            : today.trainingLoad > loadBaseline * 1.3
            ? `Deine Trainingslast liegt über deiner Baseline. Ein moderater Tag morgen startet die Superkompensation.`
            : `Schritte und Muskelbelastung liegen im gesunden Bereich — halte diesen Rhythmus.`,
      };
    }

    default:
      return getZoneData("torso", today, history, score);
  }
}
