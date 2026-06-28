// FoodLoop AI Coach — context builder + safety layer + deterministic
// response generator. The Coach explains the algorithmic score; it never
// invents metrics or changes the score. A real LLM can be layered on top
// via the api-server, but this local generator always works offline.

import { categoryLabelDE } from "./scoreEngine";
import {
  CoachChip,
  LifeScoreResult,
  PartnerLocation,
  ProductRecommendation,
  RehabCase,
  RehabEntry,
  ScoreResult,
  SubScore,
  SubScoreKey,
  UserProfile,
} from "./types";
import type { RehabDailyRec } from "./rehabEngine";

export interface CoachResponse {
  text: string;
  chips: CoachChip[];
}

// Reusable inline actions for Coach replies.
const CHIP = {
  why: { id: "why", label: "Erklär warum", icon: "help-circle", kind: "ask", value: "Warum ist mein Score heute so?" } as CoachChip,
  adjust: { id: "adjust", label: "Plan anpassen", icon: "sliders", kind: "ask", value: "Pass meinen Plan an" } as CoachChip,
  toPlan: { id: "to-plan", label: "Zum Tagesplan", icon: "calendar", kind: "route", value: "/" } as CoachChip,
  toScore: { id: "to-score", label: "Score-Details", icon: "target", kind: "route", value: "/score-detail" } as CoachChip,
  toDiscover: { id: "to-discover", label: "Mobility finden", icon: "map-pin", kind: "route", value: "/discover" } as CoachChip,
  toShop: { id: "to-shop", label: "Passende Produkte", icon: "shopping-bag", kind: "route", value: "/shop" } as CoachChip,
  toCheckin: { id: "to-checkin", label: "Atemprotokoll", icon: "wind", kind: "route", value: "/checkin" } as CoachChip,
  toConnect: { id: "to-connect", label: "Community & Partner", icon: "users", kind: "route", value: "/discover" } as CoachChip,
  toRehab: { id: "to-rehab", label: "Reha öffnen", icon: "activity", kind: "route", value: "/rehab" } as CoachChip,
};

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
}

export interface CoachContext {
  userProfile: {
    displayName: string;
    primaryGoal: string;
    trainingLevel: string;
  };
  today: { date: string; biologicalScore: number; category: string; confidence: number };
  pillars: { recover: number; move: number; fuel: number; mind: number };
  drivers: { title: string; explanation: string; direction: string; action?: string }[];
  allowedActions: string[];
  restrictions: string[];
  // Supplementary Life Score sub-scores (Consistency / Social / Lifestyle). The
  // Coach may acknowledge these to stay consistent with what the user sees on
  // Today, but it never changes the score — these are read-only context.
  lifeScore?: {
    total: number;
    bioTotal: number;
    subScores: { key: SubScoreKey; label: string; score: number; summary: string }[];
    weakestSub: { key: SubScoreKey; label: string; score: number; summary: string } | null;
    strongestSub: { key: SubScoreKey; label: string; score: number; summary: string } | null;
  };
  // Active rehab case (read-only snapshot). The Coach explains the engine's
  // daily recommendation; it never re-derives it or contradicts it.
  rehab?: RehabCoachContext;
}

