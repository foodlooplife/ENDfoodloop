import type { FuelIntake, PillarKey, PillarLoopSuggestion } from "./types";

const PILLAR_LABELS: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

export function pillarLabel(pillar: PillarKey): string {
  return PILLAR_LABELS[pillar] ?? pillar;
}

/**
 * Determine the tracking type for a loop suggestion:
 * - Shop supplement products (fuel pillar, not a service) → supplement
 * - Everything else (services, session-based products) → session
 */
export function loopTrackingType(
  pillar: PillarKey,
  isService: boolean,
): "supplement" | "session" {
  return !isService && pillar === "fuel" ? "supplement" : "session";
}

/**
 * Build loop suggestions from a list of ordered shop products.
 * Deduped by product id + date so rapid re-renders can't double-create.
 */
export function buildLoopSuggestionsFromOrder(
  orderedProducts: {
    id: string;
    name: string;
    pillar: PillarKey;
    isService?: boolean;
  }[],
  dateISO: string,
): PillarLoopSuggestion[] {
  return orderedProducts.map((p) => ({
    id: `shop_${p.id}_${dateISO}`,
    source: "shop" as const,
    refId: p.id,
    label: p.name,
    pillar: p.pillar,
    trackingType: loopTrackingType(p.pillar, !!p.isService),
    dateISO,
  }));
}

/**
 * Build a single loop suggestion from a completed session booking.
 */
export function buildBookingLoopSuggestion(args: {
  bookingId: string;
  sessionTitle: string;
  partner: string;
  pillar: PillarKey;
  dateISO: string;
}): PillarLoopSuggestion {
  return {
    id: `booking_${args.bookingId}_${args.dateISO}`,
    source: "booking" as const,
    refId: args.bookingId,
    label: `${args.sessionTitle} bei ${args.partner}`,
    pillar: args.pillar,
    trackingType: "session",
    dateISO: args.dateISO,
  };
}

/**
 * Count how many consecutive days (ending today) a supplement with the given
 * label has been logged via FuelIntake entries.
 *
 * Matching is a case-insensitive prefix match on the first 6 chars of the
 * label so minor name variations still count.
 */
/**
 * Timezone-safe YYYY-MM-DD predecessor.
 * Never constructs a Date object to avoid UTC↔local conversion issues.
 */
function prevDateISO(date: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const jsDate = new Date(Date.UTC(y, m - 1, d - 1));
  const yy = jsDate.getUTCFullYear();
  const mm = String(jsDate.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(jsDate.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function computeLoopStreak(
  label: string,
  todayDate: string,
  fuelIntakes: FuelIntake[],
): number {
  const prefix = label.toLowerCase().slice(0, 6);
  const loggedDates = new Set(
    fuelIntakes
      .filter(
        (f) =>
          f.kind === "supplement" &&
          f.label.toLowerCase().slice(0, 6) === prefix,
      )
      .map((f) => f.date),
  );

  if (!loggedDates.has(todayDate)) return 0;

  let streak = 0;
  let current = todayDate;
  while (loggedDates.has(current)) {
    streak++;
    current = prevDateISO(current);
  }
  return streak;
}

export interface ActiveLoop {
  suggestion: PillarLoopSuggestion;
  streak: number;
}

/**
 * Return all activated supplement loops with a streak of ≥ 2 days.
 * These are the "real" feedback loops the coach can reference.
 */
export function computeActiveLoops(
  suggestions: PillarLoopSuggestion[],
  fuelIntakes: FuelIntake[],
  todayDate: string,
): ActiveLoop[] {
  return suggestions
    .filter((s) => s.activatedAt !== undefined && s.trackingType === "supplement")
    .map((s) => ({
      suggestion: s,
      streak: computeLoopStreak(s.label, todayDate, fuelIntakes),
    }))
    .filter((l) => l.streak >= 2)
    .sort((a, b) => b.streak - a.streak);
}

/**
 * One-liner hint the coach can append to a proactive entry when the user has
 * at least one active loop running.
 */
export function buildLoopHintLine(activeLoops: ActiveLoop[]): string | null {
  if (activeLoops.length === 0) return null;
  const top = activeLoops[0];
  return `Loop aktiv: ${top.suggestion.label} — ${top.streak} Tag${top.streak === 1 ? "" : "e"} in Folge.`;
}
