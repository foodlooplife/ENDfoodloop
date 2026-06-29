-- Migration: Daily AI-generated health education article tables
-- Applied: 2026-06-29 (executeSql bootstrap)
-- Tables: articles, article_reads, article_saves, article_settings

CREATE TYPE IF NOT EXISTS "article_status" AS ENUM ('draft', 'published', 'rejected');

CREATE TABLE IF NOT EXISTS "articles" (
  "id"                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "date"                  DATE NOT NULL UNIQUE,
  "title"                 TEXT NOT NULL,
  "subtitle"              TEXT,
  "category"              TEXT NOT NULL,
  "tags"                  JSONB NOT NULL DEFAULT '[]',
  "reading_time_min"      INTEGER NOT NULL DEFAULT 4,
  "teaser"                TEXT NOT NULL,
  "intro"                 TEXT NOT NULL,
  "body"                  TEXT NOT NULL,
  "foodloop_relevance"    TEXT NOT NULL,
  "daily_action"          TEXT NOT NULL,
  "summary_takeaways"     JSONB NOT NULL DEFAULT '[]',
  "quiz_question"         TEXT,
  "quiz_answers"          JSONB DEFAULT '[]',
  "correct_answer_index"  INTEGER,
  "personalization_reason" TEXT,
  "created_by_ai"         BOOLEAN NOT NULL DEFAULT TRUE,
  "safety_passed"         BOOLEAN NOT NULL DEFAULT FALSE,
  "safety_violations"     JSONB DEFAULT '[]',
  "status"                "article_status" NOT NULL DEFAULT 'draft',
  "published_at"          TIMESTAMPTZ,
  "created_at"            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at"            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "article_reads" (
  "id"                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id"           UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "article_id"        UUID NOT NULL REFERENCES "articles"("id") ON DELETE CASCADE,
  "read_at"           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "completed"         BOOLEAN NOT NULL DEFAULT FALSE,
  "completed_at"      TIMESTAMPTZ,
  "quiz_answered"     BOOLEAN NOT NULL DEFAULT FALSE,
  "quiz_correct"      BOOLEAN,
  "quiz_answered_at"  TIMESTAMPTZ,
  "knowledge_points"  INTEGER NOT NULL DEFAULT 0,
  UNIQUE ("user_id", "article_id")
);

CREATE TABLE IF NOT EXISTS "article_saves" (
  "id"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id"     UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "article_id"  UUID NOT NULL REFERENCES "articles"("id") ON DELETE CASCADE,
  "saved_at"    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("user_id", "article_id")
);

CREATE TABLE IF NOT EXISTS "article_settings" (
  "id"                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "prioritized_topics"  JSONB NOT NULL DEFAULT '[]',
  "excluded_topics"     JSONB NOT NULL DEFAULT '[]',
  "updated_by"          UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "updated_at"          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
