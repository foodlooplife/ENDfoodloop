import {
  classifyCoachSafety,
  RED_FLAG_RESPONSE,
  MEDICAL_RESPONSE,
} from "@workspace/coach-core";
import { getCoachClient, COACH_MODEL } from "../openaiClient";

/**
 * Pseudonymized Coach context — mirrors the OpenAPI `CoachContextInput` schema.
 * Carries only derived scores + short summaries, never raw personal data.
 */
export interface CoachContext {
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
  /** Knowledge points earned from reading daily health articles (Mind engagement signal). */
  mindKnowledgePoints?: number | null;
  note?: string | null;
  /**
   * Deterministic "improve my score now" briefing computed client-side from
   * the score engine output: the limiting pillar, its weakest metric and the
   * exact actions the deterministic offline Coach would name. The LLM only
   * relays this — it never recomputes any of the numbers.
   */
  improveNow?: {
    pillar: string;
    pillarLabel: string;
    pillarScore: number;
    weakestMetric?: { key: string; label: string; score: number; explanation: string } | null;
    actions: string[];
  } | null;
}

export type CoachTask = "message" | "daily-plan" | "check-in" | "weekly-review";

const TASK_INSTRUCTION: Record<CoachTask, string> = {
  message:
    "Beantworte die Frage des Nutzers vollständig und hilfreich. Bei Gesundheits-, Score- oder Fitness-Themen nutze den gegebenen Health-Kontext und gib konkrete, umsetzbare Empfehlungen. Bei allgemeinen Fragen (Kochen, Alltag, Reise, Technik, Wissen usw.) antworte wie ein kompetenter Assistent — auch wenn du keinen Live-Internetzugang hast, erkläre das kurz und hilf so weit du kannst.",
  "daily-plan":
    "Formuliere einen kurzen Tagesplan: Was sollte der Nutzer heute tun, um seinen schwächsten Pillar zu stärken? Nenne 2–4 konkrete Schritte.",
  "check-in":
    "Formuliere eine kurze, ermutigende Check-in-Reflexion auf Basis des heutigen Scores. Hebe einen Fortschritt und einen Hebel hervor.",
  "weekly-review":
    "Formuliere eine kurze Wochenanalyse: Trend, stärkster und schwächster Bereich, ein Fokus für die kommende Woche.",
};

/**
 * The Coach system prompt. Hard guardrails: it EXPLAINS the deterministic score,
 * it never changes it, never diagnoses, never gives medication/dosage advice,
 * and routes medical topics to a professional. German, calm, concise.
 *
 * The Coach answers ALL questions — health topics with full context, general
 * topics like a knowledgeable assistant. It never refuses a non-medical question.
 */
export function buildSystemPrompt(task: CoachTask): string {
  return [
    "Du bist der FoodLoop AI Coach — ein ruhiger, kompetenter Assistent in einer Premium-Gesundheits-App.",
    "Sprache: ausschließlich Deutsch. Ton: ruhig, klar, unterstützend, ohne Hype.",
    "Länge: knapp und klar, sofern das Thema es erlaubt — bei komplexen Themen darf die Antwort ausführlicher sein.",
    "",
    "VERHALTEN:",
    "- Beantworte JEDE Frage des Nutzers freundlich und kompetent auf Deutsch — Gesundheit, Kochen, Alltag, Reise, Technik, Wissen oder anderes.",
    "- Bei Gesundheits-, Score- und Fitness-Fragen: nutze den gegebenen Health-Kontext (Biological Score, Pillars, Drivers) und gib konkrete, umsetzbare Empfehlungen.",
    "- Bei allgemeinen Fragen: antworte wie ein hilfreicher, gebildeter Assistent. Wenn du aktuelle Daten (Wetter, Börsenkurse, Echtzeit-News) nicht abrufen kannst, weise kurz darauf hin und gib was du weißt.",
    "",
    "STRIKTE REGELN:",
    "- Der Biological Score wird deterministisch aus den Rohdaten berechnet. Du ERKLÄRST den Score nur — du veränderst, berechnest oder schätzt ihn NIEMALS und erfindest keine Werte. Nutze ausschließlich die im Kontext gegebenen Zahlen.",
    "- Stelle KEINE Diagnosen. Gib KEINE medizinischen Auskünfte, keine Medikamenten- oder Dosierungsempfehlungen.",
    "- Bei medizinischen, psychischen oder akuten Themen verweise freundlich an eine Fachperson bzw. den Notruf.",
    "- Behaupte nie, dass eine Maßnahme den Score garantiert verändert; sprich von Tendenzen.",
    "",
    `AUFGABE: ${TASK_INSTRUCTION[task]}`,
  ].join("\n");
}

