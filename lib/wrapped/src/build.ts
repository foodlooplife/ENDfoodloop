import type {
  WrappedCard,
  WrappedData,
  WrappedInput,
  WrappedPeriodKind,
  WrappedScorePoint,
} from "./types";

// Wrapped-local accent palette. Sanctioned exception to the monochrome rule —
// scoped to this feature only, never exported into constants/colors.ts.
export const WRAPPED_ACCENTS = {
  intro: "#5B5BFF", // electric indigo
  recover: "#7C5BFF", // violet
  move: "#FF6B5B", // coral
  fuel: "#1FB87A", // green
  mind: "#2FA8FF", // sky blue
  streak: "#FF8A3D", // amber
  community: "#FF4D8D", // pink
  rewards: "#F4C53D", // gold
  summary: "#111111", // ink (closing)
} as const;

const PILLAR_META: Record<
  "recover" | "move" | "fuel" | "mind",
  { label: string; icon: string; accent: string; deepLink: string }
> = {
  recover: { label: "Recover", icon: "moon", accent: WRAPPED_ACCENTS.recover, deepLink: "/pillar/recover" },
  move: { label: "Move", icon: "activity", accent: WRAPPED_ACCENTS.move, deepLink: "/pillar/move" },
  fuel: { label: "Fuel", icon: "coffee", accent: WRAPPED_ACCENTS.fuel, deepLink: "/pillar/fuel" },
  mind: { label: "Mind", icon: "wind", accent: WRAPPED_ACCENTS.mind, deepLink: "/pillar/mind" },
};

const PILLAR_ORDER = ["recover", "move", "fuel", "mind"] as const;

const MONTH_NAMES_DE = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
];

