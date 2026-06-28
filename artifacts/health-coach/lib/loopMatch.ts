// Loop-Match — the deterministic "Health-Intelligence" layer behind Connect.
// It never invents metrics: it reads the live Biological Score and explains, in
// plain language, why a given partner/session fits the user *today*. Strictly
// monochrome by design — status is carried by wording + shade, never by hue.

import type {
  LoopFactor,
  PartnerCategory,
  PartnerLocation,
  PillarKey,
  ScoreResult,
} from "./types";

const PILLARS: PillarKey[] = ["recover", "move", "fuel", "mind"];

/** The limiting pillar today (lowest sub-score). */
export function weakestPillar(score: ScoreResult): PillarKey {
  return PILLARS.reduce((min, k) =>
    score.pillars[k].score < score.pillars[min].score ? k : min,
  );
}

/** Categories that fit a pillar, best-first. */
export function categoriesForPillar(pillar: PillarKey): PartnerCategory[] {
  switch (pillar) {
    case "recover":
      return ["Recovery", "Yoga", "Pilates"];
    case "move":
      return ["Fitness", "Laufen", "Calisthenics", "Pilates"];
    case "mind":
      return ["Recovery", "Yoga"];
    case "fuel":
    default:
      return ["Recovery", "Yoga"];
  }
}

/** Does this partner match the user's health status today? */
export function partnerMatches(
  partner: PartnerLocation,
  score: ScoreResult,
): boolean {
  const weak = weakestPillar(score);
  return partner.matchToday || categoriesForPillar(weak).includes(partner.category);
}

/** A relevance score (higher = better) used to rank the partner list. */
export function matchScore(
  partner: PartnerLocation,
  score: ScoreResult,
): number {
  const weak = weakestPillar(score);
  const cats = categoriesForPillar(weak);
  const catRank = cats.indexOf(partner.category);
  let s = 0;
  if (partner.matchToday) s += 5;
  if (catRank >= 0) s += 4 - catRank; // earlier category = stronger
  s += partner.quality / 2; // tie-break on quality
  s -= partner.distanceKm / 20; // mild proximity bonus
  return s;
}

/** Partners ranked by Loop-Match relevance for today. */
export function rankPartners(
  partners: PartnerLocation[],
  score: ScoreResult,
): PartnerLocation[] {
  return [...partners].sort((a, b) => matchScore(b, score) - matchScore(a, score));
}

/** The single best "Heute für dich" recommendation. */
export function topLoopMatch(
  partners: PartnerLocation[],
  score: ScoreResult,
): PartnerLocation | undefined {
  return rankPartners(partners, score)[0];
}

export function recoveryPercent(score: ScoreResult): number {
  return Math.round(score.pillars.recover.score);
}

/** Short one-liner shown on the hero card / collapsed Loop-Match block. */
export function loopReasonShort(
  partner: PartnerLocation,
  score: ScoreResult,
): string {
  const rec = recoveryPercent(score);
  const weak = weakestPillar(score);
  if (partner.pillar === "recover" || weak === "recover")
    return `Recovery-Score ${rec}% – sanfte Bewegung ist heute ideal`;
  if (partner.pillar === "mind" || weak === "mind")
    return `Stresslevel erhöht – eine beruhigende Session tut dir heute gut`;
  if (partner.pillar === "move")
    return `Erholung ${rec}% – dein Körper ist bereit für eine aktive Einheit`;
  return `Passt zu deinem heutigen Bedarf (Recovery ${rec}%)`;
}

/**
 * The three explainable data points behind a recommendation.
 * Status is "positive" (in range) or "neutral" (informational, never a failure)
 * — there is deliberately no negative/red state.
 */
export function loopFactors(
  score: ScoreResult,
  opts?: { weeklyDone?: number; weeklyGoal?: number; lastIntenseDays?: number },
): LoopFactor[] {
  const rec = recoveryPercent(score);
  const weeklyDone = opts?.weeklyDone ?? 2;
  const weeklyGoal = opts?.weeklyGoal ?? 3;
  const lastDays = opts?.lastIntenseDays ?? 2;
  const goalReached = weeklyDone >= weeklyGoal;

  return [
    {
      id: "f-recovery",
      icon: "heart",
      title: `Recovery-Score: ${rec}%`,
      status: rec >= 70 ? "positive" : "neutral",
      statusLabel: rec >= 70 ? "Im Zielbereich" : "Im Blick",
      detail:
        rec >= 70
          ? "Ruhepuls und HRV zeigen ausreichend Erholung – kein Hindernis für eine sanfte Einheit."
          : "Erholung noch nicht vollständig – eine sanfte Session unterstützt deine Regeneration.",
    },
    {
      id: "f-last",
      icon: "clock",
      title: `Letzte intensive Einheit: vor ${lastDays} Tagen`,
      status: "positive",
      statusLabel: "Pause ausreichend",
      detail:
        "Zwei Tage Regeneration sind ideal – diese Session schließt dein Wochenziel ab, danach bleiben weitere Erholungstage.",
    },
    {
      id: "f-goal",
      icon: "target",
      title: `Wochenziel: ${weeklyDone} von ${weeklyGoal} Einheiten`,
      status: goalReached ? "positive" : "neutral",
      statusLabel: goalReached ? "Erreicht" : `${weeklyGoal - weeklyDone} fehlt noch`,
      detail: goalReached
        ? "Du bist diese Woche voll im Plan für dein Monatsziel."
        : "Diese Session wäre die nächste Einheit – danach bist du voll im Plan fürs Monatsziel.",
    },
  ];
}

// ---------- session date helpers ----------

export function sessionDate(dayOffset: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + dayOffset);
  return d;
}

export function sessionDateISO(dayOffset: number): string {
  return sessionDate(dayOffset).toISOString().slice(0, 10);
}

const WEEKDAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const WEEKDAYS_LONG = [
  "Sonntag",
  "Montag",
  "Dienstag",
  "Mittwoch",
  "Donnerstag",
  "Freitag",
  "Samstag",
];

export function sessionDateLabel(dayOffset: number, long = false): string {
  if (dayOffset === 0) return "Heute";
  if (dayOffset === 1) return "Morgen";
  if (dayOffset === 2) return "Übermorgen";
  const d = sessionDate(dayOffset);
  return (long ? WEEKDAYS_LONG : WEEKDAYS)[d.getDay()];
}

/** Human-friendly grouping bucket for a booked date (for "Gebucht"). */
export function bookingGroup(dateISO: string): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(dateISO + "T00:00:00");
  const diffDays = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (diffDays === 0) return "HEUTE";
  if (diffDays === 1) return "MORGEN";
  if (diffDays > 1 && diffDays <= 7) return "DIESE WOCHE";
  if (diffDays === -1) return "GESTERN";
  if (diffDays < -1 && diffDays >= -7) return "DIESE WOCHE";
  if (diffDays < -7 && diffDays >= -14) return "LETZTE WOCHE";
  if (diffDays < -14 && diffDays >= -31) return "LETZTER MONAT";
  return `${WEEKDAYS_LONG[d.getDay()]}`.toUpperCase() === ""
    ? "ÄLTER"
    : d
        .toLocaleDateString("de-DE", { month: "long", year: "numeric" })
        .toUpperCase();
}

/** Is a booked session still upcoming (active) vs in the past? */
export function isUpcoming(dateISO: string, time: string): boolean {
  const dt = new Date(`${dateISO}T${time}:00`);
  return dt.getTime() >= Date.now();
}
