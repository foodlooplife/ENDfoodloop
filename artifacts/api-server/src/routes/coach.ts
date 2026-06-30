import { Router, type IRouter } from "express";
import multer from "multer";
import OpenAI from "openai";
import {
  classifyCoachSafety,
  RED_FLAG_RESPONSE,
  MEDICAL_RESPONSE,
} from "@workspace/coach-core";
import {
  SendCoachMessageBody,
  GetCoachDailyPlanBody,
  GetCoachCheckInBody,
  GetCoachWeeklyReviewBody,
} from "@workspace/api-zod";
import { db, coachConfigTable, articleReadsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { logger } from "../lib/logger";
import { requireAuth } from "../lib/auth";
import { requireEntitlement } from "../lib/billing";
import { requireConsent } from "../lib/consent";
import { getCoachClient, COACH_MODEL } from "../lib/openaiClient";
import {
  buildMessages,
  runCoachCompletion,
  safetyResponse,
  type CoachContext,
  type CoachTask,
} from "../lib/coach/llm";
import { logLlmUsage } from "../lib/llmLogger";

const router: IRouter = Router();

/**
 * Fetches the total knowledge points a user has earned by reading articles.
 * Best-effort: returns 0 on error so it never blocks the coach response.
 */
async function fetchUserKnowledgePoints(userId: string): Promise<number> {
  try {
    const [row] = await db
      .select({ total: sql<number>`coalesce(sum(${articleReadsTable.knowledgePoints}), 0)` })
      .from(articleReadsTable)
      .where(eq(articleReadsTable.userId, userId));
    return Number(row?.total ?? 0);
  } catch {
    return 0;
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

/**
 * GET /api/coach/summary
 *
 * Premium AI Coach daily summary gated behind Athlete / Longevity entitlement.
 * Free users receive HTTP 402 with { error: "upgrade_required", message: "..." }.
 * Signed-in premium users receive a deterministic summary based on their tier.
 */
router.get(
  "/summary",
  requireAuth,
  requireEntitlement("athlete", "longevity"),
  (req, res) => {
    const tier = req.dbUser?.entitlement ?? "athlete";
    res.json({
      tier,
      title: "Dein heutiger AI-Coach Plan",
      summary:
        "Dein Biological Score zeigt heute eine solide Basis. Recover ist dein stärkster Hebel – priorisiere Schlaf und HRV-Stabilisierung. Dein Coach-Protokoll ist individuell auf deinen Score abgestimmt.",
      focusLine:
        tier === "longevity"
          ? "Longevity-Fokus: Entzündungsreduktion & aerobe Kapazität"
          : "Athlete-Fokus: Belastungssteuerung & optimale Erholung",
    });
  },
);

/**
 * POST /api/coach/transcribe
 *
 * Accepts a multipart audio file and forwards it to OpenAI Whisper for
 * German speech-to-text transcription. Returns { transcript: string }.
 *
 * If OPENAI_API_KEY is not configured, returns 503 so the client hides
 * the mic button gracefully.
 */
router.post(
  "/transcribe",
  upload.single("file"),
  async (req, res) => {
    const key = process.env["OPENAI_API_KEY"];
    if (!key) {
      res.status(503).json({ error: "not_configured" });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: "missing_file" });
      return;
    }

    try {
      const client = new OpenAI({ apiKey: key });

      const ab = req.file.buffer.buffer.slice(
        req.file.buffer.byteOffset,
        req.file.buffer.byteOffset + req.file.buffer.byteLength,
      ) as ArrayBuffer;
      const file = new File([ab], req.file.originalname || "voice.m4a", {
        type: req.file.mimetype || "audio/m4a",
      });

      const result = await client.audio.transcriptions.create({
        file,
        model: "whisper-1",
        language: "de",
      });

      res.json({ transcript: result.text });
    } catch (err) {
      logger.error({ err }, "Whisper transcription failed");
      res.status(500).json({ error: "transcription_failed" });
    }
  },
);

/**
 * POST /api/coach/message
 *
 * Streams an AI Coach answer as Server-Sent Events. Guardrailed:
 *  - safety classifier runs on the user's question BEFORE the model (a flagged
 *    question never reaches the LLM — the canned response is streamed instead),
 *  - safety classifier runs on the full model output AFTER streaming; if it
 *    flags, a `safetyOverride` frame instructs the client to replace the bubble.
 *
 * Consent-gated (ai_processing). On 403 / 500 / `ai_unavailable` the client
 * falls back to its deterministic Coach.
 */
router.post("/message", requireConsent("ai_processing"), async (req, res) => {
  const parsed = SendCoachMessageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_body" });
    return;
  }
  const body = parsed.data;
  const flags = body.extraMedicalFlags ?? [];

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const sse = (obj: unknown) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

  // Pre-model safety: a flagged question never reaches the LLM.
  const pre = classifyCoachSafety(body.question, flags);
  if (pre !== "ok") {
    sse({ content: safetyResponse(pre) });
    sse({ done: true });
    res.end();
    return;
  }

  // Sanitize conversation history: strip any user turn that trips the safety
  // classifier (it may have been blocked in a prior request but still sits in
  // the client's local state) and cap to the last 6 turns server-side.
  const MAX_HISTORY_TURNS = 6;
  const safeHistory = (body.history ?? [])
    .filter((turn) => {
      if (turn.role !== "user") return true; // assistant turns are already safe (LLM output)
      return classifyCoachSafety(turn.content, flags) === "ok";
    })
    .slice(-MAX_HISTORY_TURNS);

  const openai = getCoachClient();
  if (!openai) {
    sse({ error: "ai_unavailable" });
    res.end();
    return;
  }

  // Fetch admin-editable system prompt override (best-effort, never blocks).
  let systemPromptOverride: string | null = null;
  try {
    const [cfg] = await db.select().from(coachConfigTable).where(eq(coachConfigTable.key, "default")).limit(1);
    systemPromptOverride = cfg?.systemPrompt ?? null;
  } catch {
    // DB miss is non-fatal; fall back to the hardcoded prompt.
  }

  try {
    const stream = await openai.chat.completions.create({
      model: COACH_MODEL,
      max_completion_tokens: 8192,
      stream: true,
      messages: buildMessages("message", {
        ...(body.context as CoachContext),
        mindKnowledgePoints: await fetchUserKnowledgePoints(req.dbUser!.id),
      }, body.question, systemPromptOverride, safeHistory),
    });

    let full = "";
    let tokensIn = 0;
    let tokensOut = 0;
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) {
        full += delta;
        sse({ content: delta });
      }
      // Capture usage from the final chunk (stream usage is in the last chunk).
      if (chunk.usage) {
        tokensIn = chunk.usage.prompt_tokens ?? tokensIn;
        tokensOut = chunk.usage.completion_tokens ?? tokensOut;
      }
    }

    // Fire-and-forget usage log.
    logLlmUsage({
      userId: req.dbUser?.id,
      callType: "coach_message",
      tokensIn,
      tokensOut,
    });

    // Post-model safety: replace the answer if the output trips a guardrail.
    const post = classifyCoachSafety(full, flags);
    if (post !== "ok") {
      sse({ safetyOverride: safetyResponse(post) });
    }
    sse({ done: true });
    res.end();
  } catch (err) {
    req.log?.error({ err }, "Coach message stream failed");
    sse({ error: "ai_error" });
    res.end();
  }
});

