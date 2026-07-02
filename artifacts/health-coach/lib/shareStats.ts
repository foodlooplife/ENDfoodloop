import type { ConnectStatItem, DayMetrics, PillarKey, ScoreResult, UserConnectPostType } from "@/lib/types";

export type ShareCardPillar = PillarKey | "score";

/** Everything the SocialShareCard needs to render one premium 9:16 story card. */
export interface ShareCardPayload {
  pillar: ShareCardPillar;
  /** Uppercase German pillar label shown as eyebrow (ERNÄHRUNG / BEWEGUNG / …). */
  pillarLabel: string;
  /** The hero number rendered huge in the middle of the card. */
  heroValue: string;
  /** Optional unit rendered next to the hero value (e.g. "/100"). */
  heroUnit?: string;
  /** Deterministic German tagline derived from the score band. */
  tagline: string;
  /** Up to three supporting stats shown at the bottom of the card. */
  stats: ConnectStatItem[];
}

export interface SharePayload {
  type: UserConnectPostType;
  stats: ConnectStatItem[];
  caption: string;
  contextSuggestion: string;
  /** Payload for the shareable social-media story card. */
  card: ShareCardPayload;
}

export const SHARE_PILLAR_LABEL: Record<ShareCardPillar, string> = {
  recover: "ERHOLUNG",
  move: "BEWEGUNG",
  fuel: "ERNÄHRUNG",
  mind: "MENTAL",
  score: "BIOLOGICAL SCORE",
};

/**
 * Deterministic German tagline for a share card, derived purely from the
 * score band (no randomness — same value always yields the same line).
 */
const TAGLINE_LINES: Record<ShareCardPillar, [string, string, string, string]> = {
  score: [
    "Jeder Tag ist ein Neustart.",
    "Nicht perfekt. Aber konsequent.",
    "Bewusste Entscheidungen.",
    "Kein Zufall. System.",
  ],
  fuel: [
    "Heute zählt jede Mahlzeit.",
    "Nicht perfekt. Aber konsequent.",
    "Bewusste Entscheidungen.",
    "Essen als Werkzeug.",
  ],
  move: [
    "Der erste Schritt zählt doppelt.",
    "Dranbleiben schlägt Motivation.",
    "Bewegung ist mein Standard.",
    "Stärke ist eine Gewohnheit.",
  ],
  recover: [
    "Erholung ist kein Luxus.",
    "Schlaf ist mein Fundament.",
    "Regeneration als Strategie.",
    "Ausgeruht ist unschlagbar.",
  ],
  mind: [
    "Ein ruhiger Atemzug reicht.",
    "Klarheit wächst täglich.",
    "Fokus ist trainierbar.",
    "Ruhe ist meine Stärke.",
  ],
};

export function shareTagline(pillar: ShareCardPillar, value: number): string {
  const band = value >= 85 ? 3 : value >= 70 ? 2 : value >= 50 ? 1 : 0;
  return TAGLINE_LINES[pillar][band];
}

/**
 * Suggested tagline variants for a card, shown as chips before sharing.
 * The card's current (default) tagline comes first, followed by up to two
 * alternatives from the same pillar's deterministic line set. Order is
 * stable — no randomness.
 */
export function shareTaglineOptions(card: ShareCardPayload): string[] {
  const pool = TAGLINE_LINES[card.pillar] ?? TAGLINE_LINES.score;
  const options: string[] = [card.tagline];
  for (const line of pool) {
    if (options.length >= 3) break;
    if (!options.includes(line)) options.push(line);
  }
  return options;
}

/**
 * Composes the community-post caption from the (possibly user-edited) story
 * card tagline and the prefilled caption. Pure — no React Native imports —
 * so it can be regression-tested via `node --test`.
 *
 * Rules:
 * - A customised tagline (trimmed input differing from the card's default) is
 *   prepended before the prefilled caption ("tagline — caption"), or used as
 *   the caption itself when no prefilled caption exists.
 * - An unchanged, empty, or whitespace-only tagline keeps the old behavior:
 *   the prefilled caption, or the generic fallback line.
 * - Without prefill (`usePrefill: false`) the tagline is ignored entirely.
 */
export function composePostCaption(input: {
  /** Raw tagline text from the input field (may contain whitespace). */
  taglineInput: string;
  /** The card's default tagline; undefined when there is no story card. */
  defaultTagline: string | undefined;
  /** Caption hint passed into the sheet, if any. */
  prefilledCaption: string | undefined;
  /** Whether the user confirmed the prefilled type (real data flows in). */
  usePrefill: boolean;
}): string {
  const trimmed = input.taglineInput.trim();
  const effectiveTagline =
    trimmed.length > 0 ? trimmed : input.defaultTagline;
  const customTagline =
    input.usePrefill &&
    input.defaultTagline !== undefined &&
    effectiveTagline !== undefined &&
    effectiveTagline !== input.defaultTagline
      ? effectiveTagline
      : undefined;
  const baseCaption =
    input.usePrefill && input.prefilledCaption ? input.prefilledCaption : undefined;
  if (customTagline) {
    return baseCaption ? `${customTagline} — ${baseCaption}` : customTagline;
  }
  return baseCaption ?? "Mein heutiger Fortschritt — bleib dran!";
}

