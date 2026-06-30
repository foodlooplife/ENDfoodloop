// FoodLoop — Twin Memory Storage.
//
// Manages TwinMemoryItem CRUD in AsyncStorage. Consent-gated: all writes are
// no-ops when the digital_twin consent (block L) is off. Reads always return
// an empty list when consent is missing so the UI degrades gracefully.
//
// Storage key: "loopy_memory_v1"
// Feedback key: "loopy_feedback_v1"

import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ConsentBlock } from "./types";
import { digitalTwinConsentGranted } from "./consentGates";

const MEMORY_KEY = "loopy_memory_v1";
const FEEDBACK_KEY = "loopy_feedback_v1";

export type LoopyFeedbackKind =
  | "helpful"
  | "not_helpful"
  | "i_did_it"
  | "too_hard"
  | "too_easy"
  | "explain_more";

export interface LoopyFeedback {
  id: string; // unique per feedback entry
  messageId: string; // which coach message this refers to
  kind: LoopyFeedbackKind;
  question: string; // the user's question that generated the response
  at: number; // unix ms
  date: string; // YYYY-MM-DD
}

export interface TwinMemoryItem {
  id: string;
  statement: string; // German: what Loopy learned
  category: "pattern" | "preference" | "insight" | "goal";
  confidence: "Low" | "Medium" | "High";
  createdAt: string; // YYYY-MM-DD
  updatedAt: string; // YYYY-MM-DD
  source: "automatic" | "user_confirmed";
  pillars: string[]; // related pillars
}

// ── Memory CRUD ──────────────────────────────────────────────────────────────

