import { Router, type IRouter } from "express";
import multer from "multer";
import OpenAI from "openai";
import { logger } from "../lib/logger";
import { requireAuth } from "../lib/auth";
import { requireEntitlement } from "../lib/billing";

const router: IRouter = Router();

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

export default router;
