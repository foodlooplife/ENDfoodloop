// Client transport for the LLM AI Coach (api-server).
//
// React Native's fetch has no streaming `response.body`, so progressive SSE is
// read via XMLHttpRequest (works on native AND web): we re-parse the growing
// `responseText` on each progress tick and emit any newly-completed `data:` frames.
//
// Everything here is purely transport — the deterministic Coach in `lib/coach.ts`
// stays the source of truth for action-chips and for the offline / no-consent /
// error fallback. This module only ferries pseudonymized context up and streams
// explanatory text back.

import type {
  CoachDailyUsage,
  CoachMemory,
  CoachRoleId,
  ConsentBlock,
  LifeScoreResult,
  ScoreResult,
  UserProfile,
} from "./types";
import { buildImproveNowContext, coachRole as resolveRole } from "./coach";
import type { ImproveNowContext } from "./coach";
import { aiProcessingConsentGranted } from "./consentGates";
import type { TwinPattern } from "./twinPatterns";
import { getTwinStage, TWIN_STAGES } from "./twinAccuracy";

const domain = process.env.EXPO_PUBLIC_DOMAIN ?? "";

function coachUrl(path: string): string {
  if (domain) return `https://${domain}/api/coach/${path}`;
  return `/api/coach/${path}`;
}

/** Pseudonymized Coach context — mirrors the server `CoachContextInput` schema. */
export interface CoachContextDTO {
  goal?: string | null;
  trainingLevel?: string | null;
  dietaryStyle?: string | null;
  roleId?: string | null;
  roleFocusLine?: string | null;
  score: { total: number; category: string; confidence: number };
  pillars: { recover: number; move: number; fuel: number; mind: number };
  drivers?: Array<{
    title: string;
    explanation: string;
    direction: string;
    action?: string | null;
  }>;
  lifeScoreSummary?: string | null;
  rehabSummary?: string | null;
  note?: string | null;
  /** Serialised CoachMemory summary — prepended to the system prompt. */
  memorySummary?: string | null;
  /**
   * Deterministic "improve my score now" briefing: limiting pillar, its
   * weakest metric and the exact actions the offline Coach would name.
   * Computed client-side by `buildImproveNowContext` (lib/coach.ts) so the
   * LLM names the same lever as the deterministic fallback.
   */
  improveNow?: ImproveNowContext | null;
}

/** Render stored CoachMemory as a compact German briefing block. */
export function buildMemorySummary(memory: CoachMemory | null | undefined): string | null {
  if (!memory) return null;
  const lines: string[] = [];
  if (memory.preferredTrainingTime)
    lines.push(`Bevorzugte Trainingszeit: ${memory.preferredTrainingTime}.`);
  if (memory.nutritionStyle)
    lines.push(`Ernährungsstil: ${memory.nutritionStyle}.`);
  if (memory.injuries?.length)
    lines.push(`Bekannte Beschwerden: ${memory.injuries.join(", ")}.`);
  if (memory.motivationStyle)
    lines.push(`Motivationsstil: ${memory.motivationStyle}.`);
  if (memory.notes?.length)
    lines.push(...memory.notes.map((n) => `Hinweis: ${n}`));
  return lines.length ? lines.join("\n") : null;
}

/** Extract CoachMemory updates from a conversation turn (heuristic, deterministic). */
export function extractMemoryUpdates(
  question: string,
  memory: CoachMemory,
  today: string,
): CoachMemory {
  const q = question.toLowerCase();
  const patch: Partial<CoachMemory> = {};

  if (/trainier\w* (morgens|am morgen|früh)/i.test(q) || /morgens\w* (trainier|sport|gym)/i.test(q))
    patch.preferredTrainingTime = "morgens";
  else if (/trainier\w* (abends|am abend)/i.test(q) || /abends\w* (trainier|sport|gym)/i.test(q))
    patch.preferredTrainingTime = "abends";
  else if (/trainier\w* (mittags|am mittag)/i.test(q))
    patch.preferredTrainingTime = "mittags";

  if (/vegan|pflanzenbasiert/i.test(q)) patch.nutritionStyle = "pflanzenbasiert";
  else if (/proteinreich|viel protein|high.?protein/i.test(q)) patch.nutritionStyle = "proteinreich";
  else if (/mediterran/i.test(q)) patch.nutritionStyle = "mediterran";
  else if (/keto|low.?carb/i.test(q)) patch.nutritionStyle = "low-carb";

  if (/ich mag zahlen|daten.*motivier|statistik/i.test(q)) patch.motivationStyle = "zahlen";
  else if (/gemeinschaft|gruppe.*motivier|zusammen trainier/i.test(q)) patch.motivationStyle = "gemeinschaft";
  else if (/wettkampf|rennen.*ziel|turnier/i.test(q)) patch.motivationStyle = "wettkampf";
  else if (/gefühl|wie ich mich fühl/i.test(q)) patch.motivationStyle = "gefühl";

  const hasChange = Object.keys(patch).length > 0;
  if (!hasChange) return memory;
  return { ...memory, ...patch, updatedAt: today };
}

