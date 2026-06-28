// FoodLoop Score-Impact Engine — the Score-to-Cart feedback loop.
//
// Purchases, product usage, completed Connect sessions and finished
// protocols/workouts emit small, capped, confidence-weighted contributions to
// individual pillars. Rules:
//   - A purchase alone produces only a weak *expected* impact (≈ invisible).
//   - Genuine usage + plausible feedback produces *observed* impact.
//   - Sustained positive usage/feedback produces *confirmed* impact.
//   - Poor tolerance / worse outcomes produce *negative* impact.
//   - Active dismissals never raise the score; they only suppress future recs.
// Everything is deterministic: the contribution depends only on the event set,
// never on wall-clock time.

import {
  PillarKey,
  ProductUsageEvent,
  PurchaseEvent,
  ScoreImpactEvent,
} from "./types";

// Per-event base magnitudes (pillar points, before confidence weighting).
const KIND_BASE: Record<ScoreImpactEvent["kind"], number> = {
  expected: 0.4,
  observed: 1.0,
  confirmed: 1.6,
  negative: -1.4,
  dismissed: 0,
};

// Hard caps so the loop can never dominate the deterministic score.
export const PILLAR_IMPACT_CAP = 3; // max abs points added to one pillar
export const PURCHASE_WINDOW_DAYS = 21; // purchases older than this stop nudging

function daysBetween(a: string, b: string): number {
  const da = new Date(a + "T12:00:00").getTime();
  const db = new Date(b + "T12:00:00").getTime();
  return Math.round((db - da) / 86_400_000);
}

/** A read-only completed Connect session (resolved to its pillar by the caller). */
export interface CompletedSession {
  id: string;
  pillar: PillarKey;
  date: string; // YYYY-MM-DD
}

/** A finished protocol / plan action (read-only). */
export interface CompletedProtocol {
  id: string;
  pillar: PillarKey;
  date: string;
}

export interface ImpactInput {
  todayDate: string;
  baseConfidence: number; // score.confidence (0-1)
  purchases: PurchaseEvent[];
  usage: ProductUsageEvent[];
  sessions: CompletedSession[];
  protocols: CompletedProtocol[];
}

/**
 * Turn raw events into transparent, signed pillar contributions.
 * Each event carries its own confidence; the aggregate is clamped per pillar.
 */
export function buildImpactEvents(input: ImpactInput): ScoreImpactEvent[] {
  const { todayDate, baseConfidence } = input;
  const events: ScoreImpactEvent[] = [];

  // --- Purchases → weak expected impact (decays, never meaningful alone) ---
  for (const p of input.purchases) {
    const age = daysBetween(p.date, todayDate);
    if (age < 0 || age > PURCHASE_WINDOW_DAYS) continue;
    const decay = 1 - age / (PURCHASE_WINDOW_DAYS + 1);
    const confidence = round2(0.3 * baseConfidence * decay);
    events.push({
      id: `imp_pur_${p.id}`,
      pillar: p.pillar,
      kind: "expected",
      value: KIND_BASE.expected,
      confidence,
      source: "purchase",
      productId: p.productId,
      refId: p.id,
      date: p.date,
      label: "Kauf erfasst — erwarteter Effekt (gering, bis zur Nutzung)",
    });
  }

  // --- Usage + feedback → observed / confirmed / negative ---
  for (const u of input.usage) {
    const age = daysBetween(u.date, todayDate);
    if (age < 0 || age > PURCHASE_WINDOW_DAYS) continue;

    if (!u.used) {
      events.push({
        id: `imp_use_${u.id}`,
        pillar: u.pillar,
        kind: "dismissed",
        value: 0,
        confidence: 0,
        source: "usage",
        productId: u.productId,
        refId: u.id,
        date: u.date,
        label: "Nicht genutzt — kein Score-Effekt",
      });
      continue;
    }

    if (!u.tolerated || u.scoreChange === "schlechter") {
      events.push({
        id: `imp_use_${u.id}`,
        pillar: u.pillar,
        kind: "negative",
        value: KIND_BASE.negative * (u.tolerated ? 0.7 : 1),
        confidence: round2(0.6 * baseConfidence),
        source: "usage",
        productId: u.productId,
        refId: u.id,
        date: u.date,
        label: u.tolerated
          ? "Genutzt, aber Score schlechter — Empfehlung wird zurückgefahren"
          : "Schlecht vertragen — Empfehlung wird zurückgefahren",
      });
      continue;
    }

    const helpfulFactor = Math.max(0, Math.min(1, (u.helpful - 1) / 4));
    const confirmed =
      u.scoreChange === "besser" && u.recommendAgain && u.helpful >= 4;
    const kind: ScoreImpactEvent["kind"] = confirmed ? "confirmed" : "observed";
    events.push({
      id: `imp_use_${u.id}`,
      pillar: u.pillar,
      kind,
      value: round2(KIND_BASE[kind] * (0.4 + 0.6 * helpfulFactor)),
      confidence: round2((confirmed ? 0.8 : 0.55) * baseConfidence),
      source: "usage",
      productId: u.productId,
      refId: u.id,
      date: u.date,
      label: confirmed
        ? "Genutzt + positiv bestätigt — bestätigter Effekt"
        : "Genutzt — beobachteter Effekt",
    });
  }

  // --- Completed Connect sessions → small observed contribution (read-only) ---
  for (const s of input.sessions) {
    const age = daysBetween(s.date, todayDate);
    if (age < 0 || age > PURCHASE_WINDOW_DAYS) continue;
    const decay = 1 - age / (PURCHASE_WINDOW_DAYS + 1);
    events.push({
      id: `imp_ses_${s.id}`,
      pillar: s.pillar,
      kind: "observed",
      value: round2(0.7 * decay),
      confidence: round2(0.6 * baseConfidence),
      source: "connect_session",
      refId: s.id,
      date: s.date,
      label: "Absolvierte Session — beobachteter Effekt",
    });
  }

  // --- Finished protocols / plan actions → tiny observed contribution ---
  for (const pr of input.protocols) {
    const age = daysBetween(pr.date, todayDate);
    if (age < 0 || age > PURCHASE_WINDOW_DAYS) continue;
    events.push({
      id: `imp_pro_${pr.id}`,
      pillar: pr.pillar,
      kind: "observed",
      value: 0.4,
      confidence: round2(0.5 * baseConfidence),
      source: "protocol",
      refId: pr.id,
      date: pr.date,
      label: "Protokoll erledigt — beobachteter Effekt",
    });
  }

  return events;
}

export interface ImpactSummary {
  perPillar: Record<PillarKey, number>; // capped points per pillar
  total: number; // sum of capped contributions
  events: ScoreImpactEvent[];
}

/** Aggregate events into a capped per-pillar adjustment for computeScore. */
export function aggregateImpact(events: ScoreImpactEvent[]): ImpactSummary {
  const perPillar: Record<PillarKey, number> = {
    recover: 0,
    move: 0,
    fuel: 0,
    mind: 0,
  };
  for (const e of events) {
    perPillar[e.pillar] += e.value * e.confidence;
  }
  let total = 0;
  (Object.keys(perPillar) as PillarKey[]).forEach((k) => {
    const capped = Math.max(
      -PILLAR_IMPACT_CAP,
      Math.min(PILLAR_IMPACT_CAP, perPillar[k]),
    );
    perPillar[k] = round2(capped);
    total += perPillar[k];
  });
  return { perPillar, total: round2(total), events };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