export function buildCoachContext(
  score: ScoreResult,
  profile: UserProfile,
  life?: LifeScoreResult | null,
  rehabSnap?: RehabCoachContext | null,
): CoachContext {
  const recoverLow = score.pillars.recover.score < 60;
  return {
    userProfile: {
      displayName: profile.displayName,
      primaryGoal: profile.primaryGoal,
      trainingLevel: profile.trainingLevel,
    },
    today: {
      date: score.date,
      biologicalScore: score.total,
      category: score.category,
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
    bioTotal: life.bioTotal,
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
const RED_FLAGS = [
  "suizid",
  "selbstverletzung",
  "umbringen",
  "nicht mehr leben",
  "brustschmerz",
  "atemnot",
  "ohnmacht",
  "kollaps",
  "bewusstlos",
  "notfall",
];
const MEDICAL_FLAGS = ["diagnose", "medikament", "dosierung", "schwanger", "tumor", "depression"];

export function checkSafety(input: string): "red" | "medical" | "ok" {
  const t = input.toLowerCase();
  if (RED_FLAGS.some((f) => t.includes(f))) return "red";
  if (MEDICAL_FLAGS.some((f) => t.includes(f))) return "medical";
  return "ok";
}

export const RED_FLAG_RESPONSE =
  "Das klingt nach einem Thema, das eine medizinische oder psychologische Fachperson beurteilen sollte. FoodLoop kann hier keine Diagnose stellen. Wenn du akute Beschwerden, starke Schmerzen, Brustschmerz, Atemnot, Ohnmacht oder Suizidgedanken hast, kontaktiere bitte sofort den Notruf (112) oder eine geeignete Fachstelle.";

export const MEDICAL_RESPONSE =
  "Dazu kann ich keine medizinische Auskunft oder Diagnose geben. Ich unterstütze dich bei Lifestyle, Training, Recovery und Ernährung rund um deinen Biological Score. Für medizinische Fragen wende dich bitte an eine Fachperson.";

// ---------- daily summary (structured) ----------
/**
 * One-sentence overview of today's Biological Score, optionally enriched with
 * a nudge about the weakest supplementary sub-score when it is below 60.
 */
export function dailySummary(score: ScoreResult, life?: LifeScoreResult | null): string {
  const cat = categoryLabelDE(score.category).toLowerCase();
  const limiting = score.drivers.find((d) => d.direction === "negative");
  let text =
    `Dein Score liegt heute bei ${score.total}/100 (${cat}).` +
    (limiting ? ` Der limitierende Faktor ist ${pillarName(limiting.pillar)}: ${limiting.explanation}` : "");

  if (life) {
    const nudge = weakSubScoreNudge(life);
    if (nudge) text += ` — ${nudge}`;
  }

  return text;
}

function pillarName(p: string) {
  return { recover: "Recover", move: "Move", fuel: "Fuel", mind: "Mind" }[p] ?? p;
}

// ---------- supplementary Life Score sub-scores (Consistency/Social/Lifestyle) ----------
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
      "Das ist ein Begleit-Score zum Life Score — er verändert deinen Biological Score nicht.",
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

/**
 * Returns suggested Coach questions, enriched with a prompt about the weakest
 * supplementary sub-score when it is below 60. The sub-score question replaces
 * the last static entry so the list length stays constant. Deterministic.
 */
export function suggestedQuestions(life?: LifeScoreResult | null): string[] {
  if (!life) return SUGGESTED_QUESTIONS_BASE;

  const subs = subScoresOf(life);
  const weakest = [...subs].sort((a, b) => a.score - b.score)[0];
  if (!weakest || weakest.score >= 60) return SUGGESTED_QUESTIONS_BASE;

  const subQuestion = SUB_SCORE_QUESTIONS[weakest.key];
  return [...SUGGESTED_QUESTIONS_BASE.slice(0, -1), subQuestion];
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
 */
export function explainProductRecommendation(
  rec: ProductRecommendation,
  score: ScoreResult,
): CoachResponse {
  const product = rec.product;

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

  return { text: lines.filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n"), chips };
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

/** Structured Coach reply: text + inline action chips. */
export function generateCoachResponse(
  question: string,
  score: ScoreResult,
  partners: PartnerLocation[],
  shopRecs: ProductRecommendation[] = [],
  life?: LifeScoreResult | null,
  rehabCtx?: RehabCoachContext | null,
): CoachResponse {
  const safety = checkSafety(question);
  if (safety === "red") return { text: RED_FLAG_RESPONSE, chips: [] };
  if (safety === "medical") return { text: MEDICAL_RESPONSE, chips: [] };

  const q = question.toLowerCase();
  const recover = score.pillars.recover.score;
  const recoverLow = recover < 60;
  const topNeg = score.drivers.find((d) => d.direction === "negative");
  const match = partners.find((p) => p.matchToday && p.pillar === "recover");

  // Intent: rehab — any question about the active rehab case, the daily
  // recommendation, or why intensity was reduced. The Coach always explains
  // from the engine's already-made recommendation; it never re-derives it.
  if (rehabCtx && isRehabIntent(q)) {
    return rehabExplanationReply(rehabCtx, score);
  }

  // Intent: a supplementary Life Score sub-score (Consistency / Social /
  // Lifestyle). Only when the Life Score is available; the Coach explains the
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
    return {
      text: [
        "Danke, dass du das teilst. Wenn du dich schlechter fühlst, fahren wir heute bewusst zurück:",
        "",
        "1. Belastung runter: Mobility oder ein kurzer Spaziergang statt Training.",
        "2. Früh und leicht essen, gut hydrieren.",
        "3. Abends ein Atemprotokoll und früher schlafen.",
        "",
        "Wenn Beschwerden stark sind oder anhalten, sprich bitte mit einer Fachperson.",
      ].join("\n"),
      chips: [CHIP.toCheckin, CHIP.toDiscover],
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
      return explainProductRecommendation(named ?? shopRecs[0], score);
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
        chips: [CHIP.toDiscover, CHIP.adjust],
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

  // Intent: nutrition after training
  if (q.includes("essen") || q.includes("ernähr") || q.includes("protein") || q.includes("mahlzeit")) {
    return {
      text: [
        "Nach dem Training:",
        "1. 30–40 g Protein innerhalb von ~2 Stunden.",
        "2. Kohlenhydrate passend zur Belastung ergänzen.",
        "3. Hydration mit Elektrolyten auffüllen.",
        "",
        "Über den Tag: Protein auf 3–4 Mahlzeiten verteilen und das Abendessen 2–3 h vor dem Schlafen planen.",
      ].join("\n"),
      chips: [CHIP.toShop, CHIP.why],
    };
  }

  // Intent: why recovery low
  if (q.includes("recover") || q.includes("erholung") || q.includes("warum")) {
    return {
      text: [
        `Recover liegt bei ${recover}/100.`,
        topNeg ? `Hauptgrund: ${topNeg.explanation}` : "",
        "",
        "Heute sinnvoll:",
        "1. Belastung niedrig halten (Mobility/Zone 2).",
        "2. Frühes, leichtes Abendessen.",
        "3. Atem-/Schlafroutine priorisieren.",
      ]
        .filter(Boolean)
        .join("\n"),
      chips: [CHIP.toScore, CHIP.toCheckin],
    };
  }

  // Intent: most important lever / default
  const nudge = life ? weakSubScoreNudge(life) : null;
  return {
    text: [
      dailySummary(score),
      "",
      "Heute sinnvoll:",
      ...score.drivers
        .filter((d) => d.direction === "negative" && d.recommendedAction)
        .slice(0, 3)
        .map((d, i) => `${i + 1}. ${d.recommendedAction}`),
      "",
      recoverLow ? "Heute vermeiden: maximale Intensität und spätes schweres Essen." : "Heute vermeiden: unnötige Volumensteigerung.",
      ...(nudge ? ["", nudge] : []),
    ].join("\n"),
    chips: [CHIP.adjust, CHIP.toScore],
  };
}
