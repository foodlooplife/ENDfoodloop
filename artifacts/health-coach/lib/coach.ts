// FoodLoop AI Coach — context builder + safety layer + deterministic
// response generator. The Coach explains the algorithmic score; it never
// invents metrics or changes the score. A real LLM can be layered on top
// via the api-server, but this local generator always works offline.

import { categoryLabelDE } from "./scoreEngine";
import {
  CoachChip,
  CoachContextKind,
  CoachRoleId,
  ConsentBlock,
  LifeScoreResult,
  PartnerLocation,
  PillarKey,
  ProductRecommendation,
  RehabCase,
  RehabEntry,
  ScoreResult,
  SubScore,
  SubScoreKey,
  UserProfile,
} from "./types";
import type { RehabDailyRec } from "./rehabEngine";
import {
  classifyCoachSafety,
  RED_FLAG_RESPONSE,
  MEDICAL_RESPONSE,
  RED_FLAGS,
  MEDICAL_FLAGS,
} from "@workspace/coach-core";
import type { SupplementAdherenceRow, TravelPlan } from "./pillarEngines";
import type { CustomSupplement, FuelIntake } from "./types";

// Re-exported so existing imports from "./coach" keep working; the canonical
// definitions live in @workspace/coach-core (shared with the api-server LLM Coach).
// RED_FLAGS / MEDICAL_FLAGS are single-sourced here so tests never maintain
// a separate mirrored copy that could diverge silently (#145).
export { RED_FLAG_RESPONSE, MEDICAL_RESPONSE, RED_FLAGS, MEDICAL_FLAGS };

import type { Protocol } from "./types";

export interface CoachResponse {
  text: string;
  chips: CoachChip[];
  /** Compact labels of the data inputs that shaped this reply (shown as transparency line). */
  dataSources?: string[];
}

// Reusable inline actions for Coach replies.
const CHIP = {
  why: { id: "why", label: "Erklär warum", icon: "help-circle", kind: "ask", value: "Warum ist mein Score heute so?" } as CoachChip,
  adjust: { id: "adjust", label: "Plan anpassen", icon: "sliders", kind: "ask", value: "Pass meinen Plan an" } as CoachChip,
  toPlan: { id: "to-plan", label: "Zum Tagesplan", icon: "calendar", kind: "route", value: "/" } as CoachChip,
  toScore: { id: "to-score", label: "Score-Details", icon: "target", kind: "route", value: "/score-detail" } as CoachChip,
  toDiscover: { id: "to-discover", label: "Mobility finden", icon: "map-pin", kind: "route", value: "/discover" } as CoachChip,
  toShop: { id: "to-shop", label: "Passende Produkte", icon: "shopping-bag", kind: "route", value: "/(tabs)/shop" } as CoachChip,
  toCheckin: { id: "to-checkin", label: "Atemprotokoll", icon: "wind", kind: "route", value: "/checkin" } as CoachChip,
  toConnect: { id: "to-connect", label: "Community & Partner", icon: "users", kind: "route", value: "/discover" } as CoachChip,
  toRehab: { id: "to-rehab", label: "Reha öffnen", icon: "activity", kind: "route", value: "/rehab" } as CoachChip,
  toPillars: { id: "to-pillars", label: "Säulen ansehen", icon: "grid", kind: "route", value: "/pillars" } as CoachChip,
  toFoodLoopCoach: { id: "to-foodloop-coach", label: "Profil ansehen", icon: "user-check", kind: "route", value: "/partner/foodloop-coaches" } as CoachChip,
};

/**
 * Build a "Profil ansehen" chip that deep-links to a specific partner's
 * Connect profile. Use this wherever the Coach names a concrete partner so
 * the user can navigate directly to the profile without going via /discover.
 */
function partnerChip(partner: PartnerLocation): CoachChip {
  return {
    id: `partner-${partner.id}`,
    label: "Profil ansehen",
    icon: partner.icon,
    kind: "route",
    value: `/partner/${partner.id}`,
  };
}

/** Remove chips with duplicate ids, preserving first occurrence. */
function dedupeChips(chips: CoachChip[]): CoachChip[] {
  const seen = new Set<string>();
  return chips.filter((c) => {
    if (seen.has(c.id)) return false;
    seen.add(c.id);
    return true;
  });
}

/**
 * Build a "Jetzt buchen" chip that deep-links directly to the booking screen
 * for a specific session. Use this whenever the Coach names a concrete session
 * (e.g. "Yin & Restore um 18:45") so the user can confirm without leaving chat.
 */
function bookChip(partner: PartnerLocation, session: { id: string; title: string }): CoachChip {
  return {
    id: `book-${partner.id}-${session.id}`,
    label: "Jetzt buchen",
    icon: "calendar",
    kind: "route",
    value: `/book?partnerId=${partner.id}&sessionId=${session.id}`,
  };
}

/**
 * Compact, read-only rehab snapshot for the Coach. The Coach explains the
 * deterministic daily recommendation; it never re-derives it or contradicts it.
 */
export interface RehabCoachContext {
  /** Human label of the injury type, e.g. "Kreuzband (ACL)" */
  caseLabel: string;
  /** Body area, e.g. "Knie" */
  bodyArea: string;
  /** Weeks since the injury / OP date */
  weeks: number;
  /** Current rehab phase label, e.g. "Kraft & Symmetrie" */
  phaseLabel: string;
  /** Focus description of the current phase */
  phaseFocus: string;
  /** The recommended daily intensity: "rest" | "mobility" | "light" | "load" | "progress" */
  intensity: RehabDailyRec["intensity"];
  /** The engine-generated rationale string (already medizin-sicher) */
  rationale: string;
  /** The headline from the engine, e.g. "Heute Mobility statt Belastung" */
  headline: string;
  /** Max training load in % of normal (0..100) */
  loadCap: number;
  /** Factors listed in the engine rationale */
  reasons: string[];
  /** Whether a daily entry has been logged */
  hasEntry: boolean;
  /** Latest self-reported pain (0–10), null if no entry */
  latestPain: number | null;
  /** Latest self-reported mobility (%), null if no entry */
  latestMobility: number | null;
  /** Latest self-reported symmetry (%), null if no entry */
  latestSymmetry: number | null;
  /** Whether the user is time-eligible for a higher phase but held back by criteria. */
  gated?: boolean;
  /** Specific reason the user is gated (human-readable, from engine). Null when not gated. */
  gateReason?: string | null;
  /** Whether the phase advanced since the last-seen checkpoint (requires external tracking). */
  phaseChanged?: boolean;
  /** Previous phase label when a transition occurred; null if no change. */
  prevPhaseLabel?: string | null;
}

// ---------- coach roles (deterministic personas) ----------
//
// A role tunes TONE, FOCUS and which levers the Coach leads with — but never
// the score and never the safety layer. Some roles (rehab, longevity) SHARPEN
// safety with extra red-/medical-flags so a body-/age-focused persona can never
// drift into diagnosis. The role is always *referenced* in the reply so the
// user knows which persona is speaking.

export interface CoachRole {
  id: CoachRoleId;
  label: string; // German display name
  short: string; // one-line tagline for the picker
  icon: string; // Feather icon
  focus: PillarKey | null; // pillar this persona emphasises (null = limiting)
  tone: string; // descriptor (kept for transparency / future LLM prompt)
  focusLine: string; // role lead referenced in every reply
  extraMedicalFlags?: string[]; // sharpen the medical-safety net
}

export const COACH_ROLES: Record<CoachRoleId, CoachRole> = {
  balanced: {
    id: "balanced",
    label: "FoodLoop Coach",
    short: "Ausgewogen über alle Säulen",
    icon: "zap",
    focus: null,
    tone: "neutral, klar",
    focusLine: "",
  },
  performance: {
    id: "performance",
    label: "Performance Coach",
    short: "Leistung & Belastung steuern",
    icon: "trending-up",
    focus: "move",
    tone: "fokussiert, antreibend",
    focusLine: "Wir maximieren Leistung — Belastung sauber steuern und Recovery absichern.",
  },
  nutrition: {
    id: "nutrition",
    label: "Ernährungs-Coach",
    short: "Protein, Timing, Hydration",
    icon: "coffee",
    focus: "fuel",
    tone: "präzise, pragmatisch",
    focusLine: "Wir optimieren deine Ernährung — Protein, Timing und Hydration.",
  },
  sleep: {
    id: "sleep",
    label: "Schlaf-Coach",
    short: "Schlaf & Erholung priorisieren",
    icon: "moon",
    focus: "recover",
    tone: "ruhig, entlastend",
    focusLine: "Wir priorisieren Schlaf & Erholung — Routine, Timing und weniger Reize am Abend.",
  },
  rehab: {
    id: "rehab",
    label: "Reha-Coach",
    short: "Behutsam zurück zur Belastung",
    icon: "shield",
    focus: "recover",
    tone: "vorsichtig, konservativ",
    focusLine: "Wir gehen behutsam vor — Belastung dosieren und Beschwerden respektieren. Das ist kein medizinischer Rat.",
    extraMedicalFlags: ["schmerz", "verletzung", "physio", "reha", "entzündung", "op", "gelenk"],
  },
  longevity: {
    id: "longevity",
    label: "Longevity-Coach",
    short: "Langfristig & konsistent",
    icon: "heart",
    focus: "recover",
    tone: "langfristig, gelassen",
    focusLine: "Wir denken langfristig — Konsistenz schlägt Intensität.",
    extraMedicalFlags: ["blutdruck", "cholesterin", "vorsorge"],
  },
  mental: {
    id: "mental",
    label: "Mental-Coach",
    short: "Fokus & Stressregulation",
    icon: "smile",
    focus: "mind",
    tone: "achtsam, unterstützend",
    focusLine: "Wir stärken Fokus & Stressregulation — Atmung, Pausen und Schlaf.",
  },
  executive: {
    id: "executive",
    label: "Executive-Coach",
    short: "Leistungsfähig unter Druck",
    icon: "briefcase",
    focus: "mind",
    tone: "effizient, direkt",
    focusLine: "Wir halten dich unter Druck leistungsfähig — Energie und Fokus gezielt managen.",
  },
  beginner: {
    id: "beginner",
    label: "Einsteiger-Coach",
    short: "Kleine, machbare Schritte",
    icon: "user",
    focus: "move",
    tone: "geduldig, ermutigend",
    focusLine: "Wir starten einfach — kleine, machbare Schritte, die du durchhältst.",
  },
  athlete: {
    id: "athlete",
    label: "Athleten-Coach",
    short: "Wettkampfniveau & Regeneration",
    icon: "award",
    focus: "move",
    tone: "ambitioniert, strukturiert",
    focusLine: "Wir trainieren auf Wettkampfniveau — Last, Regeneration und Fuel im Takt.",
  },
  weightloss: {
    id: "weightloss",
    label: "Abnehm-Coach",
    short: "Moderates Defizit halten",
    icon: "activity",
    focus: "fuel",
    tone: "motivierend, nachhaltig",
    focusLine: "Wir halten ein moderates Defizit — Protein hoch, Bewegung konstant.",
  },
};

export const COACH_ROLE_ORDER: CoachRoleId[] = [
  "balanced",
  "performance",
  "sleep",
  "nutrition",
  "mental",
  "rehab",
  "longevity",
  "athlete",
  "beginner",
  "weightloss",
  "executive",
];