/** Shared handler for the three non-streaming Coach narratives. */
function jsonCoachRoute(
  task: CoachTask,
  parse: (body: unknown) =>
    | { success: true; data: { context: unknown; extraMedicalFlags?: string[] } }
    | { success: false },
) {
  return async (req: import("express").Request, res: import("express").Response) => {
    const parsed = parse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "invalid_body" });
      return;
    }
    try {
      const mindKnowledgePoints = req.dbUser
        ? await fetchUserKnowledgePoints(req.dbUser.id)
        : 0;
      const result = await runCoachCompletion({
        task,
        ctx: {
          ...(parsed.data.context as CoachContext),
          mindKnowledgePoints,
        },
        extraMedicalFlags: parsed.data.extraMedicalFlags,
      });
      // Fire-and-forget usage log (token counts from non-streaming completion).
      logLlmUsage({
        userId: req.dbUser?.id,
        callType: task === "daily-plan" ? "daily_plan"
          : task === "check-in" ? "check_in"
          : task === "weekly-review" ? "weekly_review"
          : "coach_message",
        tokensIn: result.tokensIn ?? 0,
        tokensOut: result.tokensOut ?? 0,
      });
      res.json({ text: result.text, fallback: false });
    } catch (err) {
      req.log?.error({ err, task }, "Coach completion failed");
      res.status(502).json({ error: "ai_unavailable" });
    }
  };
}

router.post(
  "/daily-plan",
  requireConsent("ai_processing"),
  jsonCoachRoute("daily-plan", (b) => GetCoachDailyPlanBody.safeParse(b)),
);
router.post(
  "/check-in",
  requireConsent("ai_processing"),
  jsonCoachRoute("check-in", (b) => GetCoachCheckInBody.safeParse(b)),
);
router.post(
  "/weekly-review",
  requireConsent("ai_processing"),
  jsonCoachRoute("weekly-review", (b) => GetCoachWeeklyReviewBody.safeParse(b)),
);

export default router;