/** Plain-text fallback when image capture / native sharing is unavailable (web). */
export function shareCardText(card: ShareCardPayload): string {
  const statsLine = card.stats.map((s) => `${s.label}: ${s.value}`).join(" · ");
  return (
    `${card.pillarLabel} ${card.heroValue}${card.heroUnit ?? ""}\n` +
    `${card.tagline}\n` +
    (statsLine ? `${statsLine}\n` : "") +
    `\nMein KI-Gesundheitscoach: https://foodloop.life`
  );
}

/** Assembles the SocialShareCard props from raw pillar/score numbers. */
export function buildShareCardPayload(
  pillar: ShareCardPillar,
  heroScore: number,
  stats: ConnectStatItem[],
): ShareCardPayload {
  const rounded = Math.round(heroScore);
  return {
    pillar,
    pillarLabel: SHARE_PILLAR_LABEL[pillar],
    heroValue: String(rounded),
    heroUnit: "/100",
    tagline: shareTagline(pillar, rounded),
    // Bottom stats: skip the first item (that's the hero score itself).
    stats: stats.slice(1, 4),
  };
}

/** Builds a share payload pre-filled with the real Biological Score. */
export function buildScoreSharePayload(score: ScoreResult, _today: DayMetrics): SharePayload {
  const total = Math.round(score.total);
  const stats: ConnectStatItem[] = [
    { label: "Biological Score", value: String(total), icon: "activity" },
    { label: "Recover", value: String(Math.round(score.pillars.recover.score)), icon: "moon" },
    { label: "Move", value: String(Math.round(score.pillars.move.score)), icon: "zap" },
    { label: "Fuel", value: String(Math.round(score.pillars.fuel.score)), icon: "coffee" },
    { label: "Mind", value: String(Math.round(score.pillars.mind.score)), icon: "wind" },
  ];
  return {
    type: "biological_score",
    stats,
    caption: `Biological Score heute: ${total} (${score.category}) — alle 4 Säulen im Überblick.`,
    contextSuggestion: `Score ${total} · ${score.category} · Recover ${Math.round(score.pillars.recover.score)} · Move ${Math.round(score.pillars.move.score)}`,
    card: buildShareCardPayload("score", score.total, stats),
  };
}

/** Builds a share payload pre-filled with real pillar metrics. */
export function buildPillarSharePayload(
  pk: PillarKey,
  score: ScoreResult,
  today: DayMetrics,
): SharePayload {
  switch (pk) {
    case "recover": {
      const sleepH = Math.floor(today.sleepDuration / 60);
      const sleepM = today.sleepDuration % 60;
      const stats: ConnectStatItem[] = [
        { label: "Recovery Score", value: String(Math.round(score.pillars.recover.score)), icon: "moon" },
        { label: "HRV", value: `${Math.round(today.hrv)} ms`, icon: "activity" },
        { label: "Ruhepuls", value: `${Math.round(today.restingHR)} bpm`, icon: "heart" },
        { label: "Schlaf", value: `${sleepH}h ${sleepM}m`, icon: "moon" },
        { label: "Schlafeffizienz", value: `${Math.round(today.sleepEfficiency)} %`, icon: "shield" },
      ];
      return {
        type: "recovery",
        stats,
        caption: `Recovery heute: ${Math.round(score.pillars.recover.score)}/100 · HRV ${Math.round(today.hrv)} ms · Schlaf ${sleepH}h ${sleepM}m`,
        contextSuggestion: `Recovery ${Math.round(score.pillars.recover.score)} · HRV ${Math.round(today.hrv)} ms · Schlafeffizienz ${Math.round(today.sleepEfficiency)} %`,
        card: buildShareCardPayload("recover", score.pillars.recover.score, stats),
      };
    }
    case "move": {
      const steps = today.steps.toLocaleString("de-DE");
      const stats: ConnectStatItem[] = [
        { label: "Move Score", value: String(Math.round(score.pillars.move.score)), icon: "zap" },
        { label: "Schritte", value: steps, icon: "trending-up" },
        { label: "Aktive Minuten", value: `${today.activeMinutes} min`, icon: "clock" },
        { label: "Trainingsbelastung", value: String(Math.round(today.trainingLoad)), icon: "activity" },
        { label: "Zieladherenz", value: `${Math.round(today.goalAdherence)} %`, icon: "target" },
      ];
      return {
        type: "workout",
        stats,
        caption: `Move heute: ${Math.round(score.pillars.move.score)}/100 · ${steps} Schritte · ${today.activeMinutes} aktive Minuten`,
        contextSuggestion: `Move Score ${Math.round(score.pillars.move.score)} · ${steps} Schritte · ${today.activeMinutes} min aktiv`,
        card: buildShareCardPayload("move", score.pillars.move.score, stats),
      };
    }
    case "fuel": {
      const stats: ConnectStatItem[] = [
        { label: "Fuel Score", value: String(Math.round(score.pillars.fuel.score)), icon: "coffee" },
        { label: "Kalorien", value: `${Math.round(today.calories)} kcal`, icon: "trending-up" },
        { label: "Protein", value: `${Math.round(today.protein)} g`, icon: "box" },
        { label: "Ballaststoffe", value: `${Math.round(today.fiber)} g`, icon: "layers" },
        { label: "Hydration", value: `${today.hydration.toFixed(1)} L`, icon: "droplet" },
      ];
      return {
        type: "meal",
        stats,
        caption: `Fuel heute: ${Math.round(score.pillars.fuel.score)}/100 · ${Math.round(today.protein)} g Protein · ${Math.round(today.calories)} kcal`,
        contextSuggestion: `Fuel Score ${Math.round(score.pillars.fuel.score)} · ${Math.round(today.calories)} kcal · Protein ${Math.round(today.protein)} g`,
        card: buildShareCardPayload("fuel", score.pillars.fuel.score, stats),
      };
    }
    case "mind": {
      const stats: ConnectStatItem[] = [
        { label: "Mind Score", value: String(Math.round(score.pillars.mind.score)), icon: "wind" },
        { label: "Stimmung", value: `${today.mood.toFixed(1)}/5`, icon: "smile" },
        { label: "Fokus", value: `${today.focus.toFixed(1)}/5`, icon: "target" },
        { label: "Stress", value: `${today.stress.toFixed(1)}/5`, icon: "alert-circle" },
        { label: "Atemübung", value: today.breathworkDone ? "Erledigt ✓" : "Ausstehend", icon: "wind" },
      ];
      return {
        type: "mind",
        stats,
        caption: `Mind heute: ${Math.round(score.pillars.mind.score)}/100 · Stimmung ${today.mood.toFixed(1)}/5 · Fokus ${today.focus.toFixed(1)}/5`,
        contextSuggestion: `Mind Score ${Math.round(score.pillars.mind.score)} · Stimmung ${today.mood.toFixed(1)}/5 · Fokus ${today.focus.toFixed(1)}/5`,
        card: buildShareCardPayload("mind", score.pillars.mind.score, stats),
      };
    }
  }
}

