import type { CustomSupplement, FuelIntake, PillarKey, PillarLoopSuggestion } from "./types";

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
export function prevDateISO(date: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const jsDate = new Date(Date.UTC(y, m - 1, d - 1));
  const yy = jsDate.getUTCFullYear();
  const mm = String(jsDate.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(jsDate.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/**
 * Lookup from a lowercased intake label to ALL labels the same supplement has
 * ever carried (current name + rename aliases, lowercased). Every member of a
 * variant group maps to the full group, so matching works in both directions:
 * past intakes keep old labels (history stays honest) while today's intake
 * carries the new name — both must keep counting toward the same streak.
 */
export type SupplementAliasIndex = Map<string, string[]>;

/**
 * Build the alias index from the user's supplement stack. Supplements without
 * rename history contribute nothing — the index only carries entries that
 * actually have variants, so it stays empty for most users.
 */
export function buildSupplementAliasIndex(
  stack: Pick<CustomSupplement, "name" | "aliases">[],
): SupplementAliasIndex {
  const index: SupplementAliasIndex = new Map();
  for (const s of stack) {
    if (!s.aliases?.length) continue;
    const group = [s.name, ...s.aliases].map((n) => n.toLowerCase());
    for (const member of group) index.set(member, group);
  }
  return index;
}

/**
 * Resolves the CURRENT display name of a stack supplement for a (possibly
 * old) intake label. Past intakes deliberately keep the label they were
 * logged under (history stays honest) — this only answers "what is this
 * supplement called today?" so the Verlauf can show both names side by side.
 * Returns undefined when the label already IS the current name or when no
 * stack supplement carries it as a rename alias.
 */
export function resolveCurrentSupplementName(
  intakeLabel: string,
  stack: Pick<CustomSupplement, "name" | "aliases">[],
): string | undefined {
  const lower = intakeLabel.toLowerCase();
  for (const s of stack) {
    if (!s.aliases?.length) continue;
    if (s.name.toLowerCase() === lower) return undefined;
    if (s.aliases.some((a) => a.toLowerCase() === lower)) return s.name;
  }
  return undefined;
}

export function computeLoopStreak(
  label: string,
  todayDate: string,
  fuelIntakes: FuelIntake[],
  aliasIndex?: SupplementAliasIndex,
): number {
  const prefix = label.toLowerCase().slice(0, 6);
  const matchesPrefix = (intakeLabel: string): boolean => {
    const lower = intakeLabel.toLowerCase();
    const variants = aliasIndex?.get(lower) ?? [lower];
    return variants.some((v) => v.slice(0, 6) === prefix);
  };
  const loggedDates = new Set(
    fuelIntakes
      .filter((f) => f.kind === "supplement" && matchesPrefix(f.label))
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
  aliasIndex?: SupplementAliasIndex,
): ActiveLoop[] {
  return suggestions
    .filter((s) => s.activatedAt !== undefined && s.trackingType === "supplement")
    .map((s) => ({
      suggestion: s,
      streak: computeLoopStreak(s.label, todayDate, fuelIntakes, aliasIndex),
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