export async function loadMemoryItems(
  consents: ConsentBlock[],
): Promise<TwinMemoryItem[]> {
  if (!digitalTwinConsentGranted(consents)) return [];
  try {
    const raw = await AsyncStorage.getItem(MEMORY_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as TwinMemoryItem[];
  } catch {
    return [];
  }
}

export async function saveMemoryItems(
  items: TwinMemoryItem[],
  consents: ConsentBlock[],
): Promise<void> {
  if (!digitalTwinConsentGranted(consents)) return;
  try {
    await AsyncStorage.setItem(MEMORY_KEY, JSON.stringify(items));
  } catch {
    // silent fail — storage writes should never crash the UI
  }
}

export async function addMemoryItem(
  item: TwinMemoryItem,
  consents: ConsentBlock[],
): Promise<TwinMemoryItem[]> {
  const items = await loadMemoryItems(consents);
  const updated = [item, ...items];
  await saveMemoryItems(updated, consents);
  return updated;
}

export async function deleteMemoryItem(
  id: string,
  consents: ConsentBlock[],
): Promise<TwinMemoryItem[]> {
  const items = await loadMemoryItems(consents);
  const updated = items.filter((i) => i.id !== id);
  await saveMemoryItems(updated, consents);
  return updated;
}

export async function clearAllMemory(consents: ConsentBlock[]): Promise<void> {
  await saveMemoryItems([], consents);
}

// ── Feedback storage ─────────────────────────────────────────────────────────

export async function loadFeedback(
  consents: ConsentBlock[],
): Promise<LoopyFeedback[]> {
  if (!digitalTwinConsentGranted(consents)) return [];
  try {
    const raw = await AsyncStorage.getItem(FEEDBACK_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as LoopyFeedback[];
  } catch {
    return [];
  }
}

export async function saveFeedbackEntry(
  entry: LoopyFeedback,
  consents: ConsentBlock[],
): Promise<LoopyFeedback[]> {
  if (!digitalTwinConsentGranted(consents)) return [];
  const all = await loadFeedback(consents);
  // Deduplicate: only one feedback kind per messageId
  const deduplicated = all.filter((f) => f.messageId !== entry.messageId || f.kind !== entry.kind);
  const updated = [entry, ...deduplicated].slice(0, 200); // cap at 200 entries
  try {
    await AsyncStorage.setItem(FEEDBACK_KEY, JSON.stringify(updated));
  } catch {
    // silent fail
  }
  return updated;
}

export function feedbackCount(feedbackList: LoopyFeedback[]): number {
  return feedbackList.length;
}

/** Compact summary of recent feedback for the next coach context. */
export function buildFeedbackSummary(feedbackList: LoopyFeedback[]): string | null {
  const recent = feedbackList.slice(0, 10);
  if (recent.length === 0) return null;

  const counts: Record<LoopyFeedbackKind, number> = {
    helpful: 0,
    not_helpful: 0,
    i_did_it: 0,
    too_hard: 0,
    too_easy: 0,
    explain_more: 0,
  };
  for (const f of recent) counts[f.kind]++;

  const parts: string[] = [];
  if (counts.helpful > 0) parts.push(`${counts.helpful}× hilfreich`);
  if (counts.not_helpful > 0) parts.push(`${counts.not_helpful}× nicht hilfreich`);
  if (counts.too_hard > 0) parts.push(`${counts.too_hard}× zu schwer`);
  if (counts.too_easy > 0) parts.push(`${counts.too_easy}× zu leicht`);
  if (counts.explain_more > 0) parts.push(`${counts.explain_more}× mehr erklärt`);
  if (counts.i_did_it > 0) parts.push(`${counts.i_did_it}× umgesetzt`);

  return parts.length > 0 ? `Letzte Loopy-Rückmeldungen: ${parts.join(", ")}.` : null;
}

// ── Per-pattern negative feedback (Memory tab "Stimmt nicht") ────────────────
//
// Stored separately from coach-message feedback. Each tap on "Stimmt nicht"
// on a pattern card increments that pattern's counter. At 3+ taps the card is
// grayed out in the Memory tab to signal Loopy's reduced confidence in it.

const PATTERN_NEGATIVE_KEY = "loopy_pattern_neg_v1";

export type PatternNegativeMap = Record<string, number>; // patternId → negative tap count

export async function loadPatternNegativeCounts(
  consents: ConsentBlock[],
): Promise<PatternNegativeMap> {
  if (!digitalTwinConsentGranted(consents)) return {};
  try {
    const raw = await AsyncStorage.getItem(PATTERN_NEGATIVE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as PatternNegativeMap;
  } catch {
    return {};
  }
}

export async function incrementPatternNegative(
  patternId: string,
  consents: ConsentBlock[],
): Promise<PatternNegativeMap> {
  if (!digitalTwinConsentGranted(consents)) return {};
  const current = await loadPatternNegativeCounts(consents);
  const next: PatternNegativeMap = { ...current, [patternId]: (current[patternId] ?? 0) + 1 };
  try {
    await AsyncStorage.setItem(PATTERN_NEGATIVE_KEY, JSON.stringify(next));
  } catch {
    // silent fail
  }
  return next;
}

// ── Per-pattern POSITIVE feedback (Memory tab "Stimmt") ──────────────────────
//
// Symmetric to the negative counter. Each tap on "Stimmt" on a pattern card
// increments the positive counter. Confirmed patterns get source "user_confirmed"
// and display with elevated confidence in the Memory tab.

const PATTERN_POSITIVE_KEY = "loopy_pattern_pos_v1";

export type PatternPositiveMap = Record<string, number>; // patternId → positive tap count

export async function loadPatternPositiveCounts(
  consents: ConsentBlock[],
): Promise<PatternPositiveMap> {
  if (!digitalTwinConsentGranted(consents)) return {};
  try {
    const raw = await AsyncStorage.getItem(PATTERN_POSITIVE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as PatternPositiveMap;
  } catch {
    return {};
  }
}

export async function incrementPatternPositive(
  patternId: string,
  consents: ConsentBlock[],
): Promise<PatternPositiveMap> {
  if (!digitalTwinConsentGranted(consents)) return {};
  const current = await loadPatternPositiveCounts(consents);
  const next: PatternPositiveMap = { ...current, [patternId]: (current[patternId] ?? 0) + 1 };
  try {
    await AsyncStorage.setItem(PATTERN_POSITIVE_KEY, JSON.stringify(next));
  } catch {
    // silent fail
  }
  return next;
}

// ── Auto-generate memory items from patterns ─────────────────────────────────

import type { TwinPattern } from "./twinPatterns";

/**
 * Convert detected TwinPatterns into TwinMemoryItems.
 * Patterns confirmed by the user (positiveMap[id] >= 1) get source "user_confirmed"
 * and their confidence is boosted to at least "Medium".
 */
export function patternsToMemoryItems(
  patterns: TwinPattern[],
  today: string,
  positiveMap: PatternPositiveMap = {},
): TwinMemoryItem[] {
  return patterns.map((p) => {
    const memId = `pattern-${p.id}`;
    const posCount = positiveMap[memId] ?? 0;
    const isConfirmed = posCount >= 1;

    // Boost confidence if user confirmed
    let confidence = p.confidence;
    if (isConfirmed) {
      if (confidence === "Low") confidence = "Medium";
      // Medium/High stay as-is (already reliable)
    }

    return {
      id: memId,
      statement: p.description,
      category: "pattern" as const,
      confidence,
      createdAt: p.first_detected_at,
      updatedAt: today,
      source: isConfirmed ? ("user_confirmed" as const) : ("automatic" as const),
      pillars: p.related_pillars,
    };
  });
}
