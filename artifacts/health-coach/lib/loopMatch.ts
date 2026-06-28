// Loop-Match — the deterministic "Health-Intelligence" layer behind Connect.
// It never invents metrics: it reads the live Biological Score and explains, in
// plain language, why a given partner/session fits the user *today*. Strictly
// monochrome by design — status is carried by wording + shade, never by hue.

import type {
  ActivityRecommendation,
  Buddy,
  CommunityEvent,
  CommunityGroup,
  EventFeedback,
  IntensityBand,
  LoopFactor,
  MatchFeedback,
  PartnerCategory,
  PartnerLocation,
  PillarKey,
  ScoreResult,
  SessionRating,
  UserProfile,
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

/**
 * Optional feedback the user has given. The Loop closes here: a "passt nicht"
 * mismatch or a "würde nicht erneut buchen" rating pushes a partner down, while
 * a positive rating / rebook intent pushes it up — so future matches visibly
 * adapt to real experience.
 */
export interface FeedbackTuning {
  feedback?: MatchFeedback[];
  ratings?: SessionRating[];
}

/** Net adjustment (+/−) a partner receives from the user's past feedback. */
export function feedbackAdjustment(
  partnerId: string,
  tuning?: FeedbackTuning,
): number {
  if (!tuning) return 0;
  let adj = 0;
  for (const f of tuning.feedback ?? []) {
    if (f.partnerId === partnerId) adj -= 4; // explicit "passt nicht"
  }
  for (const r of tuning.ratings ?? []) {
    if (r.partnerId !== partnerId) continue;
    if (r.overall >= 3) adj += 3;
    else adj -= 2;
    if (r.rebook === true) adj += 3;
    if (r.rebook === false) adj -= 4;
    if (r.groupHelped === true) adj += 1;
  }
  return adj;
}

/** A relevance score (higher = better) used to rank the partner list. */
export function matchScore(
  partner: PartnerLocation,
  score: ScoreResult,
  tuning?: FeedbackTuning,
): number {
  const weak = weakestPillar(score);
  const cats = categoriesForPillar(weak);
  const catRank = cats.indexOf(partner.category);
  let s = 0;
  if (partner.matchToday) s += 5;
  if (catRank >= 0) s += 4 - catRank; // earlier category = stronger
  s += partner.quality / 2; // tie-break on quality
  s -= partner.distanceKm / 20; // mild proximity bonus
  s += feedbackAdjustment(partner.id, tuning); // the feedback loop
  return s;
}

/** Partners ranked by Loop-Match relevance for today. */
export function rankPartners(
  partners: PartnerLocation[],
  score: ScoreResult,
  tuning?: FeedbackTuning,
): PartnerLocation[] {
  return [...partners].sort(
    (a, b) => matchScore(b, score, tuning) - matchScore(a, score, tuning),
  );
}

/** The single best "Heute für dich" recommendation. */
export function topLoopMatch(
  partners: PartnerLocation[],
  score: ScoreResult,
  tuning?: FeedbackTuning,
): PartnerLocation | undefined {
  return rankPartners(partners, score, tuning)[0];
}

// ---------- intensity band: the Loop's first step (Score → activity) ----------

/**
 * Deterministically map today's score + limiting pillar to an intensity band.
 * This is what the whole Connect-Community-Layer matches against: low recovery
 * → "recovery" (gentle), mid → "easy", strong & ready → "high".
 */
export function intensityBand(score: ScoreResult): IntensityBand {
  const rec = recoveryPercent(score);
  const weak = weakestPillar(score);
  if (weak === "recover" || weak === "mind" || rec < 55) return "recovery";
  if (rec < 75 || score.total < 70) return "easy";
  return "high";
}

export function bandLabel(band: IntensityBand): string {
  return band === "high"
    ? "High-Performance"
    : band === "easy"
      ? "Easy"
      : "Recovery";
}

const BAND_RANK: Record<IntensityBand, number> = {
  recovery: 0,
  easy: 1,
  high: 2,
};

/** How well an item's intensity fits today's band (3 = exact, lower = further). */
function bandFit(itemBand: IntensityBand, target: IntensityBand): number {
  return 3 - Math.abs(BAND_RANK[itemBand] - BAND_RANK[target]);
}

/**
 * The headline "Heute am besten" activity recommendation. Derives a concrete
 * activity from the limiting pillar + band — never invents metrics.
 */
export function recommendedActivity(score: ScoreResult): ActivityRecommendation {
  const band = intensityBand(score);
  const weak = weakestPillar(score);
  const rec = recoveryPercent(score);

  if (band === "recovery") {
    const isMind = weak === "mind";
    return {
      band,
      bandLabel: bandLabel(band),
      activity: isMind ? "Atemarbeit & Meditation" : "Sanfte Mobility & Dehnung",
      pillar: isMind ? "mind" : "recover",
      category: isMind ? "Recovery" : "Recovery",
      timeHint: isMind ? "21:00" : "19:30",
      why: isMind
        ? `Mind ist heute limitierend – beruhigende Atemarbeit hilft dir am meisten.`
        : `Recovery-Score ${rec}% – heute hält dich sanfte Mobility im Loop, ohne zu überlasten.`,
    };
  }
  if (band === "easy") {
    return {
      band,
      bandLabel: bandLabel(band),
      activity: "Easy Run (Zone 2) oder Pilates",
      pillar: "move",
      category: "Laufen",
      timeHint: "18:00",
      why: `Erholung ${rec}% – eine lockere Einheit baut auf, ohne deine Regeneration zu kippen.`,
    };
  }
  return {
    band,
    bandLabel: bandLabel(band),
    activity: "Intensive Einheit (Intervalle / Skill)",
    pillar: "move",
    category: "Laufen",
    timeHint: "07:00",
    why: `Erholung ${rec}% & Score ${Math.round(score.total)} – dein Körper ist bereit für eine fordernde Einheit.`,
  };
}

// ---------- group / event / buddy ranking + "Warum heute?" ----------

function relScore(
  pillar: PillarKey,
  category: PartnerCategory,
  itemBand: IntensityBand,
  weak: PillarKey,
  target: IntensityBand,
): number {
  const cats = categoriesForPillar(weak);
  const catRank = cats.indexOf(category);
  let s = bandFit(itemBand, target) * 2; // intensity fit dominates
  if (pillar === weak) s += 3;
  if (catRank >= 0) s += 3 - catRank;
  return s;
}

/**
 * Closes the community loop: prior feedback on an item (or its linked group)
 * visibly nudges it up or down in future rankings. Deterministic — same
 * feedback always yields the same adjustment.
 */
export function eventFeedbackAdjustment(
  refIds: string[],
  feedback?: EventFeedback[],
): number {
  if (!feedback?.length) return 0;
  const set = new Set(refIds);
  let adj = 0;
  for (const f of feedback) {
    if (!set.has(f.refId)) continue;
    adj += f.rebook ? 2 : -2.5;
    adj += f.groupHelped ? 1 : -0.5;
    if (f.intensityFit === "Genau richtig") adj += 0.5;
    else if (f.intensityFit) adj -= 0.4;
  }
  return adj;
}

export function rankGroups(
  groups: CommunityGroup[],
  score: ScoreResult,
  feedback?: EventFeedback[],
): CommunityGroup[] {
  const weak = weakestPillar(score);
  const target = intensityBand(score);
  const base = (g: CommunityGroup) =>
    relScore(g.pillar, g.category, g.intensity, weak, target) +
    g.communityMembers / 50 +
    eventFeedbackAdjustment([g.id], feedback);
  return [...groups].sort((a, b) => base(b) - base(a));
}

export function rankEvents(
  events: CommunityEvent[],
  score: ScoreResult,
  feedback?: EventFeedback[],
): CommunityEvent[] {
  const weak = weakestPillar(score);
  const target = intensityBand(score);
  const base = (e: CommunityEvent) =>
    relScore(e.pillar, e.category, e.intensity, weak, target) -
    e.dayOffset * 0.6 +
    e.friendsAttending / 10 +
    eventFeedbackAdjustment(
      e.groupId ? [e.id, e.groupId] : [e.id],
      feedback,
    );
  return [...events].sort((a, b) => base(b) - base(a));
}

export function rankBuddies(buddies: Buddy[], profile?: UserProfile): Buddy[] {
  const goal = profile?.primaryGoal?.toLowerCase() ?? "";
  const goalFit = (b: Buddy) =>
    goal && b.goal.toLowerCase().includes(goal) ? 2 : 0;
  return [...buddies].sort(
    (a, b) => goalFit(b) - b.distanceKm / 5 - (goalFit(a) - a.distanceKm / 5),
  );
}

/** "Warum heute?" — a single explainable line for a group. */
export function groupReason(group: CommunityGroup, score: ScoreResult): string {
  const target = intensityBand(score);
  const rec = recoveryPercent(score);
  if (group.intensity === target) {
    if (target === "recovery")
      return `Recovery-Score ${rec}% – diese ${group.kind} passt zu deinem sanften Tag.`;
    if (target === "easy")
      return `Erholung ${rec}% – lockeres Tempo, ideal für heute.`;
    return `Du bist bereit – diese Gruppe matcht deine High-Performance-Phase.`;
  }
  return `Passt zu deinem Ziel · ${group.communityMembers} aus deiner Community dabei.`;
}

/** "Warum heute?" — a single explainable line for an event. */
export function eventReason(ev: CommunityEvent, score: ScoreResult): string {
  const target = intensityBand(score);
  const rec = recoveryPercent(score);
  const when = sessionDateLabel(ev.dayOffset);
  if (ev.intensity === target) {
    if (target === "recovery")
      return `${when}: passt zu Recovery ${rec}% – regenerativ statt belastend.`;
    if (target === "easy") return `${when}: lockere Intensität für deinen Aufbau-Tag.`;
    return `${when}: fordernde Einheit – dein Körper ist bereit dafür.`;
  }
  if (ev.friendsAttending > 0)
    return `${when}: ${ev.friendsAttending} aus deiner Community sind dabei.`;
  return `${when}: passt zu deinem Wochenziel.`;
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