/**
 * Build the pseudonymized context DTO from live app state. Carries ONLY derived
 * scores + short summaries — never the user's name, email, city or raw metrics.
 */
export function buildCoachContextDTO(opts: {
  score: ScoreResult;
  profile: UserProfile;
  roleId: CoachRoleId;
  lifeScore?: LifeScoreResult | null;
  rehabSummary?: string | null;
  memory?: CoachMemory | null;
}): CoachContextDTO {
  const { score, profile, roleId, lifeScore, rehabSummary, memory } = opts;
  const role = resolveRole(roleId);

  return {
    goal: profile.primaryGoal || null,
    trainingLevel: profile.trainingLevel || null,
    dietaryStyle: profile.dietaryStyle || null,
    roleId,
    roleFocusLine: role.focusLine || null,
    score: {
      total: score.total,
      category: score.category,
      confidence: score.confidence,
    },
    pillars: {
      recover: score.pillars.recover.score,
      move: score.pillars.move.score,
      fuel: score.pillars.fuel.score,
      mind: score.pillars.mind.score,
    },
    drivers: score.drivers.slice(0, 5).map((d) => ({
      title: d.title,
      explanation: d.explanation,
      direction: d.direction,
      action: d.recommendedAction ?? null,
    })),
    lifeScoreSummary: lifeScore
      ? `FoodLoop Score ${Math.round(lifeScore.total)}/100 (${lifeScore.category}).`
      : null,
    rehabSummary: rehabSummary ?? null,
    memorySummary: buildMemorySummary(memory),
    improveNow: buildImproveNowContext(score),
  };
}

/** One decoded SSE frame from the /coach/message stream. */
interface StreamFrame {
  content?: string;
  safetyOverride?: string;
  done?: boolean;
  error?: string;
}

export interface StreamHandlers {
  /** Called with each incremental text delta as it streams in. */
  onDelta: (delta: string) => void;
  /** Called once if the post-model safety layer replaces the whole answer. */
  onSafetyOverride?: (text: string) => void;
}

export interface StreamResult {
  /** The accumulated answer text (or the safety-override text if one fired). */
  text: string;
  /** True only when the model produced a complete answer (no error). */
  ok: boolean;
  /** Set when the request failed / was not permitted, e.g. "consent" | "ai" | "network". */
  reason?: "consent" | "ai" | "network" | "unauthorized";
}

/**
 * Stream a Coach answer over SSE via XHR. Resolves when the stream completes,
 * errors, or is denied. Never throws — callers fall back to the deterministic
 * Coach on any non-ok result.
 */
/** A single prior conversation turn sent to the server for multi-turn context. */
export interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}