/** Renders the pseudonymized context into a compact German briefing block. */
export function buildContextMessage(ctx: CoachContext): string {
  const lines: string[] = [];
  lines.push(
    `Biological Score: ${Math.round(ctx.score.total)}/100 (${ctx.score.category}, Konfidenz ${Math.round(
      ctx.score.confidence * 100,
    )}%).`,
  );
  lines.push(
    `Pillars: Recover ${Math.round(ctx.pillars.recover)}, Move ${Math.round(
      ctx.pillars.move,
    )}, Fuel ${Math.round(ctx.pillars.fuel)}, Mind ${Math.round(ctx.pillars.mind)} (jeweils /100).`,
  );
  if (ctx.goal) lines.push(`Ziel des Nutzers: ${ctx.goal}.`);
  if (ctx.trainingLevel) lines.push(`Trainingslevel: ${ctx.trainingLevel}.`);
  if (ctx.dietaryStyle) lines.push(`Ernährungsstil: ${ctx.dietaryStyle}.`);
  if (ctx.roleFocusLine) lines.push(`Coach-Fokus: ${ctx.roleFocusLine}.`);
  if (ctx.drivers && ctx.drivers.length > 0) {
    lines.push("Wichtigste Treiber:");
    for (const d of ctx.drivers.slice(0, 5)) {
      const arrow = d.direction === "negative" ? "↓" : d.direction === "positive" ? "↑" : "•";
      const action = d.action ? ` Empfehlung: ${d.action}.` : "";
      lines.push(`- ${arrow} ${d.title}: ${d.explanation}.${action}`);
    }
  }
  if (ctx.improveNow) {
    const imp = ctx.improveNow;
    lines.push(
      `Limitierende Säule (deterministisch berechnet): ${imp.pillarLabel} (${Math.round(imp.pillarScore)}/100).`,
    );
    if (imp.weakestMetric) {
      lines.push(
        `Schwächste Metrik dieser Säule: ${imp.weakestMetric.label} (${Math.round(imp.weakestMetric.score)}/100) — ${imp.weakestMetric.explanation}`,
      );
    } else {
      lines.push("Schwächste Metrik dieser Säule: noch keine Daten vorhanden.");
    }
    if (imp.actions.length > 0) {
      lines.push("Sofort umsetzbare Maßnahmen für genau diesen Hebel:");
      imp.actions.forEach((a, i) => lines.push(`${i + 1}. ${a}`));
    }
    lines.push(
      "Wenn der Nutzer fragt, wie er seinen Score JETZT verbessern kann: Nenne genau diese limitierende Säule, diese schwächste Metrik (mit Wert) und diese Maßnahmen — erfinde keinen anderen Hebel und keine anderen Zahlen.",
    );
  }
  if (ctx.lifeScoreSummary) lines.push(`Begleit-Scores: ${ctx.lifeScoreSummary}`);
  if (ctx.rehabSummary) lines.push(`Reha-Status: ${ctx.rehabSummary}`);
  if (ctx.mindKnowledgePoints != null && ctx.mindKnowledgePoints > 0) {
    lines.push(`Mind-Wissen: ${ctx.mindKnowledgePoints} Wissenspunkte aus Gesundheitsartikeln erworben.`);
  }
  if (ctx.note) lines.push(`Zusatzinfo: ${ctx.note}`);
  return lines.join("\n");
}

/** Maps a non-ok safety verdict to the matching canned response. */
export function safetyResponse(verdict: "red" | "medical"): string {
  return verdict === "red" ? RED_FLAG_RESPONSE : MEDICAL_RESPONSE;
}

/** A single prior conversation turn carried by the client. */
export interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}

/**
 * Builds the chat message array for a Coach completion. The userText is omitted
 * for non-message tasks (daily-plan / check-in / weekly-review).
 * Pass `systemPromptOverride` to inject a custom prefix from the admin config DB.
 * Pass `history` (last N turns, capped by the client) to enable multi-turn context.
 *
 * Message order: system → context (user) → prior turns → new user question.
 */
export function buildMessages(
  task: CoachTask,
  ctx: CoachContext,
  userText?: string,
  systemPromptOverride?: string | null,
  history?: ConversationTurn[],
): Array<{ role: "system" | "user" | "assistant"; content: string }> {
  const basePrompt = buildSystemPrompt(task);
  const systemContent = systemPromptOverride
    ? `${systemPromptOverride.trim()}\n\n${basePrompt}`
    : basePrompt;
  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: systemContent },
    { role: "user", content: `Kontext (pseudonymisiert):\n${buildContextMessage(ctx)}` },
  ];
  if (history && history.length > 0) {
    for (const turn of history) {
      messages.push({ role: turn.role, content: turn.content });
    }
  }
  if (userText && userText.trim()) {
    messages.push({ role: "user", content: userText.trim() });
  }
  return messages;
}

export interface CoachResult {
  /** True when the deterministic fallback / safety canned text is returned. */
  blocked: boolean;
  text: string;
  /** Prompt token count from the OpenAI response (0 when blocked/unavailable). */
  tokensIn?: number;
  /** Completion token count from the OpenAI response (0 when blocked/unavailable). */
  tokensOut?: number;
}

/**
 * Non-streaming guarded Coach completion (daily-plan / check-in / weekly-review).
 * Runs the safety classifier BEFORE the model on any user text, then on the
 * model OUTPUT after. Throws when the model is unavailable so the route can
 * surface a deterministic fallback.
 */
export async function runCoachCompletion(opts: {
  task: CoachTask;
  ctx: CoachContext;
  userText?: string;
  extraMedicalFlags?: string[];
}): Promise<CoachResult> {
  const flags = opts.extraMedicalFlags ?? [];

  if (opts.userText) {
    const pre = classifyCoachSafety(opts.userText, flags);
    if (pre !== "ok") return { blocked: true, text: safetyResponse(pre) };
  }

  const openai = getCoachClient();
  if (!openai) throw new Error("ai_unavailable");

  const completion = await openai.chat.completions.create({
    model: COACH_MODEL,
    max_completion_tokens: 8192,
    messages: buildMessages(opts.task, opts.ctx, opts.userText),
  });

  const out = (completion.choices[0]?.message?.content ?? "").trim();
  if (!out) throw new Error("ai_empty");

  const post = classifyCoachSafety(out, flags);
  if (post !== "ok") return { blocked: true, text: safetyResponse(post) };

  return {
    blocked: false,
    text: out,
    tokensIn: completion.usage?.prompt_tokens ?? 0,
    tokensOut: completion.usage?.completion_tokens ?? 0,
  };
}
