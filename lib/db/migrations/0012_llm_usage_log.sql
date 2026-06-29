-- Migration: LLM usage log table for operating cost tracking
-- Applied to dev DB: 2026-06-29 (via executeSql)
-- Apply to production: run this SQL against the production DB after deployment
CREATE TABLE IF NOT EXISTS "llm_usage_log" (
  "id"          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id"     uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "call_type"   text NOT NULL,
  "tokens_in"   integer NOT NULL DEFAULT 0,
  "tokens_out"  integer NOT NULL DEFAULT 0,
  "cost_eur"    real NOT NULL DEFAULT 0,
  "created_at"  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "llm_usage_log_created_at_idx"
  ON "llm_usage_log" ("created_at" DESC);

CREATE INDEX IF NOT EXISTS "llm_usage_log_user_id_idx"
  ON "llm_usage_log" ("user_id");
