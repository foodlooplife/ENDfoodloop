import { db, llmUsageLogTable, LLM_COST_EUR, type LlmCallType } from "@workspace/db";
import { logger } from "./logger";

/**
 * Fire-and-forget LLM usage logger. Writes a row to llm_usage_log after a
 * successful LLM call. Never throws — a logging failure must never break the
 * parent request.
 */
export function logLlmUsage(opts: {
  userId?: string | null;
  callType: LlmCallType;
  tokensIn: number;
  tokensOut: number;
}): void {
  const costEur = LLM_COST_EUR[opts.callType] ?? 0;
  db.insert(llmUsageLogTable)
    .values({
      userId: opts.userId ?? null,
      callType: opts.callType,
      tokensIn: opts.tokensIn,
      tokensOut: opts.tokensOut,
      costEur,
    })
    .then(() => {})
    .catch((err: unknown) => {
      logger.warn({ err, callType: opts.callType }, "llm usage log insert failed");
    });
}