export function coachRole(id: CoachRoleId): CoachRole {
  return COACH_ROLES[id] ?? COACH_ROLES.balanced;
}

/** Prefix a base reply with the active role's lead so it references the persona. */
function decorateWithRole(res: CoachResponse, roleId: CoachRoleId): CoachResponse {
  const role = coachRole(roleId);
  if (!role.focusLine) return res; // balanced → unchanged
  return { ...res, text: `${role.focusLine}\n\n${res.text}` };
}

export interface CoachContext {
  userProfile: {
    displayName: string;
    primaryGoal: string;
    trainingLevel: string;
    dietaryStyle: string;
  };
  today: { date: string; score: number; category: string; confidence: number };
  pillars: { recover: number; move: number; fuel: number; mind: number };
  drivers: { title: string; explanation: string; direction: string; action?: string }[];
  allowedActions: string[];
  restrictions: string[];
  // Supplementary score components (Consistency / Social / Lifestyle). The
  // Coach may acknowledge these to stay consistent with what the user sees on
  // Today, but it never changes the score — these are read-only context.
  lifeScore?: {
    total: number;
    subScores: { key: SubScoreKey; label: string; score: number; summary: string }[];
    weakestSub: { key: SubScoreKey; label: string; score: number; summary: string } | null;
    strongestSub: { key: SubScoreKey; label: string; score: number; summary: string } | null;
  };
  // Active rehab case (read-only snapshot). The Coach explains the engine's
  // daily recommendation; it never re-derives it or contradicts it.
  rehab?: RehabCoachContext;
  // Compact travel plan summary when a trip is active. The Coach cites the
  // destination, direction, and key adjustments in jetlag / travel answers.
  trip?: {
    destination: string;
    direction: string;
    directionLabel: string;
    adjustDays: number;
    bedtimeShifted: string;
    caffeineCutoffShifted: string;
    summary: string;
  } | null;
}

export function buildCoachContext(
  score: ScoreResult,
  profile: UserProfile,
  life?: LifeScoreResult | null,
  rehabSnap?: RehabCoachContext | null,
  travelPlan?: TravelPlan | null,
): CoachContext {
  const recoverLow = score.pillars.recover.score < 60;
  return {
    userProfile: {
      displayName: profile.displayName,
      primaryGoal: profile.primaryGoal,
      trainingLevel: profile.trainingLevel,
      dietaryStyle: profile.dietaryStyle,
    },
    today: {
      date: score.date,
      score: life ? life.total : score.total,
      category: life ? life.category : score.category,
      confidence: score.confidence,
    },
    pillars: {
      recover: score.pillars.recover.score,
      move: score.pillars.move.score,
      fuel: score.pillars.fuel.score,
      mind: score.pillars.mind.score,
    },
    drivers: score.drivers.slice(0, 4).map((d) => ({
      title: d.title,
      explanation: d.explanation,
      direction: d.direction,
      action: d.recommendedAction,
    })),
    allowedActions: recoverLow
      ? ["Mobility", "Zone 2", "Atemprotokoll", "Frühes Abendessen"]
      : ["Geplantes Training", "Mobility", "Post-Workout Fuel"],
    restrictions: recoverLow ? ["Kein HIIT", "Kein spätes Koffein"] : [],
    lifeScore: life ? lifeScoreContext(life) : undefined,
    rehab: rehabSnap ?? undefined,
    trip: travelPlan
      ? {
          destination: travelPlan.destination,
          direction: travelPlan.direction,
          directionLabel: travelPlan.directionLabel,
          adjustDays: travelPlan.adjustDays,
          bedtimeShifted: travelPlan.bedtimeShifted,
          caffeineCutoffShifted: travelPlan.caffeineCutoffShifted,
          summary: travelPlan.summary,
        }
      : undefined,
  };
}

/**
 * Build the compact rehab snapshot that the Coach reads. Call this in the
 * component layer when an active rehab case exists; pass the result as
 * `rehabCtx` to `generateCoachResponse`.
 *
 * The snapshot is a pure, readonly mirror of engine outputs — the Coach never
 * re-derives the daily recommendation; it only explains the one already made.
 */
export function buildRehabCoachContext(
  rehabCase: RehabCase,
  entry: RehabEntry | null,
  rec: RehabDailyRec,
  weeks: number,
  phaseLabel: string,
  phaseFocus: string,
  opts: {
    gated?: boolean;
    gateReason?: string | null;
    phaseChanged?: boolean;
    prevPhaseLabel?: string | null;
  } = {},
): RehabCoachContext {
  return {
    caseLabel: rehabCase.label,
    bodyArea: rehabCase.bodyArea,
    weeks,
    phaseLabel,
    phaseFocus,
    intensity: rec.intensity,
    rationale: rec.rationale,
    headline: rec.headline,
    loadCap: rec.loadCap,
    reasons: rec.reasons,
    hasEntry: rec.hasEntry,
    latestPain: entry?.pain ?? null,
    latestMobility: entry?.mobility ?? null,
    latestSymmetry: entry?.symmetry ?? null,
    gated: opts.gated ?? false,
    gateReason: opts.gateReason ?? null,
    phaseChanged: opts.phaseChanged ?? false,
    prevPhaseLabel: opts.prevPhaseLabel ?? null,
  };
}

/** Compact, read-only summary of the supplementary sub-scores for the Coach. */
function lifeScoreContext(life: LifeScoreResult): NonNullable<CoachContext["lifeScore"]> {
  const subs = subScoresOf(life).map((s) => ({
    key: s.key,
    label: s.label,
    score: s.score,
    summary: s.summary,
  }));
  const sorted = [...subs].sort((a, b) => a.score - b.score);
  return {
    total: life.total,
    subScores: subs,
    weakestSub: sorted[0] ?? null,
    strongestSub: sorted[sorted.length - 1] ?? null,
  };
}

/** The three supplementary sub-scores in a stable order. */
function subScoresOf(life: LifeScoreResult): SubScore[] {
  return [life.consistency, life.social, life.lifestyle];
}

// ---------- safety layer ----------
// The flags + responses live in @workspace/coach-core so the api-server LLM
// Coach enforces the IDENTICAL guardrails. This wrapper just adds the active
// role's extra medical flags (rehab/longevity sharpen the medical net).
export function checkSafety(
  input: string,
  roleId: CoachRoleId = "balanced",
): "red" | "medical" | "ok" {
  return classifyCoachSafety(input, coachRole(roleId).extraMedicalFlags ?? []);
}

// ---------- daily summary (structured) ----------
/**
 * True when all three supplementary sub-scores are ≥ 70 — the threshold for a
 * "Life Score celebration" note. Exported so tests can assert the boundary.
 */
export function allSubsStrong(life: LifeScoreResult): boolean {
  return subScoresOf(life).every((s) => s.score >= 70);
}

/**
 * One-sentence overview of today's Biological Score, optionally enriched with
 * a nudge about the weakest supplementary sub-score when it is below 60, or a
 * one-line celebration when ALL sub-scores are ≥ 70 (#99).
 */
export function dailySummary(score: ScoreResult, life?: LifeScoreResult | null): string {
  const cat = categoryLabelDE(score.category).toLowerCase();
  const limiting = score.drivers.find((d) => d.direction === "negative");
  let text =
    `Dein Score liegt heute bei ${score.total}/100 (${cat}).` +
    (limiting ? ` Der limitierende Faktor ist ${pillarName(limiting.pillar)}: ${limiting.explanation}` : "");

  if (life) {
    if (allSubsStrong(life)) {
      text +=
        " — Alle drei Life-Score-Säulen stark (≥ 70) — Consistency, Social und Lifestyle auf einem guten Niveau. Weiter so.";
    } else {
      const nudge = weakSubScoreNudge(life);
      if (nudge) text += ` — ${nudge}`;
    }
  }

  return text;
}

function pillarName(p: string) {
  return { recover: "Recover", move: "Move", fuel: "Fuel", mind: "Mind" }[p] ?? p;
}

// ---------- score components (Consistency/Social/Lifestyle) ----------
// The Coach can acknowledge these to match what the user sees on Today. It only
// EXPLAINS them — it never recomputes or changes the score.

/** Keyword routing from a free-text question to a supplementary sub-score. */
const SUB_KEYWORDS: Record<SubScoreKey, string[]> = {
  consistency: [
    "consistency",
    "konstanz",
    "streak",
    "dranbleib",
    "dran bleib",
    "diszipl",
    "verlässlich",
    "regelmäßigkeit",
    "durchhalt",
  ],
  social: [
    "social",
    "community",
    "gruppe",
    "buddy",
    "buddies",
    "freunde",
    "vernetz",
    "einsam",
    "kontakt",
    "anschluss",
  ],
  lifestyle: [
    "lifestyle",
    "lebensstil",
    "rhythmus",
    "alltag",
    "gewohnheit",
    "tagesablauf",
    "schlafrhythmus",
  ],
};

function detectSubScore(q: string): SubScoreKey | null {
  for (const key of ["consistency", "social", "lifestyle"] as SubScoreKey[]) {
    if (SUB_KEYWORDS[key].some((w) => q.includes(w))) return key;
  }
  return null;
}

/** A claim-free, deterministic reply focused on one supplementary sub-score. */
function subScoreReply(sub: SubScore): CoachResponse {
  const strong = sub.score >= 70;
  const driver = sub.factors[0];
  const lead = `Deine ${sub.label} liegt bei ${sub.score}/100 — ${sub.summary}`;

  let tip: string;
  let chips: CoachChip[];
  switch (sub.key) {
    case "consistency":
      tip = strong
        ? "Bleib auf der Linie: ein täglicher Mini-Anker (15-Sekunden-Check-in oder kurzes Atemprotokoll) hält deinen Streak am Laufen."
        : "Setz dir einen kleinen täglichen Anker: ein 15-Sekunden-Check-in oder ein kurzes Atemprotokoll baut die Konstanz wieder auf.";
      chips = [CHIP.toCheckin, CHIP.toPlan];
      break;
    case "social":
      tip = strong
        ? "Stark vernetzt — nutze den Rückenwind: eine gemeinsame Session oder Challenge hält die Community-Routine lebendig."
        : "Ein kleiner sozialer Schritt hebt das: tritt einer Gruppe bei oder buche eine Partner-Session in deinem Umfeld.";
      chips = [CHIP.toConnect, CHIP.toScore];
      break;
    default: // lifestyle
      tip = strong
        ? "Dein Alltag trägt dich — halte feste Schlaf- und Essenszeiten bei, das stabilisiert Recover und Mind."
        : "Verankere feste Zeiten: ein konstanter Schlafrhythmus und ein frühes Abendessen glätten deinen Alltag spürbar.";
      chips = [CHIP.toCheckin, CHIP.toScore];
      break;
  }

  return {
    text: [
      lead,
      "",
      driver ? `Wichtigster Treiber: ${driver.detail}` : "",
      "",
      tip,
      "",
      "Diese Verhaltens-Komponente verändert deinen Biological Score nicht direkt — sie zeigt dein Verhaltensmuster.",
    ]
      .filter((l, i, a) => l !== "" || (a[i - 1] !== "" && a[i - 1] !== undefined))
      .join("\n"),
    chips,
  };
}