export function streamCoachMessage(opts: {
  question: string;
  context: CoachContextDTO;
  extraMedicalFlags?: string[];
  /** Prior turns from this session — capped to the last 6 by the caller. */
  history?: ConversationTurn[];
  token?: string | null;
  handlers: StreamHandlers;
}): Promise<StreamResult> {
  const { question, context, extraMedicalFlags, history, token, handlers } = opts;

  return new Promise<StreamResult>((resolve) => {
    const xhr = new XMLHttpRequest();
    let acc = "";
    let overrideText: string | null = null;
    let cursor = 0; // index into xhr.responseText already parsed
    let settled = false;

    const finish = (result: StreamResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const handleFrame = (frame: StreamFrame) => {
      if (frame.content) {
        acc += frame.content;
        handlers.onDelta(frame.content);
      }
      if (frame.safetyOverride) {
        overrideText = frame.safetyOverride;
        handlers.onSafetyOverride?.(frame.safetyOverride);
      }
      if (frame.error) {
        finish({ text: acc, ok: false, reason: "ai" });
      }
    };

    // Parse any newly-arrived complete `data: …\n\n` frames from responseText.
    const drain = () => {
      const buf = xhr.responseText;
      let idx: number;
      while ((idx = buf.indexOf("\n\n", cursor)) !== -1) {
        const chunk = buf.slice(cursor, idx);
        cursor = idx + 2;
        const line = chunk.trim();
        if (!line.startsWith("data:")) continue;
        const json = line.slice(5).trim();
        if (!json) continue;
        try {
          handleFrame(JSON.parse(json) as StreamFrame);
        } catch {
          // ignore malformed frame
        }
      }
    };

    xhr.open("POST", coachUrl("message"));
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.setRequestHeader("Accept", "text/event-stream");
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    xhr.onreadystatechange = () => {
      // HEADERS_RECEIVED — surface auth/consent failures early.
      if (xhr.readyState === 2) {
        if (xhr.status === 401) return finish({ text: "", ok: false, reason: "unauthorized" });
        if (xhr.status === 403) return finish({ text: "", ok: false, reason: "consent" });
      }
      if (xhr.readyState === 3) drain();
      if (xhr.readyState === 4) {
        drain();
        if (settled) return;
        if (xhr.status >= 200 && xhr.status < 300) {
          finish({ text: overrideText ?? acc, ok: overrideText ? false : acc.length > 0, reason: overrideText ? "ai" : undefined });
        } else if (xhr.status === 403) {
          finish({ text: "", ok: false, reason: "consent" });
        } else if (xhr.status === 401) {
          finish({ text: "", ok: false, reason: "unauthorized" });
        } else {
          finish({ text: acc, ok: false, reason: "ai" });
        }
      }
    };
    xhr.onerror = () => finish({ text: acc, ok: false, reason: "network" });
    xhr.ontimeout = () => finish({ text: acc, ok: false, reason: "network" });

    try {
      xhr.send(JSON.stringify({ context, question, extraMedicalFlags, history }));
    } catch {
      finish({ text: "", ok: false, reason: "network" });
    }
  });
}

// ── Loopy (Digital Twin) LLM streaming ────────────────────────────────────

/**
 * Builds a compact German note block embedding Digital Twin context for the
 * Loopy system prompt: accuracy score, stage, and top-3 detected patterns.
 */
export function buildLoopyNote(opts: {
  accuracyScore: number;
  stage: string;
  stageLabel: string;
  patterns: TwinPattern[];
}): string {
  const { accuracyScore, stage, stageLabel, patterns } = opts;
  const lines: string[] = [
    `Digitaler Zwilling: ${stageLabel} (Phase: ${stage}, Genauigkeit ${accuracyScore}/100).`,
  ];
  const top = patterns.slice(0, 3);
  if (top.length > 0) {
    lines.push("Erkannte Verhaltensmuster (Top 3):");
    for (const p of top) {
      lines.push(`- ${p.title} (Konfidenz: ${p.confidence}): ${p.description}`);
    }
  }
  return lines.join("\n");
}

/**
 * Build a CoachContextDTO enriched with Digital Twin / Loopy context so the
 * LLM system-prompt sees accuracy, stage, and detected patterns in addition
 * to the standard pillar scores.
 */
export function buildLoopyContextDTO(opts: {
  score: ScoreResult;
  accuracyScore: number;
  historyDays: number;
  patterns: TwinPattern[];
}): CoachContextDTO {
  const { score, accuracyScore, historyDays, patterns } = opts;
  const stage = getTwinStage(accuracyScore, historyDays);
  const stageMeta = TWIN_STAGES[stage];

  return {
    score: {
      total: score.total,
      category: score.category,
      confidence: score.confidence,
    },
    pillars: {
      recover: score.pillars.recover.score,
      move: score.pillars.move.score,
      fuel: score.pillars.fuel.score,
      mind: score.pillars.mind.score,
    },
    drivers: score.drivers.slice(0, 3).map((d) => ({
      title: d.title,
      explanation: d.explanation,
      direction: d.direction,
      action: d.recommendedAction ?? null,
    })),
    note: buildLoopyNote({
      accuracyScore,
      stage,
      stageLabel: stageMeta.label,
      patterns,
    }),
    improveNow: buildImproveNowContext(score),
  };
}

/**
 * Stream a Loopy (Digital Twin) response.
 *
 * Primary path: LLM via /api/coach/message with twin-enriched context.
 * Returns a `StreamResult`; callers fall back to the deterministic Coach when
 * `ok` is false.
 *
 * Consent block J (`ai_processing`) is checked client-side before any network
 * call; a missing consent returns `reason: "consent"` immediately.
 */
export function streamLoopyResponse(opts: {
  question: string;
  score: ScoreResult;
  consents: ConsentBlock[];
  accuracyScore: number;
  historyDays: number;
  patterns: TwinPattern[];
  handlers: StreamHandlers;
  token?: string | null;
  /** Prior turns from the current session — capped to last 6 by the caller. */
  conversationHistory?: ConversationTurn[];
}): Promise<StreamResult> {
  const { question, score, consents, accuracyScore, historyDays, patterns, handlers, token, conversationHistory } = opts;

  if (!aiProcessingConsentGranted(consents)) {
    return Promise.resolve({ text: "", ok: false, reason: "consent" });
  }

  const context = buildLoopyContextDTO({ score, accuracyScore, historyDays, patterns });

  return streamCoachMessage({ question, context, token, handlers, history: conversationHistory });
}