const PILLAR_LABEL_SHORT: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

const PILLAR_ICON_NAME: Record<PillarKey, string> = {
  recover: "moon",
  move: "zap",
  fuel: "coffee",
  mind: "wind",
};

/** Challenge variant of the story card: progress as hero, challenge title as tagline. */
export function buildChallengeShareCardPayload(input: {
  title: string;
  pillar: PillarKey;
  progress: number;
  daysLogged: number;
  targetDays: number;
  remainingDays: number;
}): ShareCardPayload {
  const progress = Math.max(0, Math.min(100, Math.round(input.progress)));
  return {
    pillar: input.pillar,
    pillarLabel: "CHALLENGE",
    heroValue: String(progress),
    heroUnit: "%",
    tagline: input.title,
    stats: [
      { label: "Tage geschafft", value: `${input.daysLogged}/${input.targetDays}`, icon: "check-circle" },
      { label: "Verbleibend", value: `${input.remainingDays} Tag${input.remainingDays === 1 ? "" : "e"}`, icon: "clock" },
      { label: "Säule", value: PILLAR_LABEL_SHORT[input.pillar], icon: PILLAR_ICON_NAME[input.pillar] },
    ],
  };
}

/** Run variant of the story card: distance as hero, run stats at the bottom. */
export function buildRunShareCardPayload(
  distanceKm: number,
  moveScore: number,
  stats: ConnectStatItem[],
): ShareCardPayload {
  return {
    pillar: "move",
    pillarLabel: "LAUF",
    heroValue: distanceKm.toFixed(2).replace(".", ","),
    heroUnit: "km",
    tagline: shareTagline("move", Math.round(moveScore)),
    stats: stats.slice(0, 3),
  };
}

/** Streak variant of the story card: streak days as hero, score context below. */
export function buildStreakShareCardPayload(streakDays: number, score: ScoreResult): ShareCardPayload {
  const keys: PillarKey[] = ["recover", "move", "fuel", "mind"];
  const top = keys.reduce((best, pk) =>
    score.pillars[pk].score > score.pillars[best].score ? pk : best, keys[0]);
  return {
    pillar: "score",
    pillarLabel: "TAGE-SERIE",
    heroValue: String(streakDays),
    heroUnit: streakDays === 1 ? "Tag" : "Tage",
    tagline: shareTagline("score", Math.round(score.total)),
    stats: [
      { label: "Biological Score", value: String(Math.round(score.total)), icon: "activity" },
      { label: `Stärkste Säule · ${PILLAR_LABEL_SHORT[top]}`, value: String(Math.round(score.pillars[top].score)), icon: PILLAR_ICON_NAME[top] },
      { label: "Status", value: score.category, icon: "trending-up" },
    ],
  };
}