/** One-line nudge appended to general replies when a sub-score is notably weak. */
function weakSubScoreNudge(life: LifeScoreResult): string | null {
  const subs = subScoresOf(life);
  const weakest = [...subs].sort((a, b) => a.score - b.score)[0];
  if (!weakest || weakest.score >= 60) return null;
  return `Begleit-Score: ${weakest.label} ist mit ${weakest.score}/100 dein schwächster — ${weakest.summary}`;
}

// ---------- response generator ----------
const SUGGESTED_QUESTIONS_BASE = [
  "Was ist heute mein wichtigster Hebel?",
  "Soll ich heute intensiv trainieren?",
  "Was esse ich nach dem Training?",
  "Warum ist mein Recovery niedrig?",
];

/** Sub-score-specific suggested questions, keyed by SubScoreKey. */
const SUB_SCORE_QUESTIONS: Record<SubScoreKey, string> = {
  consistency: "Wie steht es um meinen Streak?",
  social: "Wie ist meine Community-Einbindung?",
  lifestyle: "Wie ist mein Alltag-Rhythmus?",
};

/** Role-specific lead question prepended to the generic suggestions. */
const ROLE_QUESTION: Record<CoachRoleId, string | null> = {
  balanced: null,
  performance: "Wie steuere ich heute meine Belastung?",
  nutrition: "Wie treffe ich heute meine Protein- und Fuel-Ziele?",
  sleep: "Wie verbessere ich heute meinen Schlaf?",
  rehab: "Wie belaste ich mich heute behutsam?",
  longevity: "Was bringt mir langfristig am meisten?",
  mental: "Wie senke ich heute meinen Stress?",
  executive: "Wie bleibe ich heute fokussiert und energiegeladen?",
  beginner: "Was ist heute ein einfacher erster Schritt?",
  athlete: "Wie plane ich Training und Regeneration heute optimal?",
  weightloss: "Wie halte ich heute mein Defizit, ohne auszubrennen?",
};

/**
 * Returns suggested Coach questions. The active role's lead question comes
 * first; a weak score component replaces the last entry with a targeted
 * prompt. Deterministic — same inputs → same list.
 */
export function suggestedQuestions(
  roleId: CoachRoleId = "balanced",
  life?: LifeScoreResult | null,
): string[] {
  const lead = ROLE_QUESTION[roleId];
  let base = lead
    ? [lead, ...SUGGESTED_QUESTIONS_BASE.filter((q) => q !== lead)].slice(0, 4)
    : [...SUGGESTED_QUESTIONS_BASE];

  if (life) {
    const subs = subScoresOf(life);
    const weakest = [...subs].sort((a, b) => a.score - b.score)[0];
    if (weakest && weakest.score < 60) {
      base = [...base.slice(0, -1), SUB_SCORE_QUESTIONS[weakest.key]];
    }
  }
  return base;
}

/** Backward-compatible plain-text reply (delegates to the structured generator). */
export function generateCoachReply(
  question: string,
  score: ScoreResult,
  partners: PartnerLocation[],
): string {
  return generateCoachResponse(question, score, partners).text;
}

/**
 * Deterministic, claim-free explanation of a single shop recommendation.
 * Ties the product back to its triggering pillar/driver, always leads with the
 * free alternative, surfaces what to observe, and never makes a medical claim.
 * Routes any medical wording through the existing safety layer.
 *
 * Pass `partners` so that coaching products (FoodLoop Coaches) can surface a
 * direct "Jetzt buchen" chip instead of only the profile link.
 */
/**
 * True when the user has granted consent block F (partner data / product
 * recommendations). When no consent list is passed the guard is skipped so
 * callers that don't track consents keep working as before.
 */
function hasConsentF(consents?: ConsentBlock[]): boolean {
  if (!consents) return true;
  const block = consents.find((c) => c.id === "F");
  return block ? block.enabled : true;
}