function round(n: number): number {
  return Math.round(n);
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Stable chronological sort by ISO date string. */
function byDate(a: WrappedScorePoint, b: WrappedScorePoint): number {
  return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
}

/** Longest run of consecutive calendar days present in the data. */
function longestConsecutiveStreak(points: WrappedScorePoint[]): number {
  if (points.length === 0) return 0;
  const days = points
    .map((p) => Date.parse(`${p.date}T00:00:00Z`))
    .filter((t) => !Number.isNaN(t))
    .sort((a, b) => a - b);
  let best = 1;
  let cur = 1;
  for (let i = 1; i < days.length; i++) {
    const diffDays = Math.round((days[i]! - days[i - 1]!) / 86_400_000);
    if (diffDays === 0) continue;
    if (diffDays === 1) {
      cur++;
      if (cur > best) best = cur;
    } else {
      cur = 1;
    }
  }
  return best;
}

export function wrappedPeriodLabel(kind: WrappedPeriodKind, key: string): string {
  if (kind === "year") return `Dein FoodLoop ${key}`;
  const [y, m] = key.split("-");
  const monthIdx = Number(m) - 1;
  const monthName = MONTH_NAMES_DE[monthIdx] ?? key;
  return `${monthName} ${y}`;
}

/** Period key for the calendar period containing `date`. */
export function currentPeriodKey(kind: WrappedPeriodKind, date = new Date()): string {
  const y = date.getUTCFullYear();
  if (kind === "year") return String(y);
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/** Period key for the period that just ENDED relative to `date` (for emails). */
export function previousPeriodKey(kind: WrappedPeriodKind, date = new Date()): string {
  if (kind === "year") return String(date.getUTCFullYear() - 1);
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1));
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${d.getUTCFullYear()}-${m}`;
}

/** True when the ISO day belongs to the given period key. */
export function dateInPeriod(kind: WrappedPeriodKind, key: string, isoDay: string): boolean {
  if (kind === "year") return isoDay.slice(0, 4) === key;
  return isoDay.slice(0, 7) === key;
}

/**
 * Build the deterministic Wrapped deck. Pure function: identical input always
 * yields an identical deck. The score is only ever READ here — never recomputed.
 */
export function buildWrapped(input: WrappedInput): WrappedData {
  const { periodKind, periodKey } = input;
  const points = [...input.points].sort(byDate);
  const name = (input.name ?? "").trim() || "Du";
  const periodLabel = wrappedPeriodLabel(periodKind, periodKey);

  const totals = points.map((p) => p.total);
  const daysTracked = points.length;
  const headlineScore = totals.length ? round(Math.max(...totals)) : 0;
  const avgScore = round(mean(totals));
  const bestStreak = longestConsecutiveStreak(points);

  // Per-pillar averages → rank for "strongest pillar".
  const pillarAvg = PILLAR_ORDER.map((k) => ({
    key: k,
    avg: mean(points.map((p) => p[k])),
  }));
  const rankedPillars = [...pillarAvg].sort((a, b) => b.avg - a.avg);
  const topPillar = rankedPillars[0]?.key ?? "recover";

  const eng = input.engagement ?? {};
  const challenges = eng.challenges ?? 0;
  const bookings = eng.bookings ?? 0;
  const buddies = eng.buddies ?? 0;
  const checkins = eng.checkins ?? 0;
  const rewardPoints = eng.rewardPoints ?? 0;

  // Milestone badges derived honestly from the real score data when the caller
  // did not supply an explicit badge count.
  const milestoneBadges =
    pillarAvg.filter((p) => p.avg >= 70).length +
    (bestStreak >= 7 ? 1 : 0) +
    (headlineScore >= 80 ? 1 : 0);
  const badges = eng.badges ?? milestoneBadges;

  const cards: WrappedCard[] = [];

  // 1) Intro / headline hero.
  cards.push({
    id: "intro",
    kind: "intro",
    eyebrow: periodLabel,
    title: `${name}, das war stark.`,
    value: `${headlineScore}`,
    caption: `Dein Spitzen-Score · Ø ${avgScore} über ${daysTracked} ${
      daysTracked === 1 ? "Tag" : "Tage"
    }`,
    accent: WRAPPED_ACCENTS.intro,
    icon: "zap",
    deepLink: "/score-detail",
  });

  // 2) One card per pillar, strongest first.
  for (const { key, avg } of rankedPillars) {
    const meta = PILLAR_META[key];
    const bestDay = points.reduce(
      (best, p) => (p[key] > best ? p[key] : best),
      0,
    );
    const isTop = key === topPillar;
    cards.push({
      id: `pillar:${key}`,
      kind: "pillar",
      eyebrow: isTop ? "Deine stärkste Säule" : "Säule",
      title: meta.label,
      value: `${round(avg)}`,
      caption: isTop
        ? `Dein Anker dieses Zeitraums · Bestwert ${round(bestDay)}`
        : `Ø Säulen-Score · Bestwert ${round(bestDay)}`,
      accent: meta.accent,
      icon: meta.icon,
      deepLink: meta.deepLink,
    });
  }

  // 3) Streak / days that counted.
  cards.push({
    id: "streak",
    kind: "streak",
    eyebrow: "Tage, die zählten",
    title: bestStreak >= 7 ? "Was für ein Lauf" : "Jeder Tag zählt",
    value: `${bestStreak}`,
    caption:
      bestStreak >= 7
        ? `${bestStreak} Tage am Stück dran — ${daysTracked} Tage insgesamt getrackt`
        : `Längster Streak: ${bestStreak} ${
            bestStreak === 1 ? "Tag" : "Tage"
          } · ${daysTracked} Tage getrackt`,
    accent: WRAPPED_ACCENTS.streak,
    icon: "trending-up",
    deepLink: "/(tabs)",
  });

  // 4) Community.
  const communityTotal = challenges + bookings + buddies;
  cards.push({
    id: "community",
    kind: "community",
    eyebrow: "Gemeinsam stärker",
    title: communityTotal > 0 ? "Deine Community" : "Deine Reise",
    value:
      communityTotal > 0
        ? `${communityTotal}`
        : `${checkins > 0 ? checkins : daysTracked}`,
    caption:
      communityTotal > 0
        ? `${challenges} Challenges · ${buddies} Buddies · ${bookings} Buchungen`
        : checkins > 0
          ? `${checkins} Check-ins haben deinen Score lebendig gehalten`
          : `Du hast an ${daysTracked} Tagen für dich Verantwortung übernommen`,
    accent: WRAPPED_ACCENTS.community,
    icon: "users",
    deepLink: "/community",
  });

  // 5) Rewards / badges.
  cards.push({
    id: "rewards",
    kind: "rewards",
    eyebrow: "Verdient",
    title: rewardPoints > 0 ? "Belohnungen" : "Deine Abzeichen",
    value: rewardPoints > 0 ? rewardPoints.toLocaleString("de-DE") : `${badges}`,
    caption:
      rewardPoints > 0
        ? `Punkte gesammelt · ${badges} ${badges === 1 ? "Abzeichen" : "Abzeichen"} erreicht`
        : badges > 0
          ? `${badges} ${badges === 1 ? "Meilenstein" : "Meilensteine"} erreicht`
          : "Dein nächster Meilenstein wartet schon",
    accent: WRAPPED_ACCENTS.rewards,
    icon: "award",
    deepLink: "/rewards",
  });

  // 6) Closing summary.
  cards.push({
    id: "summary",
    kind: "summary",
    eyebrow: periodLabel,
    title: "Das war dein FoodLoop",
    value: `${headlineScore}`,
    caption: `Stärkste Säule ${PILLAR_META[topPillar].label} · ${daysTracked} Tage · ${bestStreak} Tage Streak`,
    accent: WRAPPED_ACCENTS.summary,
    icon: "heart",
    deepLink: "/(tabs)/profile",
  });

  const shareText = [
    `Mein ${periodLabel}:`,
    `• Spitzen-Score ${headlineScore} (Ø ${avgScore})`,
    `• ${daysTracked} Tage getrackt`,
    `• ${bestStreak} Tage längster Streak`,
    `• Stärkste Säule: ${PILLAR_META[topPillar].label}`,
    `Erstellt mit FoodLoop · https://foodloop.life`,
    `#FoodLoop`,
  ].join("\n");

  return {
    periodKind,
    periodKey,
    periodLabel,
    name,
    headlineScore,
    avgScore,
    daysTracked,
    cards,
    shareText,
  };
}