export function explainProductRecommendation(
  rec: ProductRecommendation,
  score: ScoreResult,
  partners?: PartnerLocation[],
  consents?: ConsentBlock[],
): CoachResponse {
  const product = rec.product;

  // Consent guard (#36): if the product requires consent F and it is not
  // granted, refuse to explain it — even when the caller didn't pre-filter.
  if (product.requiresConsent && !hasConsentF(consents)) {
    return {
      text: "Dieses Produkt ist aktuell nicht verfügbar — es erfordert eine Datenfreigabe, die du noch nicht aktiviert hast. Du kannst das unter Datenschutz in deinem Profil ändern.",
      chips: [
        { id: "to-privacy", label: "Datenschutz", icon: "shield", kind: "route", value: "/profile" } as CoachChip,
        CHIP.toScore,
      ],
    };
  }

  // Even though the text is system-generated, guard against medical wording in
  // the product copy so the Coach never relays an unsafe claim.
  const safety = checkSafety(
    `${product.reason} ${product.observe} ${product.safetyNotes ?? ""}`,
  );
  if (safety === "red") return { text: RED_FLAG_RESPONSE, chips: [] };
  if (safety === "medical") return { text: MEDICAL_RESPONSE, chips: [] };

  const pillar = pillarName(rec.pillar);
  const pillarScore = Math.round(score.pillars[rec.pillar].score);
  const conf = Math.round(rec.confidence * 100);

  const lines: string[] = [
    `Du fragst, warum ich dir ${product.name} vorschlage.`,
    "",
    `Auslöser: ${rec.triggerLabel}. ${rec.reason}`,
    "",
    `Zuerst die kostenlose Option (${pillar} bei ${pillarScore}/100): ${product.freeAlternative.title} — ${product.freeAlternative.detail}`,
    "",
    `Wenn du das Produkt nutzt, achte auf: ${rec.observe}`,
  ];
  if (product.safetyNotes) {
    lines.push("", `Sicherheit: ${product.safetyNotes}`);
  }
  lines.push(
    "",
    `Konfidenz ${conf} % · ${rec.optional ? "optional" : "empfohlen"}. Ein Kauf allein verbessert deinen Score nicht — Nutzung und dein Feedback zählen. Das ist kein medizinischer Rat.`,
  );

  const chips: CoachChip[] = [
    { id: "to-product", label: "Produkt ansehen", icon: "shopping-bag", kind: "route", value: `/product/${product.id}` },
    CHIP.toScore,
  ];
  // For products linked to a known partner, inject a "Profil ansehen" chip so
  // the user can navigate directly to that partner's Connect profile. Works for
  // any partner whose name matches product.partner (not just FoodLoop Coaches).
  // For FoodLoop Coaches specifically, also inject the "Jetzt buchen" chip when
  // a session is available (incoming feature), giving a direct booking path.
  if (product.partner && partners?.length) {
    const linked = partners.find((p) => p.name === product.partner);
    if (linked) {
      const nextSession = linked.sessions[0];
      if (linked.id === "foodloop-coaches" && nextSession) {
        chips.splice(1, 0, bookChip(linked, nextSession), partnerChip(linked));
      } else {
        chips.splice(1, 0, partnerChip(linked));
      }
    } else if (product.partner === "FoodLoop Coaches") {
      chips.splice(1, 0, CHIP.toFoodLoopCoach);
    }
  } else if (product.partner === "FoodLoop Coaches") {
    chips.splice(1, 0, CHIP.toFoodLoopCoach);
  }

  return { text: lines.filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n"), chips: dedupeChips(chips) };
}

/**
 * Deterministic explanation of why a specific Connect partner was recommended.
 * Ties back to the user's limiting pillar, the partner's category and match
 * status. Never diagnoses; always ends with "kein medizinischer Rat".
 */
export function explainPartnerRecommendation(
  partner: PartnerLocation,
  score: ScoreResult,
): CoachResponse {
  const safety = checkSafety(partner.bio ?? "");
  if (safety === "red") return { text: RED_FLAG_RESPONSE, chips: [] };
  if (safety === "medical") return { text: MEDICAL_RESPONSE, chips: [] };

  const limitingPillar = (["recover", "move", "fuel", "mind"] as const)
    .reduce((a, b) => score.pillars[a].score < score.pillars[b].score ? a : b);
  const limitingScore = Math.round(score.pillars[limitingPillar].score);
  const partnerPillarScore = Math.round(score.pillars[partner.pillar].score);
  const isPrimary = partner.pillar === limitingPillar;

  const PILLAR_DE: Record<string, string> = {
    recover: "Erholung & Schlaf",
    move: "Bewegung & Training",
    fuel: "Ernährung",
    mind: "mentale Gesundheit",
  };

  const lines: string[] = [
    `Du fragst, warum ich dir ${partner.name} empfehle.`,
    "",
    isPrimary
      ? `Dein schwächster Bereich heute: ${PILLAR_DE[limitingPillar]} (${limitingScore}/100). ${partner.name} ist auf ${partner.category} spezialisiert — das unterstützt genau diesen Bereich.`
      : `Dein ${PILLAR_DE[partner.pillar]}-Score liegt bei ${partnerPillarScore}/100. ${partner.name} bietet ${partner.category}-Sessions an, die diesen Bereich stärken.`,
    "",
    partner.matchToday
      ? "Loop-Match: Das Profil passt heute gut zu deinem Score — Belastungsbereitschaft und Trainingshistorie stimmen."
      : "Allgemeine Empfehlung: Das Profil passt strukturell zu deinen Zielen, auch ohne exakten Score-Match heute.",
    "",
    `Entfernung: ${partner.distanceKm.toFixed(1)} km · Bewertung: ${partner.quality.toFixed(1)}/5.`,
    "",
    "Das ist eine Score-basierte Empfehlung — kein medizinischer Rat.",
  ];

  const nextSession = partner.sessions[0];
  const chips: CoachChip[] = [
    partnerChip(partner),
    ...(nextSession ? [bookChip(partner, nextSession)] : []),
    CHIP.toScore,
  ];

  return {
    text: lines.join("\n"),
    chips: dedupeChips(chips),
  };
}

/**
 * Deterministic explanation of why a specific protocol was recommended.
 * Ties back to the pillar score and the protocol's effects. Never diagnoses.
 */
export function explainProtocolRecommendation(
  protocol: Pick<Protocol, "id" | "title" | "pillar" | "summary" | "durationMin" | "goalTags">,
  score: ScoreResult,
): CoachResponse {
  const safety = checkSafety(protocol.summary);
  if (safety === "red") return { text: RED_FLAG_RESPONSE, chips: [] };
  if (safety === "medical") return { text: MEDICAL_RESPONSE, chips: [] };

  const pillarScore = Math.round(score.pillars[protocol.pillar].score);
  const label = pillarName(protocol.pillar);
  const goalStr = protocol.goalTags.slice(0, 3).join(", ");

  const lines: string[] = [
    `Du fragst, warum ich dir das Protokoll „${protocol.title}" empfehle.`,
    "",
    `Dein ${label}-Score liegt heute bei ${pillarScore}/100 — das Protokoll zielt genau auf diesen Bereich.`,
    "",
    protocol.summary,
    "",
    goalStr
      ? `Ziele: ${goalStr}.`
      : "",
    "",
    `Dauer: ${protocol.durationMin} Minuten — ein überschaubarer Aufwand mit messbarem Effekt auf HRV, Ruhepuls und ${label}.`,
    "",
    "Das Protokoll ist ein Baustein neben Schlaf, Ernährung und Bewegung — kein Ersatz für medizinische Betreuung.",
  ];

  const chips: CoachChip[] = [
    { id: `to-protocol-${protocol.id}`, label: "Protokoll starten", icon: "play", kind: "route", value: `/protocol/${protocol.id}` } as CoachChip,
    CHIP.toScore,
  ];

  return {
    text: lines.filter((l, i, a) => !(l === "" && (a[i - 1] === "" || a[i - 1] === undefined))).join("\n"),
    chips: dedupeChips(chips),
  };
}

// ---------- rehab explanation helpers ----------

/** Returns true when the question is about the active rehab case or its daily recommendation. */
function isRehabIntent(q: string): boolean {
  const REHAB_WORDS = [
    "reha",
    "rehab",
    "verletzung",
    "verletzt",
    "reha-modus",
    "rehamodus",
    "warum nur mobility",
    "warum keine belastung",
    "warum kein training",
    "warum heute nur",
    "warum so wenig",
    "belastungsfreigabe",
    "load cap",
    "rückkehr",
    "return to sport",
    "kreuzband",
    "acl",
    "schulter-op",
    "hüft-op",
    "knie-op",
    "muskelfaserriss",
    "zerrung",
    "schutzphase",
    "aufbauphase",
  ];
  return REHAB_WORDS.some((w) => q.includes(w));
}

/**
 * Deterministic, medizin-sichere explanation of the active rehab daily
 * recommendation. The reply mirrors what the engine already computed — it never
 * contradicts or re-derives it. Safe language: "FoodLoop empfiehlt", ends with
 * "bitte ärztlich abklären" for cautious intensities. No diagnosis, no medical
 * advice beyond the engine's own framing.
 */
function rehabExplanationReply(rehab: RehabCoachContext, score: ScoreResult): CoachResponse {
  const cautious = rehab.intensity === "rest" || rehab.intensity === "mobility";
  const noEntry = !rehab.hasEntry;

  const lines: string[] = [
    `Du bist im Reha-Modus: ${rehab.caseLabel} (${rehab.bodyArea}), Woche ${rehab.weeks}.`,
    `Aktuelle Phase: ${rehab.phaseLabel} — ${rehab.phaseFocus}`,
    "",
    `FoodLoop empfiehlt heute: ${rehab.headline}`,
    "",
    "Warum das?",
    rehab.rationale,
  ];

  if (rehab.reasons.length) {
    lines.push("", "Die ausschlaggebenden Faktoren:", ...rehab.reasons.map((r) => `• ${r}`));
  }

  if (rehab.hasEntry && (rehab.latestPain !== null || rehab.latestMobility !== null)) {
    const parts: string[] = [];
    if (rehab.latestPain !== null) parts.push(`Schmerz ${rehab.latestPain}/10`);
    if (rehab.latestMobility !== null) parts.push(`Beweglichkeit ${rehab.latestMobility} %`);
    if (rehab.latestSymmetry !== null) parts.push(`Symmetrie ${rehab.latestSymmetry} %`);
    lines.push("", `Letzte erfasste Werte: ${parts.join(" · ")}.`);
  }

  if (noEntry) {
    lines.push("", "Du hast heute noch keine Tageswerte erfasst — mit einem kurzen Log kann FoodLoop die Empfehlung präzisieren.");
  }

  lines.push(
    "",
    `Maximale Trainingsbelastung heute: ${rehab.loadCap} % der Normallast.`,
  );

  // Gate-reason (#115): tell the user exactly why the engine is holding them
  // back below the next phase even though the time window would allow it.
  if (rehab.gated && rehab.gateReason) {
    lines.push(
      "",
      `Nächste Phase noch nicht freigeschaltet: ${rehab.gateReason} Sobald diese Kriterien erfüllt sind, empfiehlt FoodLoop automatisch den nächsten Schritt.`,
    );
  }

  // Phase-change (#113): celebrate the transition and summarise what changes.
  if (rehab.phaseChanged && rehab.prevPhaseLabel) {
    lines.push(
      "",
      `Phasenwechsel: Du hast die Phase "${rehab.prevPhaseLabel}" abgeschlossen und bist jetzt in "${rehab.phaseLabel}". Der Fokus wechselt von der vorherigen Schutzarbeit zu: ${rehab.phaseFocus}`,
    );
  }

  if (cautious) {
    lines.push(
      "",
      "Halten Schmerz oder Schwellung an, bitte ärztlich abklären. FoodLoop unterstützt deinen Prozess — ersetzt aber keine medizinische Betreuung.",
    );
  } else {
    lines.push(
      "",
      "Bei unerwarteten Schmerzen oder Schwellung nach der Einheit: eine Stufe zurückgehen und im Zweifelsfall ärztlich abklären.",
    );
  }

  const chips: CoachChip[] = [
    CHIP.toRehab,
    { id: "rehab-why", label: "Warum diese Phase?", icon: "help-circle", kind: "ask", value: `Warum bin ich noch in der Phase ${rehab.phaseLabel}?` } as CoachChip,
  ];

  return {
    text: lines
      .filter((l, i, a) => !(l === "" && (a[i - 1] === "" || a[i - 1] === undefined)))
      .join("\n"),
    chips,
  };
}

/**
 * Structured Coach reply: text + inline action chips.
 *
 * The optional `roleId` selects a persona that tunes tone, focus and safety —
 * but never the score. Safety is always evaluated first (role-sharpened), then
 * the deterministic body is built, then the active role's lead is prefixed so
 * the reply references the persona. Same role + same inputs → same structure.
 */
/**
 * Derive compact data-source labels from the question intent and active score.
 * These are shown as a transparency line under each Coach reply.
 * For questions with no health/fitness signal the sources list is empty so the
 * transparency line is omitted (the answer doesn't derive from health data).
 */
function deriveDataSources(q: string, score: ScoreResult, hasRehab: boolean): string[] {
  // Off-topic questions carry no health context → no data-source label.
  if (!isHealthQuestion(q.toLowerCase())) return [];

  const sources = new Set<string>(["Biological Score"]);
  const ql = q.toLowerCase();

  if (ql.includes("schlaf") || ql.includes("hrv") || ql.includes("recover") || ql.includes("nacht"))
    sources.add("Schlaf & HRV");
  if (ql.includes("trainier") || ql.includes("workout") || ql.includes("load") || ql.includes("move"))
    sources.add("Trainingslog");
  if (ql.includes("protein") || ql.includes("essen") || ql.includes("kalorien") || ql.includes("fuel") || ql.includes("makro"))
    sources.add("Ernährungslog");
  if (ql.includes("stress") || ql.includes("fokus") || ql.includes("mind") || ql.includes("burn"))
    sources.add("Stressmarker");
  if (ql.includes("suppleme") || ql.includes("produkt") || ql.includes("shop"))
    sources.add("Supplement-Daten");
  if (hasRehab || ql.includes("reha") || ql.includes("verletz"))
    sources.add("Reha-Protokoll");

  // Always show the limiting pillar as a source
  const pillars = score.pillars;
  const limiting = (["recover", "move", "fuel", "mind"] as const)
    .reduce((a, b) => pillars[a].score < pillars[b].score ? a : b);
  const PILLAR_LABELS: Record<string, string> = {
    recover: "Recover", move: "Move", fuel: "Fuel", mind: "Mind",
  };
  sources.add(`Pillar: ${PILLAR_LABELS[limiting]}`);

  return [...sources];
}

export function generateCoachResponse(
  question: string,
  score: ScoreResult,
  partners: PartnerLocation[],
  shopRecs: ProductRecommendation[] = [],
  roleId: CoachRoleId = "balanced",
  life?: LifeScoreResult | null,
  rehabCtx?: RehabCoachContext | null,
  profile?: UserProfile | null,
  consents?: ConsentBlock[],
  trip?: CoachContext["trip"] | null,
  relatedArticle?: { id: string; title: string; category: string } | null,
): CoachResponse {
  const safety = checkSafety(question, roleId);
  if (safety === "red") return { text: RED_FLAG_RESPONSE, chips: [] };
  if (safety === "medical") return { text: MEDICAL_RESPONSE, chips: [] };

  // Consent guard: strip products that require F-consent when F is not granted.
  const filteredRecs = hasConsentF(consents)
    ? shopRecs
    : shopRecs.filter((r) => !r.product.requiresConsent);

  const base = decorateWithRole(
    buildBaseResponse(question, score, partners, filteredRecs, roleId, life, rehabCtx, profile, trip),
    roleId,
  );

  // If the user is asking for a pillar/score explanation and an article is available, append an article chip.
  if (relatedArticle && isPillarExplanationQuestion(question)) {
    const label = relatedArticle.title.length > 28
      ? relatedArticle.title.slice(0, 28) + "…"
      : relatedArticle.title;
    const articleChip: CoachChip = {
      id: `article-${relatedArticle.id}`,
      label,
      icon: "book-open",
      kind: "route",
      value: `/article/${relatedArticle.id}`,
    };
    const alreadyHasArticleChip = base.chips.some((c) => c.id.startsWith("article-"));
    if (!alreadyHasArticleChip) {
      base.chips = [...base.chips, articleChip];
    }
  }

  return {
    ...base,
    dataSources: deriveDataSources(question, score, !!rehabCtx),
  };
}

/**
 * Returns true when the question contains a clear health/fitness/score signal.
 * Intentionally strict — generic words (kochen, plan, partner, session…) are
 * NOT included so general lifestyle/cooking/travel questions fall through to the
 * general-answer path rather than triggering a scorecentric health response.
 */
/**
 * Returns true when the question asks to EXPLAIN a specific pillar or score.
 * Narrower than isHealthQuestion — only fires for explanation-seeking intent
 * combined with a pillar/score signal, so the article chip is shown only in
 * pillar-context conversations (not for every health tracking remark).
 */
function isPillarExplanationQuestion(q: string): boolean {
  const ql = q.toLowerCase();
  const EXPLAIN_SIGNALS = [
    "warum", "wieso", "weshalb", "erklär", "erkläre", "erklärung",
    "was bedeutet", "was ist", "wie funktioniert", "was beeinflusst",
    "was steckt", "was treibt", "warum ist", "niedrig", "schlecht",
    "verbessern", "optimieren", "mehr darüber", "mehr wissen", "artikel",
  ];
  const PILLAR_SIGNALS = [
    "score", "recover", "erholung", "move", "fuel", "mind",
    "pillar", "säule", "biological", "hrv", "treiber", "driver",
  ];
  return (
    EXPLAIN_SIGNALS.some((kw) => ql.includes(kw)) &&
    PILLAR_SIGNALS.some((kw) => ql.includes(kw))
  );
}

function isHealthQuestion(q: string): boolean {
  const HEALTH_KEYWORDS = [
    // pillars & score
    "score", "recover", "erholung", "hrv", "pillar", "säule", "treiber", "driver",
    // sleep (health-specific)
    "schlaf", "schlafen", "schlafdauer", "rem", "tiefschlaf", "schlafqualität",
    // training (explicit fitness context)
    "trainier", "workout", "belastung", "zone 2", "mobility", "dehnung",
    "atemprotokoll", "herzrate", "herzfrequenz", "vo2max", "acwr",
    // nutrition (diet/performance context)
    "ernähr", "protein", "kalorien", "makro", "mikro", "mahlzeit",
    "supplement", "koffein", "hydration",
    // health concepts
    "gesundheit", "fitnes", "bmi", "verletz", "muskel", "gelenk", "rücken",
    // app features (unambiguous)
    "protokoll", "check-in", "checkin", "reha", "biological",
    // score / action lever concepts
    "hebel", "lever",
    // stress / mind (health framing)
    "stress", "burnout", "meditation", "atem",
  ];
  return HEALTH_KEYWORDS.some((kw) => q.includes(kw));
}

/**
 * Build a category-appropriate helpful response for questions that don't
 * match any health/fitness pattern. The offline Coach can't access live data
 * but should try to be genuinely useful within its knowledge — not just
 * display a generic "no internet" notice.
 */
function buildOffTopicResponse(q: string): CoachResponse {
  // Live-data: weather
  if (/wetter|temperatur|regen|sonne|wolken|bewölkt|nebel|schnee|wind|vorhersage/.test(q)) {
    return {
      text: [
        "Für aktuelle Wetterdaten brauche ich Internetzugang — den habe ich im Offline-Modus nicht.",
        "",
        "Tipp: Die Wetter-App auf deinem Gerät liefert die aktuellste Vorhersage für deinen Standort.",
        "",
        "Kleiner Gesundheits-Hinweis: Kaltes oder graues Wetter kann Schlafqualität und Stimmung beeinflussen — dein Recover-Pillar zeigt, wie gut du gerade anpasst.",
      ].join("\n"),
      chips: [CHIP.toPillars],
    };
  }

  // Travel
  if (/reise|urlaub|flug|hotel|reisen|buchen|ausland|destination/.test(q)) {
    return {
      text: [
        "Ich helfe gerne bei allgemeinen Reisefragen.",
        "",
        "Für Buchungen, aktuelle Verbindungen und Preise sind spezialisierte Apps besser: Google Flights, Booking.com oder Skyscanner.",
        "",
        "Gesundheitstipp fürs Reisen: Zeitzonenwechsel (Jetlag) trifft deinen Schlaf-Pillar spürbar — plane 1–2 Tage leichtes Training nach langen Flügen ein.",
      ].join("\n"),
      chips: [CHIP.toPillars, CHIP.toPlan],
    };
  }

  // Cooking / recipes (general, not fitness nutrition)
  if (/kochen|rezept|küche|backen|zubereiten|gericht|zutaten|kochbuch/.test(q)) {
    return {
      text: [
        "Kochen kann ich mit allgemeinen Tipps unterstützen — für deine Ernährungsziele verknüpfe ich Mahlzeiten gerne mit deinem Fuel-Pillar.",
        "",
        "Allgemeiner Tipp: Einfache Grundprinzipien gut kochen lernen (Hitzesteuerung, Würzen, Textur) bringt mehr als komplizierte Rezepte — und spart Zeit beim Meal-Prep.",
        "",
        "Wenn du wissen möchtest, welche Mahlzeiten deinen Score heute am besten unterstützen, schau in deinen Tagesplan.",
      ].join("\n"),
      chips: [CHIP.toPlan, CHIP.toPillars],
    };
  }

  // Technology
  if (/handy|computer|app|software|telefon|laptop|pc|iphone|android|tech|internet/.test(q)) {
    return {
      text: [
        "Ich bin primär dein Gesundheits-Coach, aber bei allgemeinen Technik-Fragen helfe ich gerne mit meinem Wissen weiter.",
        "",
        "Was genau möchtest du wissen? Mit einer konkreteren Frage kann ich gezielter antworten.",
      ].join("\n"),
      chips: [CHIP.why],
    };
  }

  // Default general response — try to be genuinely helpful rather than just
  // explaining limitations. The offline Coach has broad training knowledge;
  // it just can't access live internet data.
  return {
    text: [
      "Gerne — ich helfe auch bei allgemeinen Fragen.",
      "",
      "Stelle deine Frage gerne konkret: Ich beantworte sie so gut ich kann. Wenn ich für die Antwort aktuelle Daten aus dem Internet bräuchte (z. B. Live-Kurse, Echtzeit-Nachrichten), weise ich kurz darauf hin — ansonsten antworte ich direkt.",
      "",
      "Hast du dabei auch eine Gesundheits- oder Fitness-Frage? Dann kann ich deinen Score-Kontext mit einbeziehen.",
    ].join("\n"),
    chips: [CHIP.why, CHIP.toPlan],
  };
}

/**
 * Immediately actionable steps per metric key, used by the
 * "Wie kann ich meinen Score jetzt verbessern?" quick question. One action
 * map per pillar; keys match the metric keys emitted by the score engine.
 * Content is static and deterministic — the Coach only explains, it never
 * recomputes the score.
 */
const RECOVER_IMPROVE_ACTIONS: Record<string, string[]> = {
  hrv: [
    "Mach jetzt 8 Minuten ruhige Atmung (z. B. 4-6-Atmung) — das ist der schnellste Hebel für dein autonomes Nervensystem.",
    "Streiche für heute Koffein und plane die nächste harte Einheit erst nach einer erholsamen Nacht.",
  ],
  resting_hr: [
    "Reduziere heute bewusst die Belastung: Mobility oder ein lockerer Spaziergang statt Training.",
    "Trink ausreichend Wasser und vermeide Alkohol — beides treibt den Ruhepuls sichtbar hoch.",
  ],
  sleep_duration: [
    "Lege deine Schlafenszeit heute 45–60 Minuten nach vorn — schon eine Nacht mit mehr Schlaf hebt Recover spürbar.",
    "Dimme eine Stunde vor dem Zubettgehen Licht und Bildschirme, damit du die frühere Zeit auch wirklich nutzt.",
  ],
  sleep_efficiency: [
    "Sorge heute Abend für ein kühles, dunkles Schlafzimmer und lass das Handy draußen.",
    "Vermeide schweres Essen und Alkohol in den letzten 3 Stunden vor dem Schlafen — beides fragmentiert den Schlaf.",
  ],
  sleep_consistency: [
    "Geh heute zur selben Zeit ins Bett wie gestern — Konstanz ist hier der ganze Hebel.",
    "Stell dir eine Zubettgeh-Erinnerung, damit die Schlafenszeit nicht wieder nach hinten rutscht.",
  ],
  subjective_recovery: [
    "Nimm dir jetzt 10 Minuten echte Pause: kurzer Spaziergang, Atemübung oder Powernap.",
    "Streiche heute eine nicht zwingende Verpflichtung — weniger Last heute zahlt direkt auf morgen ein.",
  ],
};

const MOVE_IMPROVE_ACTIONS: Record<string, string[]> = {
  activity: [
    "Geh jetzt 15–20 Minuten zügig spazieren — Schritte sind der schnellste Move-Hebel.",
    "Baue heute 2–3 kurze Bewegungspausen ein (Treppe, Weg zu Fuß), statt alles auf eine Einheit zu schieben.",
  ],
  load_balance: [
    "Gleiche heute mit einer lockeren Zone-2- oder Mobility-Einheit aus statt hart zu trainieren.",
    "Plane die Woche so, dass auf harte Tage bewusst leichte folgen — der Wechsel ist der Hebel.",
  ],
  acwr: [
    "Halte die heutige Einheit bewusst moderat — dein Belastungsverhältnis braucht gerade Stabilität statt Spitzen.",
    "Steigere Umfang und Intensität diese Woche um höchstens ~10 % gegenüber deinem Schnitt.",
  ],
  goal_adherence: [
    "Starte jetzt die kleinste geplante Einheit des Tages — 20 Minuten zählen voll für deine Zielerfüllung.",
    "Leg den Termin für dein nächstes Training konkret fest, statt ihn offen zu lassen.",
  ],
  mobility_balance: [
    "Mach jetzt 10 Minuten Mobility (Hüfte, Brustwirbelsäule, Schultern) — das schließt die Lücke sofort.",
    "Hänge an jede Trainingseinheit 5 Minuten Beweglichkeit an, statt sie separat aufzuschieben.",
  ],
  soreness: [
    "Fahre heute die Intensität runter: lockere Bewegung und leichtes Dehnen fördern die Regeneration.",
    "Trink ausreichend, iss proteinreich und gönn der betroffenen Muskulatur 24–48 h ohne harte Reize.",
  ],
};

const MIND_IMPROVE_ACTIONS: Record<string, string[]> = {
  stress: [
    "Mach jetzt ein 8-Minuten-Atemprotokoll — der schnellste Weg, dein Stresslevel messbar zu senken.",
    "Blocke dir heute 15 Minuten ohne Bildschirm und Verpflichtungen — ein kurzer Reset reicht oft.",
  ],
  mood: [
    "Geh 10 Minuten an die frische Luft — Tageslicht und Bewegung sind der schnellste Stimmungs-Hebel.",
    "Ruf kurz eine Person an, die dir guttut, oder notiere drei Dinge, die heute funktioniert haben.",
  ],
  focus: [
    "Arbeite jetzt 25 Minuten fokussiert an einer einzigen Aufgabe — Handy in einen anderen Raum.",
    "Plane nach dem Fokusblock 5 Minuten echte Pause ein, statt direkt weiterzuscrollen.",
  ],
  hrv_stress: [
    "Mach jetzt 5–8 Minuten langsame Atmung (längeres Ausatmen) — das beruhigt dein Nervensystem direkt.",
    "Verzichte heute auf spätes Koffein und intensive Reize am Abend, damit sich die HRV erholen kann.",
  ],
  mind_adherence: [
    "Starte jetzt die kürzeste Mind-Session aus deinem Plan — 5 Minuten Atmung zählen voll.",
    "Kopple deine Mind-Routine an einen festen Anker (z. B. nach dem Zähneputzen), damit sie nicht untergeht.",
  ],
};

const FUEL_IMPROVE_ACTIONS: Record<string, string[]> = {
  protein: [
    "Iss jetzt eine proteinreiche Mahlzeit oder einen Snack mit 30–40 g Protein (z. B. Skyr, Eier, Hähnchen oder Tofu).",
    "Verteile den Rest deines Proteinziels auf die nächsten Mahlzeiten statt alles am Abend nachzuholen.",
  ],
  fiber: [
    "Ergänze deine nächste Mahlzeit um eine Handvoll Gemüse, Hülsenfrüchte oder Vollkorn — das schließt die Ballaststoff-Lücke am schnellsten.",
    "Ein Apfel oder eine Portion Beeren als Snack bringt sofort 3–5 g extra.",
  ],
  hydration: [
    "Trink jetzt 500 ml Wasser — das ist der schnellste Hebel für deinen Fuel-Score.",
    "Stell dir eine gefüllte Flasche sichtbar hin und trink pro Stunde ein Glas bis zum 2,5-L-Ziel.",
  ],
  calorie_consistency: [
    "Plane deine nächste Mahlzeit so, dass du dich deinem Kalorienziel näherst — weder stark drüber noch drunter.",
    "Logge die Mahlzeit direkt beim Essen, dann bleibt die Tagesbilanz im Korridor.",
  ],
  meal_timing: [
    "Lege deine letzte Mahlzeit heute auf 2–3 Stunden vor dem Schlafengehen.",
    "Halte die Abstände zwischen den Mahlzeiten regelmäßig statt lange Pausen mit spätem Nachholen.",
  ],
  micro_supplement: [
    "Hake jetzt deinen heutigen Supplement-Plan ab — jede abgedeckte Position zählt direkt.",
    "Eine bunte Gemüseportion zur nächsten Mahlzeit deckt still Mikronährstoff-Lücken.",
  ],
};

/** Per-pillar meta for the "Score jetzt verbessern" intent (label, icon, action maps). */
const IMPROVE_META: Record<
  PillarKey,
  { label: string; icon: string; actions: Record<string, string[]>; unknownAction: string; emptyAction: string }
> = {
  recover: {
    label: "Recover",
    icon: "moon",
    actions: RECOVER_IMPROVE_ACTIONS,
    unknownAction: "Starte mit dem einfachsten Recover-Hebel: heute früher ins Bett und abends ein kurzes Atemprotokoll.",
    emptyAction: "Mach jetzt deinen Check-in (Schlaf, Erholung) — dann sehe ich, wo dein größter Hebel liegt.",
  },
  move: {
    label: "Move",
    icon: "activity",
    actions: MOVE_IMPROVE_ACTIONS,
    unknownAction: "Starte mit dem einfachsten Move-Hebel: 15–20 Minuten zügig spazieren gehen.",
    emptyAction: "Logge deine heutige Aktivität — dann sehe ich, wo dein größter Hebel liegt.",
  },
  fuel: {
    label: "Fuel",
    icon: "coffee",
    actions: FUEL_IMPROVE_ACTIONS,
    unknownAction: "Starte mit der einfachsten offenen Fuel-Aufgabe: ein Glas Wasser und eine proteinreiche Mahlzeit.",
    emptyAction: "Logge deine nächste Mahlzeit — dann sehe ich, wo dein größter Hebel liegt.",
  },
  mind: {
    label: "Mind",
    icon: "wind",
    actions: MIND_IMPROVE_ACTIONS,
    unknownAction: "Starte mit dem einfachsten Mind-Hebel: 5 Minuten ruhige Atmung, jetzt sofort.",
    emptyAction: "Mach jetzt deinen Check-in (Stimmung, Stress) — dann sehe ich, wo dein größter Hebel liegt.",
  },
};

/**
 * Deterministic "improve my score now" context: the limiting pillar, its
 * weakest metric and the matching concrete actions from the IMPROVE action
 * maps. Single source of truth for both the offline Coach answer and the
 * LLM Coach context (so both name the same lever). Never recomputes the
 * score — it only reads the already-computed pillar/metric scores.
 */
export interface ImproveNowContext {
  pillar: PillarKey;
  pillarLabel: string;
  pillarScore: number;
  weakestMetric: { key: string; label: string; score: number; explanation: string } | null;
  actions: string[];
}

export function buildImproveNowContext(score: ScoreResult): ImproveNowContext {
  const limiting = (["recover", "move", "fuel", "mind"] as const).reduce((a, b) =>
    score.pillars[a].score <= score.pillars[b].score ? a : b,
  );
  const m = IMPROVE_META[limiting];
  const pillar = score.pillars[limiting];
  const weakest = [...pillar.metrics].sort((a, b) => a.score - b.score)[0];
  const actions = weakest
    ? m.actions[weakest.key] ?? [m.unknownAction]
    : [m.emptyAction];
  return {
    pillar: limiting,
    pillarLabel: m.label,
    pillarScore: Math.round(pillar.score),
    weakestMetric: weakest
      ? {
          key: weakest.key,
          label: weakest.label,
          score: Math.round(weakest.score),
          explanation: weakest.explanation,
        }
      : null,
    actions,
  };
}

/** The deterministic reply body (safety already cleared by the caller). */
function buildBaseResponse(
  question: string,
  score: ScoreResult,
  partners: PartnerLocation[],
  shopRecs: ProductRecommendation[],
  roleId: CoachRoleId,
  life?: LifeScoreResult | null,
  rehabCtx?: RehabCoachContext | null,
  profile?: UserProfile | null,
  trip?: CoachContext["trip"] | null,
): CoachResponse {
  const q = question.toLowerCase();
  const recover = score.pillars.recover.score;
  const recoverLow = recover < 60;
  const topNeg = score.drivers.find((d) => d.direction === "negative");
  const match = partners.find((p) => p.matchToday && p.pillar === "recover");
  const focus = coachRole(roleId).focus;

  // ── Twin / Loopy meta-intents ─────────────────────────────────────────────
  // These intents answer questions about the Digital Twin itself (accuracy,
  // what Loopy has learned, what data is missing) rather than the user's
  // health. They route before all health-specific intents so they never fall
  // through to the off-topic path.

  // "Was hast du gelernt?" / "was weißt du über mich?"
  if (
    q.includes("gelernt") ||
    q.includes("weißt du über mich") ||
    q.includes("was weißt du") ||
    (q.includes("muster") && (q.includes("twin") || q.includes("loopy") || q.includes("erklär")))
  ) {
    const limitingPillar = (["recover", "move", "fuel", "mind"] as const).reduce((a, b) =>
      score.pillars[a].score < score.pillars[b].score ? a : b,
    );
    const limitingScore = Math.round(score.pillars[limitingPillar].score);
    return {
      text: [
        "Hier ist, was ich bisher aus deinen Daten abgeleitet habe:",
        "",
        `• Dein schwächster Bereich ist aktuell ${limitingPillar === "recover" ? "Erholung" : limitingPillar === "move" ? "Bewegung" : limitingPillar === "fuel" ? "Ernährung" : "Geist"} (${limitingScore}/100).`,
        `• Recover-Pillar: ${Math.round(score.pillars.recover.score)}/100 · Move: ${Math.round(score.pillars.move.score)}/100 · Fuel: ${Math.round(score.pillars.fuel.score)}/100 · Mind: ${Math.round(score.pillars.mind.score)}/100`,
        "",
        "Pillarübergreifende Muster erkenne ich aus deiner Verlaufshistorie — je mehr Tage du trackst, desto mehr Muster werden sichtbar.",
        "",
        "Schau im Tab 'Loopy Gedächtnis' für alle erkannten Muster mit Konfidenz und Erklärung.",
      ].join("\n"),
      chips: [
        { id: "to-memory", label: "Loopy Gedächtnis", icon: "cpu", kind: "route", value: "/(tabs)/twin?tab=memory" } as any,
        { id: "to-system", label: "System-Tab", icon: "link-2", kind: "route", value: "/(tabs)/twin?tab=system" } as any,
      ],
    };
  }

  // "Wie genau ist mein Twin?" / "wie genau bist du?" / "twin accuracy"
  if (
    (q.includes("wie genau") && (q.includes("twin") || q.includes("loopy") || q.includes("bist du"))) ||
    q.includes("twin accuracy") ||
    q.includes("genauigkeit") ||
    (q.includes("wie gut") && q.includes("kennt"))
  ) {
    const totalScore = Math.round(
      (score.pillars.recover.score +
        score.pillars.move.score +
        score.pillars.fuel.score +
        score.pillars.mind.score) /
        4,
    );
    return {
      text: [
        "Die Genauigkeit deines Digitalen Zwillings hängt von der Datenvollständigkeit ab.",
        "",
        "Faktoren, die die Genauigkeit steigern:",
        "• Täglicher Check-in (Stimmung, Erholung) — größter Hebel",
        "• Konsequentes Ernährungslogging",
        "• Verbundenes Wearable (HRV, Schlaf)",
        "• Feedback auf meine Antworten",
        "",
        "Die genaue Prozentzahl siehst du auf dem Übersichtstab — inklusive welche Daten noch fehlen.",
        "",
        "Ein höherer Wert bedeutet: ich erkenne Muster früher, Empfehlungen werden präziser.",
        "",
        "Kein Cloud-Modell, keine KI-Diagnose — alles deterministisch aus deinen lokalen Daten.",
      ].join("\n"),
      chips: [
        { id: "to-home", label: "Genauigkeit ansehen", icon: "activity", kind: "route", value: "/(tabs)/twin" } as any,
        { id: "to-memory", label: "Loopy Gedächtnis", icon: "cpu", kind: "route", value: "/(tabs)/twin?tab=memory" } as any,
      ],
    };
  }

  // "Was fehlt noch?" / "was braucht der twin?" / "datenvollständigkeit"
  if (
    (q.includes("fehlt") && (q.includes("twin") || q.includes("loopy") || q.includes("daten") || q.includes("noch"))) ||
    q.includes("datenvollständigkeit") ||
    q.includes("was muss ich noch")
  ) {
    return {
      text: [
        "Diese Datenpunkte verbessern meine Genauigkeit am stärksten:",
        "",
        "1. Täglicher Check-in — Stimmung, subjektive Erholung, Schlafgefühl. Nur 30 Sekunden.",
        "2. Ernährungslog — auch ungenaue Schätzungen helfen mehr als gar nichts.",
        "3. Wearable verbinden — Schlaf-Staging und HRV-Kurve geben mir viel mehr Kontext.",
        "4. Gewichtslog — 1× pro Woche reicht für den TDEE-Kalibrierungspfad.",
        "",
        "Sobald du eines dieser Felder regelmäßig füllst, erkenne ich schneller Muster.",
      ].join("\n"),
      chips: [
        { id: "to-checkin", label: "Jetzt einchecken", icon: "check-circle", kind: "route", value: "/" } as any,
        { id: "to-profile", label: "Quellen verbinden", icon: "link", kind: "route", value: "/profile" } as any,
      ],
    };
  }

  // "Warum ist die Empfehlung heute besser?" / "warum heute besser" / "verbessert"
  if (
    (q.includes("empfehlung") && (q.includes("besser") || q.includes("heute") || q.includes("warum"))) ||
    (q.includes("warum") && q.includes("besser") && (q.includes("twin") || q.includes("loopy")))
  ) {
    return {
      text: [
        "Empfehlungen werden präziser, weil ich mehr über deine Reaktionsmuster weiß.",
        "",
        `Heute sehe ich: ${score.total > 70 ? "du bist gut erholt — das öffnet den Spielraum für intensivere Einheiten" : score.total > 55 ? "du bist im grünen Bereich — moderate Intensität ist optimal" : "dein Score zeigt Erholungsbedarf — sanfte Aktivitäten stehen im Vordergrund"}.`,
        "",
        "Je mehr Tage ich deine Reaktion auf Training, Ernährung und Schlaf sehe, desto enger kann ich die Empfehlung auf dein persönliches Optimum abstimmen.",
        "",
        "Das Ziel: vom generischen Score zum präzisen persönlichen Hebel.",
      ].join("\n"),
      chips: [
        { id: "to-score", label: "Score ansehen", icon: "bar-chart-2", kind: "route", value: "/" } as any,
        { id: "to-memory", label: "Loopy Gedächtnis", icon: "cpu", kind: "route", value: "/(tabs)/twin?tab=memory" } as any,
      ],
    };
  }

  // "Erkläre genauer" / "mehr erklären" (follow-up from explain_more feedback)
  if (
    q.includes("erkläre das genauer") ||
    q.includes("erkläre mir dieses muster genauer") ||
    (q.includes("erkläre") && q.includes("genauer"))
  ) {
    // Extract the topic from the question
    const topic = q.replace(/erkläre.*genauer[:\s]*/i, "").trim();
    return {
      text: [
        topic
          ? `Gerne erkläre ich das genauer: "${topic.slice(0, 80)}"`
          : "Gerne erkläre ich mehr.",
        "",
        "Jedes Muster basiert auf mindestens 3 bestätigenden Tagen aus deiner Verlaufshistorie. Die Konfidenz steigt mit mehr Evidenz:",
        "• Niedrig: 2–3 Tage bestätigen das Muster",
        "• Mittel: 3–5 Tage mit konsistenter Richtung",
        "• Hoch: 6+ Tage mit klarer Korrelation",
        "",
        "Muster werden nie als Fakten präsentiert — sie sind statistische Beobachtungen, keine Diagnosen.",
        "",
        "Wenn ein Muster nicht zu deiner Wahrnehmung passt, nutze den Feedback-Button — das hilft mir, mein Modell von dir zu verfeinern.",
      ].join("\n"),
      chips: [
        { id: "to-memory", label: "Alle Muster ansehen", icon: "cpu", kind: "route", value: "/(tabs)/twin?tab=memory" } as any,
      ],
    };
  }

  // Intent: rehab — any question about the active rehab case, the daily
  // recommendation, or why intensity was reduced. The Coach always explains
  // from the engine's already-made recommendation; it never re-derives it.
  if (rehabCtx && isRehabIntent(q)) {
    return rehabExplanationReply(rehabCtx, score);
  }

  // Intent: jetlag / travel (#86) — when a TravelPlan is active the Coach
  // can explain the plan-specific adjustments concretely. This fires even
  // without a health keyword so the user doesn't land on the off-topic path.
  const isTravelQuestion =
    q.includes("jetlag") ||
    q.includes("zeitzone") ||
    q.includes("zeitversatz") ||
    q.includes("reiseplan") ||
    (q.includes("reise") && (q.includes("schlaf") || q.includes("trainier") || q.includes("erholung") || q.includes("plan")));
  if (trip && isTravelQuestion) {
    const lines: string[] = [
      `Du bist gerade auf Reise: ${trip.destination} (${trip.directionLabel}).`,
      "",
      `Anpassungszeitraum: ~${trip.adjustDays} Tag${trip.adjustDays !== 1 ? "e" : ""}.`,
      `Schlafenszeit (lokal): ${trip.bedtimeShifted} · Koffein-Stopp: ${trip.caffeineCutoffShifted}`,
      "",
      trip.summary,
    ];
    return {
      text: lines.join("\n"),
      chips: [CHIP.toCheckin, CHIP.toPlan],
    };
  }

  // Intent: a supplementary score component (Consistency / Social /
  // Lifestyle). Only when the life score is available; the Coach explains the
  // sub-score, it never changes the score.
  if (life) {
    const subKey = detectSubScore(q);
    if (subKey) {
      const sub = subScoresOf(life).find((s) => s.key === subKey);
      if (sub) return subScoreReply(sub);
    }
  }

  // Intent: adjust plan
  if (q.includes("plan") && (q.includes("anpass") || q.includes("pass"))) {
    const text = recoverLow
      ? [
          "Ich passe deinen Plan an die heutige Recovery an:",
          "",
          "• Mittag: Zone 2 oder Mobility statt harter Einheit.",
          "• Nachmittag: Protein über mehrere Mahlzeiten verteilen.",
          "• Abend: 8-Min-Atemprotokoll und frühes Abendessen.",
          "",
          "Heute vermeiden: maximale Intensität und spätes Koffein.",
        ].join("\n")
      : [
          "Dein Plan passt gut zu deiner heutigen Bereitschaft:",
          "",
          "• Mittag: geplante Einheit mit sauberem Warmup.",
          "• Nachmittag: Post-Workout Protein.",
          "• Abend: konstante Schlafroutine.",
          "",
          "Du kannst die Intensität nach Gefühl leicht steigern.",
        ].join("\n");
    return { text, chips: [CHIP.toPlan, recoverLow ? CHIP.toDiscover : CHIP.toScore] };
  }

  // Intent: completed an action
  if (q.includes("erledigt") || q.includes("gemacht") || q.includes("hab das") || q.includes("completed")) {
    return {
      text: [
        "Stark — abgehakt. Das fließt direkt in deinen Health Graph ein und stärkt deine Baseline.",
        "",
        "Bleib heute bei der Linie: Hydration, Protein und eine ruhige Schlafroutine sichern den Effekt.",
      ].join("\n"),
      chips: [CHIP.toPlan, CHIP.why],
    };
  }

  // Intent: feeling worse (non-medical, conservative)
  if (q.includes("schlechter") || q.includes("schlimmer") || (q.includes("fühle") && q.includes("schlecht"))) {
    const matchSession = match?.sessions[0];
    return {
      text: [
        "Danke, dass du das teilst. Wenn du dich schlechter fühlst, fahren wir heute bewusst zurück:",
        "",
        "1. Belastung runter: Mobility oder ein kurzer Spaziergang statt Training.",
        "2. Früh und leicht essen, gut hydrieren.",
        "3. Abends ein Atemprotokoll und früher schlafen.",
        "",
        "Wenn Beschwerden stark sind oder anhalten, sprich bitte mit einer Fachperson.",
        match && matchSession ? `\nPassende Option: „${matchSession.title}" bei ${match.name} um ${matchSession.time}.` : "",
      ].filter(Boolean).join("\n"),
      chips: match && matchSession
        ? [bookChip(match, matchSession), partnerChip(match), CHIP.toCheckin]
        : [CHIP.toCheckin, match ? partnerChip(match) : CHIP.toDiscover],
    };
  }

  // Intent: shop / product explanation ("warum dieses Produkt?")
  if (
    q.includes("produkt") ||
    q.includes("kauf") ||
    q.includes("supplement") ||
    q.includes("shop") ||
    q.includes("empfiehl")
  ) {
    if (shopRecs.length) {
      // Try to match a named product first, else explain the top recommendation.
      const named = shopRecs.find((r) => q.includes(r.product.name.toLowerCase()));
      return explainProductRecommendation(named ?? shopRecs[0], score, partners);
    }
    return {
      text: [
        "Aktuell habe ich keine passende Produktempfehlung für dich — entweder ist die Datenqualität zu niedrig oder kein Pillar braucht gerade Hilfe.",
        "",
        "Schau in den Shop, sobald ein Pillar abfällt; jede Empfehlung kommt mit Auslöser, kostenloser Alternative und Konfidenz.",
      ].join("\n"),
      chips: [CHIP.toShop, CHIP.toScore],
    };
  }

  // Intent: training
  if (q.includes("trainier") || q.includes("intensiv") || q.includes("workout")) {
    if (recoverLow) {
      return {
        text: [
          `Dein Score liegt bei ${score.total}/100, Recover ist mit ${recover} der limitierende Faktor.`,
          "",
          "Heute sinnvoll:",
          "1. Ersetze HIIT durch 25–35 Min Zone 2 oder Mobility.",
          "2. Halte die Intensität bewusst niedrig.",
          "3. Plane abends ein 8-Minuten-Atemprotokoll.",
          "",
          "Heute vermeiden: maximale Intensität und spätes Koffein.",
          match && match.sessions[0] ? `Passende Action: Eine Mobility-Class bei ${match.name} um ${match.sessions[0].time} wäre heute sinnvoller als ein hartes Workout.` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        chips: match && match.sessions[0]
          ? [bookChip(match, match.sessions[0]), partnerChip(match), CHIP.adjust]
          : match
            ? [partnerChip(match), CHIP.adjust]
            : [CHIP.toDiscover, CHIP.adjust],
      };
    }
    return {
      text: [
        `Dein Score liegt bei ${score.total}/100 — gute Bereitschaft.`,
        "",
        "Heute sinnvoll:",
        "1. Geplantes Training freigeben.",
        "2. Sauberes Warmup + Mobility.",
        "3. Post-Workout Protein einplanen.",
        "",
        "Heute vermeiden: zu schnelle Volumensteigerung.",
      ].join("\n"),
      chips: [CHIP.toPlan, CHIP.adjust],
    };
  }

  // Intent: "Wie kann ich meinen Score jetzt verbessern?" (limiting-pillar
  // quick chip). Deterministic: finds the limiting pillar from the
  // already-computed scores, reads its weakest metric and turns it into 1–2
  // immediately actionable steps. The Coach only explains — it never
  // recomputes the score.
  if (q.includes("score") && q.includes("jetzt") && q.includes("verbesser")) {
    const improve = buildImproveNowContext(score);
    const m = IMPROVE_META[improve.pillar];
    const weakest = improve.weakestMetric;
    return {
      text: [
        `Dein ${improve.pillarLabel}-Score liegt bei ${improve.pillarScore}/100. Dein größter Hebel gerade: ${weakest ? `${weakest.label} (${weakest.score}/100)` : "mehr Daten"}.`,
        weakest ? `Aktueller Stand: ${weakest.explanation}` : "",
        "",
        "Sofort umsetzbar:",
        ...improve.actions.map((a, i) => `${i + 1}. ${a}`),
        "",
        `Der Effekt landet direkt in deinem ${improve.pillarLabel}-Pillar, sobald du es trackst.`,
      ]
        .filter(Boolean)
        .join("\n"),
      chips: [
        { id: `to-${improve.pillar}`, label: `${improve.pillarLabel} öffnen`, icon: m.icon, kind: "route", value: `/pillar/${improve.pillar}?tab=track` } as CoachChip,
        CHIP.toScore,
      ],
    };
  }

  // Intent: nutrition after training
  if (q.includes("essen") || q.includes("ernähr") || q.includes("protein") || q.includes("mahlzeit")) {
    const style = profile?.dietaryStyle;
    const styleHint = style
      ? `\nErnährungsstil (${style}): Quellen entsprechend wählen, Protein-Ziel bleibt gleich.`
      : "";
    return {
      text: [
        "Nach dem Training:",
        "1. 30–40 g Protein innerhalb von ~2 Stunden.",
        "2. Kohlenhydrate passend zur Belastung ergänzen.",
        "3. Hydration mit Elektrolyten auffüllen.",
        "",
        "Über den Tag: Protein auf 3–4 Mahlzeiten verteilen und das Abendessen 2–3 h vor dem Schlafen planen.",
        styleHint,
      ].filter(Boolean).join("\n"),
      chips: [CHIP.toShop, CHIP.why],
    };
  }

  // Intent: why recovery low — only when a health/recovery term is present so
  // general "Warum…" questions don't land here instead of the off-topic handler.
  if (q.includes("recover") || q.includes("erholung")) {
    const recoverChips: CoachChip[] = [CHIP.toScore, CHIP.toCheckin];
    if (match) recoverChips.push(partnerChip(match));
    return {
      text: [
        `Recover liegt bei ${recover}/100.`,
        topNeg ? `Hauptgrund: ${topNeg.explanation}` : "",
        "",
        "Heute sinnvoll:",
        "1. Belastung niedrig halten (Mobility/Zone 2).",
        "2. Frühes, leichtes Abendessen.",
        "3. Atem-/Schlafroutine priorisieren.",
        match ? `\nPartner-Tipp: ${match.name} bietet heute passende Sessions an.` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      chips: dedupeChips(recoverChips),
    };
  }

  // Intent: off-topic (no clear health/fitness keyword matched).
  // The offline Coach can't browse the internet; give a category-appropriate
  // helpful response instead of an unrelated health summary. This path is only
  // reached when the LLM is unavailable (no consent / network error) — the
  // LLM answers general questions natively from its training knowledge.
  if (!isHealthQuestion(q)) {
    return buildOffTopicResponse(q);
  }

  // Intent: most important lever / default.
  // The active role re-weights which lever leads: its focus pillar's actions
  // are surfaced first (stable sort keeps the algorithmic order otherwise), so
  // a Sleep Coach leads with Recover, a Performance Coach with Move, etc.
  const levers = score.drivers
    .filter((d) => d.direction === "negative" && d.recommendedAction)
    .map((d, i) => ({ d, i }))
    .sort((a, b) => {
      const fa = focus && a.d.pillar === focus ? 0 : 1;
      const fb = focus && b.d.pillar === focus ? 0 : 1;
      return fa - fb || a.i - b.i;
    })
    .slice(0, 3)
    .map(({ d }, i) => `${i + 1}. ${d.recommendedAction}`);
  const nudge = life && !allSubsStrong(life) ? weakSubScoreNudge(life) : null;
  const celebration = life && allSubsStrong(life)
    ? "Alle drei Life-Score-Säulen stark (≥ 70) — Consistency, Social und Lifestyle auf einem guten Niveau. Weiter so."
    : null;
  const goalLine = profile?.primaryGoal
    ? `Ziel: ${profile.primaryGoal}.`
    : null;
  return {
    text: [
      dailySummary(score),
      ...(goalLine ? ["", goalLine] : []),
      "",
      "Heute sinnvoll:",
      ...levers,
      "",
      recoverLow ? "Heute vermeiden: maximale Intensität und spätes schweres Essen." : "Heute vermeiden: unnötige Volumensteigerung.",
      ...(nudge ? ["", nudge] : []),
      ...(celebration ? ["", celebration] : []),
    ].join("\n"),
    chips: [CHIP.adjust, CHIP.toScore],
  };
}

// ---------- proactive, day-accompanying entries ----------
//
// The Coach does not only react — it opens the conversation with a contextual
// entry that depends on the time of day, the weekday and the active role. All
// content is DERIVED from the existing score / pillar / driver data (no invented
// metrics). The kind is chosen deterministically so the same clock + score +
// role always yields the same entry (testable, offline-safe).

export interface CoachContextEntry {
  kind: CoachContextKind;
  title: string; // card headline
  intro: string; // one-line subtitle for the entry card
  response: CoachResponse; // the body the user can act on / send into chat
}

/**
 * Gentle evening reminder for the personal supplement stack. Pure & derived:
 * counts today's checked-off stack items exactly like
 * `customSupplementAdherence` (FuelIntake kind === "supplement", label ===
 * stack name, date === today — the date filter IS the midnight reset).
 * Returns a one-line hint when — from the personal reminder hour on — the own
 * stack is not fully checked off, otherwise null. The threshold comes from the
 * user's `reminderTime` ("HH:MM", FoodLoopContext); if none is given or it is
 * unparsable, `SUPPLEMENT_REMINDER_HOUR` (19) applies. Nothing is persisted
 * and the score is never touched — this only decorates the proactive entry
 * text.
 */
export const SUPPLEMENT_REMINDER_HOUR = 19;

/**
 * Resolve the hour threshold for the supplement reminder from a personal
 * "HH:MM" reminder time. Pure; returns `SUPPLEMENT_REMINDER_HOUR` when the
 * input is missing or not a valid 0–23 hour.
 */
export function supplementReminderThresholdHour(reminderTime?: string): number {
  if (!reminderTime) return SUPPLEMENT_REMINDER_HOUR;
  const h = Number.parseInt(reminderTime.split(":")[0] ?? "", 10);
  if (!Number.isInteger(h) || h < 0 || h > 23) return SUPPLEMENT_REMINDER_HOUR;
  return h;
}

export function supplementReminderHint(
  stack: CustomSupplement[],
  intakes: FuelIntake[],
  todayDate: string,
  hour: number,
  reminderTime?: string,
): string | null {
  if (hour < supplementReminderThresholdHour(reminderTime)) return null;
  if (!stack.length) return null;
  const takenLabels = new Set(
    intakes
      .filter((i) => i.date === todayDate && i.kind === "supplement")
      .map((i) => i.label),
  );
  const open = stack.filter((s) => !takenLabels.has(s.name));
  if (open.length === 0) return null;
  const openNames = open.slice(0, 3).map((s) => s.name).join(", ");
  const suffix = open.length > 3 ? ", …" : "";
  const countLine =
    open.length === stack.length
      ? `Deine ${stack.length === 1 ? "Supplement-Routine ist" : `${stack.length} Supplemente sind`} heute noch offen`
      : `${open.length} von ${stack.length} Supplementen noch offen`;
  return `Kurzer Check vor dem Abend: ${countLine} (${openNames}${suffix}). In Fuel → Track kannst du sie in einer Minute abhaken.`;
}

/**
 * Consistently-skipped supplement nudge. Where `supplementReminderHint` fires
 * on today's still-open items, this surfaces a PATTERN over the observed
 * window: when one stack item's rolling adherence has dropped notably low, it
 * names that specific supplement so the user can turn the visible skip pattern
 * into an actionable habit loop. Pure/derived — it consumes the ready-made
 * `perSupplementAdherence` rows (already sorted worst-first) and computes no
 * new adherence, persists nothing, never touches the score. Returns null when
 * no item is both sufficiently observed (>= `SKIPPED_SUPPLEMENT_MIN_DAYS`) and
 * clearly skipped (pct < `SKIPPED_SUPPLEMENT_PCT_THRESHOLD`).
 */
export const SKIPPED_SUPPLEMENT_PCT_THRESHOLD = 50;
export const SKIPPED_SUPPLEMENT_MIN_DAYS = 5;

export function skippedSupplementHint(rows: SupplementAdherenceRow[]): string | null {
  const worst = rows.find(
    (r) =>
      r.daysTracked >= SKIPPED_SUPPLEMENT_MIN_DAYS &&
      r.pct < SKIPPED_SUPPLEMENT_PCT_THRESHOLD,
  );
  if (!worst) return null;
  return `Muster erkannt: ${worst.name} hast du zuletzt nur an ${worst.pct}% der letzten ${worst.daysTracked} Tage genommen. Wenn es fest zu deinem Stack gehört, hilft ein fester Anker (z. B. neben dem Frühstück) — sonst nimm es raus, falls es nicht mehr passt.`;
}

/** Deterministically pick the relevant entry kind from the clock. */
export function pickContextKind(hour: number, weekday: number): CoachContextKind {
  if (weekday === 0) return "weekly"; // Sunday → weekly review
  if (hour < 11) return "morning";
  if (hour < 14) return "preworkout";
  if (hour < 18) return "postworkout";
  return "evening";
}

const KIND_TITLE: Record<CoachContextKind, string> = {
  morning: "Guten Morgen — dein Tagesplan",
  preworkout: "Vor dem Training",
  postworkout: "Nach dem Training",
  evening: "Abend-Routine",
  weekly: "Dein Wochen-Review",
};

/**
 * Build the proactive entry for the given clock + score + role. `weekScores`
 * (optional, last ~7 daily totals) powers the weekly review trend; without it
 * the review falls back to today's score only.
 */
export function coachContextEntry(
  score: ScoreResult,
  roleId: CoachRoleId,
  opts: {
    hour: number;
    weekday: number;
    weekScores?: number[];
    loopHint?: string;
    supplementHint?: string;
    skipHint?: string;
  },
): CoachContextEntry {
  const kind = pickContextKind(opts.hour, opts.weekday);
  const role = coachRole(roleId);
  const recover = score.pillars.recover.score;
  const recoverLow = recover < 60;
  const cat = categoryLabelDE(score.category).toLowerCase();

  // Role-prioritised levers (focus pillar first), same ordering as the chat.
  const levers = score.drivers
    .filter((d) => d.direction === "negative" && d.recommendedAction)
    .map((d, i) => ({ d, i }))
    .sort((a, b) => {
      const fa = role.focus && a.d.pillar === role.focus ? 0 : 1;
      const fb = role.focus && b.d.pillar === role.focus ? 0 : 1;
      return fa - fb || a.i - b.i;
    })
    .map(({ d }) => d.recommendedAction as string);

  let body: CoachResponse;
  switch (kind) {
    case "morning":
      body = {
        text: [
          `Dein Score startet bei ${score.total}/100 (${cat}).`,
          "",
          "Heute sinnvoll:",
          ...levers.slice(0, 3).map((a, i) => `${i + 1}. ${a}`),
        ].join("\n"),
        chips: [CHIP.toPlan, CHIP.adjust],
      };
      break;
    case "preworkout":
      body = {
        text: recoverLow
          ? [
              `Recover ist mit ${recover}/100 der limitierende Faktor.`,
              "",
              "Vor dem Training:",
              "1. Statt harter Einheit 25–35 Min Zone 2 oder Mobility.",
              "2. Intensität bewusst niedrig halten.",
              "3. Vorher gut hydrieren.",
            ].join("\n")
          : [
              `Gute Bereitschaft (Score ${score.total}/100).`,
              "",
              "Vor dem Training:",
              "1. Geplante Einheit freigeben.",
              "2. Sauberes Warmup + Mobility.",
              "3. Vorher leicht essen und hydrieren.",
            ].join("\n"),
        chips: [CHIP.toPlan, CHIP.adjust],
      };
      break;
    case "postworkout":
      body = {
        text: [
          "Nach dem Training:",
          "1. 30–40 g Protein innerhalb von ~2 Stunden.",
          "2. Kohlenhydrate passend zur Belastung ergänzen.",
          "3. Hydration mit Elektrolyten auffüllen.",
        ].join("\n"),
        chips: [CHIP.toShop, CHIP.why],
      };
      break;
    case "evening":
      body = {
        text: [
          "Abend-Routine für morgen:",
          "1. Abendessen 2–3 h vor dem Schlafen, eher leicht.",
          "2. Bildschirme dimmen, Reize runterfahren.",
          "3. 8-Min-Atemprotokoll und konstante Schlafenszeit.",
        ].join("\n"),
        chips: [CHIP.toCheckin, CHIP.toScore],
      };
      break;
    case "weekly":
    default: {
      const week = opts.weekScores?.length ? opts.weekScores : [score.total];
      const avg = Math.round(week.reduce((s, v) => s + v, 0) / week.length);
      const trend =
        week.length >= 2
          ? week[week.length - 1] - week[0] >= 2
            ? "Dein Score zeigt diese Woche nach oben."
            : week[0] - week[week.length - 1] >= 2
              ? "Dein Score ist diese Woche leicht gefallen."
              : "Dein Score war diese Woche stabil."
          : "Noch zu wenig Daten für einen Trend.";
      body = {
        text: [
          `Wochenschnitt: ${avg}/100. ${trend}`,
          "",
          "Fokus für die neue Woche:",
          ...levers.slice(0, 2).map((a, i) => `${i + 1}. ${a}`),
        ].join("\n"),
        chips: [CHIP.toScore, CHIP.adjust],
      };
    }
  }

  if (opts.loopHint) {
    body = {
      ...body,
      text: body.text + "\n\n" + opts.loopHint,
    };
  }

  if (opts.supplementHint) {
    body = {
      ...body,
      text: body.text + "\n\n" + opts.supplementHint,
    };
  }

  if (opts.skipHint) {
    body = {
      ...body,
      text: body.text + "\n\n" + opts.skipHint,
    };
  }

  return {
    kind,
    title: KIND_TITLE[kind],
    intro: role.focusLine || "Ausgewogene Begleitung über alle Säulen.",
    response: decorateWithRole(body, roleId),
  };
}
