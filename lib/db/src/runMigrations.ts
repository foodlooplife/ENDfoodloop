import pg from "pg";

/**
 * Minimal logger interface so the caller can inject pino (or any compatible
 * logger) without `lib/db` taking a hard dependency on pino.
 */
export interface MigrationLogger {
  info(obj: Record<string, unknown>, msg: string): void;
  debug(obj: Record<string, unknown>, msg: string): void;
  warn(obj: Record<string, unknown>, msg: string): void;
  error(obj: Record<string, unknown>, msg: string): void;
}

const noopLogger: MigrationLogger = {
  info: () => {},
  debug: () => {},
  warn: () => {},
  error: (obj, msg) => console.error(msg, obj),
};

/**
 * Idempotent SQL migrations — embedded inline so this module has no dependency
 * on the file system layout at runtime (safe for any deployment context).
 *
 * Every statement uses IF NOT EXISTS / ADD COLUMN IF NOT EXISTS so re-running
 * on an already-migrated database is a harmless no-op. New migrations must be
 * appended to the end of this array and given a unique `id`.
 *
 * Execution is tracked in a `_migrations` table so each migration runs exactly
 * once, but the underlying SQL is idempotent as a second safety net.
 */
export const MIGRATIONS: Array<{ id: string; sql: string }> = [
  {
    id: "0010_articles",
    sql: `
      DO $$ BEGIN
        CREATE TYPE "article_status" AS ENUM ('draft', 'published', 'rejected');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;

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
    `,
  },
  {
    id: "0011_users_entitlement_columns",
    sql: `
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "is_demo_account"              BOOLEAN     NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "trial_tier"                   TEXT,
        ADD COLUMN IF NOT EXISTS "trial_ends_at"                TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS "store_entitlement"            TEXT,
        ADD COLUMN IF NOT EXISTS "store_entitlement_expires_at" TIMESTAMPTZ;
    `,
  },
  {
    id: "0012_llm_usage_log",
    sql: `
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
    `,
  },
  {
    id: "0013_feature_flags_value",
    sql: `
      ALTER TABLE "feature_flags"
        ADD COLUMN IF NOT EXISTS "value" TEXT;
    `,
  },
  {
    id: "0014_app_state_snapshots",
    sql: `
      CREATE TABLE IF NOT EXISTS "app_state_snapshots" (
        "user_id"           UUID PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
        "payload"           JSONB NOT NULL,
        "client_updated_at" TIMESTAMPTZ NOT NULL,
        "server_updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `,
  },
  {
    id: "0015_clinical_data",
    sql: `
      -- CGM blood glucose daily average
      ALTER TABLE "daily_health_summary"
        ADD COLUMN IF NOT EXISTS "blood_glucose"   DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS "lab_vitamin_d"   DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS "lab_ldl"         DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS "lab_hba1c"       DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS "lab_crp"         DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS "lab_ferritin"    DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS "lab_vitamin_b12" DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS "lab_tsh"         DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS "ekg_resting_hr"  DOUBLE PRECISION;

      -- Persisted lab entries — the "real" side of the Lab Timeline.
      -- These are the server-side counterpart of the app's local labEntries.
      -- provider is always "manual_lab" or "cgm_dexcom" / "cgm_abbott" so they
      -- can be identified separately from wearable metrics in queries.
      CREATE TABLE IF NOT EXISTS "clinical_lab_entries" (
        "id"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id"     UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "metric_key"  TEXT NOT NULL,
        "label"       TEXT NOT NULL,
        "unit"        TEXT NOT NULL,
        "value"       DOUBLE PRECISION NOT NULL,
        "date"        DATE NOT NULL,
        "source"      TEXT NOT NULL DEFAULT 'manual',
        "file_path"   TEXT,
        "notes"       TEXT,
        "created_at"  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS "clinical_lab_entries_user_date_idx"
        ON "clinical_lab_entries" ("user_id", "date" DESC);
    `,
  },
  {
    id: "0016_wrapped_snapshots",
    sql: `
      CREATE TABLE IF NOT EXISTS "wrapped_snapshots" (
        "id"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id"     UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "period_kind" TEXT NOT NULL,
        "period_key"  TEXT NOT NULL,
        "data_json"   JSONB NOT NULL,
        "created_at"  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updated_at"  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE UNIQUE INDEX IF NOT EXISTS "wrapped_snapshots_user_period_unique"
        ON "wrapped_snapshots" ("user_id", "period_key");
    `,
  },
  {
    id: "0017_community",
    sql: `
      CREATE TABLE IF NOT EXISTS "community_posts" (
        "id"              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id"         UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "type"            TEXT NOT NULL DEFAULT 'progress',
        "caption"         TEXT NOT NULL DEFAULT '',
        "stats_json"      TEXT NOT NULL DEFAULT '[]',
        "privacy"         TEXT NOT NULL DEFAULT 'achievement_only',
        "pillar"          TEXT NOT NULL DEFAULT 'move',
        "author_name"     TEXT NOT NULL DEFAULT '',
        "author_username" TEXT NOT NULL DEFAULT '',
        "created_at"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "hidden_at"       TIMESTAMPTZ
      );

      CREATE INDEX IF NOT EXISTS "community_posts_created_at_idx"
        ON "community_posts" ("created_at" DESC)
        WHERE "hidden_at" IS NULL;

      CREATE INDEX IF NOT EXISTS "community_posts_user_id_idx"
        ON "community_posts" ("user_id");

      CREATE TABLE IF NOT EXISTS "community_reactions" (
        "id"         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "post_id"    UUID NOT NULL REFERENCES "community_posts"("id") ON DELETE CASCADE,
        "user_id"    UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "type"       TEXT NOT NULL DEFAULT 'like',
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE ("post_id", "user_id", "type")
      );

      CREATE TABLE IF NOT EXISTS "community_comments" (
        "id"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "post_id"     UUID NOT NULL REFERENCES "community_posts"("id") ON DELETE CASCADE,
        "user_id"     UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "author_name" TEXT NOT NULL DEFAULT '',
        "content"     TEXT NOT NULL,
        "created_at"  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS "community_comments_post_id_idx"
        ON "community_comments" ("post_id", "created_at");

      CREATE TABLE IF NOT EXISTS "community_follows" (
        "id"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "follower_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "followee_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "created_at"  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE ("follower_id", "followee_id")
      );

      CREATE TABLE IF NOT EXISTS "community_reports" (
        "id"         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "post_id"    UUID NOT NULL REFERENCES "community_posts"("id") ON DELETE CASCADE,
        "user_id"    UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "reason"     TEXT NOT NULL DEFAULT 'inappropriate',
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE ("post_id", "user_id")
      );
    `,
  },
  {
    id: "0018_bookings",
    sql: `
      DO $$ BEGIN
        CREATE TYPE "booking_status" AS ENUM ('pending', 'confirmed', 'cancelled', 'completed');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;

      CREATE TABLE IF NOT EXISTS "bookings" (
        "id"                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id"           UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "partner_id"        TEXT NOT NULL,
        "partner_name"      TEXT NOT NULL,
        "session_date"      DATE NOT NULL,
        "session_time"      TEXT NOT NULL,
        "session_type"      TEXT NOT NULL,
        "status"            "booking_status" NOT NULL DEFAULT 'pending',
        "notes"             TEXT,
        "confirmation_code" TEXT NOT NULL,
        "created_at"        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updated_at"        TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS "bookings_user_id_idx"
        ON "bookings" ("user_id", "created_at" DESC);

      CREATE INDEX IF NOT EXISTS "bookings_partner_id_idx"
        ON "bookings" ("partner_id", "session_date");
    `,
  },
  {
    id: "0018_shop",
    sql: `
      CREATE TABLE IF NOT EXISTS "shop_products" (
        "id"                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "name"                TEXT NOT NULL,
        "brand"               TEXT NOT NULL DEFAULT '',
        "description"         TEXT,
        "blurb"               TEXT,
        "reason"              TEXT,
        "usage_instructions"  TEXT,
        "safety_notes"        TEXT,
        "category"            TEXT NOT NULL,
        "pillar"              TEXT NOT NULL,
        "pillar_tags"         JSONB NOT NULL DEFAULT '[]',
        "trigger_tags"        JSONB NOT NULL DEFAULT '[]',
        "evidence_tier"       INTEGER NOT NULL DEFAULT 3,
        "price_cents"         INTEGER NOT NULL DEFAULT 0,
        "currency"            TEXT NOT NULL DEFAULT 'eur',
        "image_url"           TEXT,
        "is_service"          BOOLEAN NOT NULL DEFAULT false,
        "active"              BOOLEAN NOT NULL DEFAULT true,
        "placeholder"         BOOLEAN NOT NULL DEFAULT false,
        "requires_consent"    BOOLEAN NOT NULL DEFAULT false,
        "tier_access"         TEXT NOT NULL DEFAULT 'free',
        "refill_after_days"   INTEGER,
        "partner_id"          TEXT,
        "created_at"          TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at"          TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS "shop_products_pillar_idx"
        ON "shop_products" ("pillar");
      CREATE INDEX IF NOT EXISTS "shop_products_active_idx"
        ON "shop_products" ("active");

      CREATE TABLE IF NOT EXISTS "shop_orders" (
        "id"                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id"              UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "address_line"         TEXT,
        "payment_method"       TEXT NOT NULL DEFAULT 'card',
        "status"               TEXT NOT NULL DEFAULT 'confirmed',
        "total_cents"          INTEGER NOT NULL DEFAULT 0,
        "wallet_credit_cents"  INTEGER NOT NULL DEFAULT 0,
        "discount_cents"       INTEGER NOT NULL DEFAULT 0,
        "code_applied"         TEXT,
        "confirmation_code"    TEXT NOT NULL,
        "created_at"           TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS "shop_orders_user_idx"
        ON "shop_orders" ("user_id");

      CREATE TABLE IF NOT EXISTS "shop_order_items" (
        "id"               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "order_id"         UUID NOT NULL REFERENCES "shop_orders"("id") ON DELETE CASCADE,
        "product_id"       UUID NOT NULL,
        "product_name"     TEXT NOT NULL,
        "qty"              INTEGER NOT NULL DEFAULT 1,
        "unit_price_cents" INTEGER NOT NULL DEFAULT 0,
        "created_at"       TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS "shop_order_items_order_idx"
        ON "shop_order_items" ("order_id");
    `,
  },
  {
    id: "0019_shop_unique",
    sql: `
      CREATE UNIQUE INDEX IF NOT EXISTS "shop_products_name_brand_uniq"
        ON "shop_products" ("name", "brand");
    `,
  },
  {
    id: "0020_partner_profile_published",
    sql: `
      ALTER TABLE "partner_applications"
        ADD COLUMN IF NOT EXISTS "profile_is_published" BOOLEAN NOT NULL DEFAULT false;
    `,
  },
  {
    id: "0021_article_product_links",
    sql: `
      CREATE TABLE IF NOT EXISTS "article_product_links" (
        "id"            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "article_id"    UUID NOT NULL REFERENCES "articles"("id") ON DELETE CASCADE,
        "product_id"    UUID NOT NULL REFERENCES "shop_products"("id") ON DELETE CASCADE,
        "relation_type" TEXT NOT NULL DEFAULT 'supporting',
        "created_at"    TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "apl_article_product_uniq" UNIQUE ("article_id", "product_id")
      );
      CREATE INDEX IF NOT EXISTS "apl_article_idx" ON "article_product_links" ("article_id");
      CREATE INDEX IF NOT EXISTS "apl_product_idx" ON "article_product_links" ("product_id");
    `,
  },
  {
    id: "0022_billing_payment",
    sql: `
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "demo_expires_at"      TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS "saved_payment_method" JSONB,
        ADD COLUMN IF NOT EXISTS "billing_address"      JSONB;
    `,
  },
  {
    id: "0023_raw_health_data_date_dedup",
    sql: `
      -- Add a per-day date key to raw_health_data so each (user, provider, date)
      -- triple has exactly one audit row. Existing rows without a date are left
      -- as-is (NULL); the unique index excludes NULLs so they do not conflict.
      ALTER TABLE "raw_health_data"
        ADD COLUMN IF NOT EXISTS "date" TEXT;

      CREATE UNIQUE INDEX IF NOT EXISTS "raw_health_data_user_provider_date_uniq"
        ON "raw_health_data" ("user_id", "provider", "date");
    `,
  },
  {
    id: "0024_health_connection_pending_provider_switch",
    sql: `
      -- Flag set when a provider is disconnected and cleared on the next
      -- successful import/sync so the UI can suppress a misleading score dip
      -- during the gap between disconnect and new-provider first import.
      ALTER TABLE "health_connections"
        ADD COLUMN IF NOT EXISTS "pending_provider_switch" BOOLEAN NOT NULL DEFAULT false;
    `,
  },
  {
    id: "0025_shop_products_dosage_label",
    sql: `
      -- Short dosage description (e.g. "1 TL (5 g)") shown on the product
      -- detail sheet and used to prefill gut-health quick-tracking entries.
      ALTER TABLE "shop_products"
        ADD COLUMN IF NOT EXISTS "dosage_label" TEXT;
    `,
  },
  {
    id: "0026_partner_applications_profile_reminder_columns",
    sql: `
      -- Tracks when an approved partner finishes their public profile and
      -- when the reminder scheduler last nudged them — both were present in
      -- the schema but missing a migration, which crashed
      -- partnerProfileReminderScheduler with "column ... does not exist".
      ALTER TABLE "partner_applications"
        ADD COLUMN IF NOT EXISTS "profile_completed_at"     TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS "profile_reminder_sent_at" TIMESTAMPTZ;
    `,
  },
  {
    id: "0027_model_versions_and_outcome_feedback",
    sql: `
      -- Kap. 12.1 — Modell-/Policy-Versionierung: six version fields stamped
      -- onto every persisted Score and Recommendation snapshot.
      ALTER TABLE "scores"
        ADD COLUMN IF NOT EXISTS "connector_version"             TEXT,
        ADD COLUMN IF NOT EXISTS "quality_model_version"         TEXT,
        ADD COLUMN IF NOT EXISTS "feature_version"                TEXT,
        ADD COLUMN IF NOT EXISTS "score_model_version"            TEXT,
        ADD COLUMN IF NOT EXISTS "recommendation_policy_version" TEXT,
        ADD COLUMN IF NOT EXISTS "coach_prompt_version"           TEXT;

      ALTER TABLE "recommendations"
        ADD COLUMN IF NOT EXISTS "connector_version"             TEXT,
        ADD COLUMN IF NOT EXISTS "quality_model_version"         TEXT,
        ADD COLUMN IF NOT EXISTS "feature_version"                TEXT,
        ADD COLUMN IF NOT EXISTS "score_model_version"            TEXT,
        ADD COLUMN IF NOT EXISTS "recommendation_policy_version" TEXT,
        ADD COLUMN IF NOT EXISTS "coach_prompt_version"           TEXT;

      -- Kap. 12 — structured outcome-feedback per recommendation (adherence,
      -- subjective effect, outcome_delta, safety signal). One row per
      -- recommendation, filled in incrementally.
      CREATE TABLE IF NOT EXISTS "outcome_feedback" (
        "id"                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id"               UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "recommendation_id"     UUID NOT NULL REFERENCES "recommendations"("id") ON DELETE CASCADE,
        "date"                  DATE NOT NULL,
        "adherence_status"      TEXT,
        "subjective_effect"     TEXT,
        "biometric_metric_key"  TEXT,
        "biometric_delta"       DOUBLE PRECISION,
        "outcome_delta"         DOUBLE PRECISION,
        "safety_status"         TEXT,
        "safety_note"           TEXT,
        "created_at"            TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at"            TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "outcome_feedback_recommendation_unique" UNIQUE ("recommendation_id")
      );
    `,
  },
  {
    id: "0028_connect_backend",
    sql: `
      -- Connect private social/accountability layer.

      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "username"                TEXT,
        ADD COLUMN IF NOT EXISTS "is_verified"              BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "public_posting_enabled"   BOOLEAN NOT NULL DEFAULT false;

      CREATE UNIQUE INDEX IF NOT EXISTS "users_username_unique"
        ON "users" ("username") WHERE "username" IS NOT NULL;

      ALTER TABLE "community_posts"
        ADD COLUMN IF NOT EXISTS "visibility"         TEXT NOT NULL DEFAULT 'friends',
        ADD COLUMN IF NOT EXISTS "media_urls"          JSONB NOT NULL DEFAULT '[]',
        ADD COLUMN IF NOT EXISTS "challenge_id"        UUID,
        ADD COLUMN IF NOT EXISTS "health_disclaimer"   BOOLEAN NOT NULL DEFAULT false;

      CREATE TABLE IF NOT EXISTS "connect_friendships" (
        "id"           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "requester_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "receiver_id"  UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "status"       TEXT NOT NULL DEFAULT 'pending',
        "created_at"   TIMESTAMPTZ NOT NULL DEFAULT now(),
        "responded_at" TIMESTAMPTZ,
        CONSTRAINT "connect_friendships_pair_unique" UNIQUE ("requester_id", "receiver_id")
      );

      CREATE TABLE IF NOT EXISTS "connect_blocks" (
        "id"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "blocker_id"  UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "blocked_id"  UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "created_at"  TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "connect_blocks_pair_unique" UNIQUE ("blocker_id", "blocked_id")
      );

      CREATE TABLE IF NOT EXISTS "connect_post_audience" (
        "id"         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "post_id"    UUID NOT NULL REFERENCES "community_posts"("id") ON DELETE CASCADE,
        "user_id"    UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "connect_post_audience_post_user_unique" UNIQUE ("post_id", "user_id")
      );

      CREATE TABLE IF NOT EXISTS "connect_saved_posts" (
        "id"         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id"    UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "post_id"    UUID NOT NULL REFERENCES "community_posts"("id") ON DELETE CASCADE,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "connect_saved_posts_user_post_unique" UNIQUE ("user_id", "post_id")
      );

      CREATE TABLE IF NOT EXISTS "connect_challenges" (
        "id"                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "title"             TEXT NOT NULL,
        "description"       TEXT NOT NULL DEFAULT '',
        "pillar"            TEXT NOT NULL DEFAULT 'move',
        "start_date"        TEXT NOT NULL,
        "end_date"          TEXT NOT NULL,
        "created_by_user_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at"        TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "connect_challenge_members" (
        "id"            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "challenge_id"  UUID NOT NULL REFERENCES "connect_challenges"("id") ON DELETE CASCADE,
        "user_id"       UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "joined_at"     TIMESTAMPTZ NOT NULL DEFAULT now(),
        "progress_json" JSONB NOT NULL DEFAULT '{}',
        CONSTRAINT "connect_challenge_members_unique" UNIQUE ("challenge_id", "user_id")
      );

      CREATE TABLE IF NOT EXISTS "connect_stories" (
        "id"         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id"    UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "media_url"  TEXT NOT NULL,
        "pillar"     TEXT,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "expires_at" TIMESTAMPTZ NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "connect_verification_applications" (
        "id"                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id"                   UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "account_type"              TEXT NOT NULL DEFAULT 'creator',
        "links"                     JSONB NOT NULL DEFAULT '[]',
        "reason"                    TEXT NOT NULL DEFAULT '',
        "topics"                    JSONB NOT NULL DEFAULT '[]',
        "health_disclosure_consent" BOOLEAN NOT NULL DEFAULT false,
        "status"                    TEXT NOT NULL DEFAULT 'draft',
        "review_note"               TEXT,
        "reviewed_by_user_id"       UUID REFERENCES "users"("id") ON DELETE SET NULL,
        "submitted_at"              TIMESTAMPTZ,
        "reviewed_at"               TIMESTAMPTZ,
        "created_at"                TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at"                TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "connect_notifications" (
        "id"           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id"      UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "type"         TEXT NOT NULL,
        "payload_json" JSONB NOT NULL DEFAULT '{}',
        "read_at"      TIMESTAMPTZ,
        "created_at"   TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS "connect_friendships_receiver_status_idx"
        ON "connect_friendships" ("receiver_id", "status");
      CREATE INDEX IF NOT EXISTS "connect_friendships_requester_status_idx"
        ON "connect_friendships" ("requester_id", "status");
      CREATE INDEX IF NOT EXISTS "connect_notifications_user_created_idx"
        ON "connect_notifications" ("user_id", "created_at" DESC);
      CREATE INDEX IF NOT EXISTS "community_posts_visibility_idx"
        ON "community_posts" ("visibility");
    `,
  },
  {
    id: "0029_connect_admin_hardening",
    sql: `
      -- Connect admin hardening — moderation + suspension support.

      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "is_suspended" BOOLEAN NOT NULL DEFAULT false;

      ALTER TABLE "community_reports"
        ADD COLUMN IF NOT EXISTS "reviewed_at"         TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS "resolution_action"    TEXT,
        ADD COLUMN IF NOT EXISTS "reviewed_by_user_id"  UUID REFERENCES "users"("id") ON DELETE SET NULL;

      CREATE INDEX IF NOT EXISTS "community_reports_reviewed_at_idx"
        ON "community_reports" ("reviewed_at");
    `,
  },
  {
    id: "0030_partner_applications_profile_display_columns",
    sql: `
      -- Public partner-profile display fields (logo, photos, bio, services,
      -- availability) were present in the Drizzle schema and incorrectly
      -- grandfathered into the migrations-sync baseline instead of getting
      -- a real migration, which crashed GET /api/admin/overview with
      -- "column ... does not exist" once it started selecting the full
      -- partner_applications row.
      ALTER TABLE "partner_applications"
        ADD COLUMN IF NOT EXISTS "profile_logo_url"    TEXT,
        ADD COLUMN IF NOT EXISTS "profile_photo_urls"  TEXT NOT NULL DEFAULT '[]',
        ADD COLUMN IF NOT EXISTS "profile_public_bio"  TEXT,
        ADD COLUMN IF NOT EXISTS "profile_services"     TEXT NOT NULL DEFAULT '[]',
        ADD COLUMN IF NOT EXISTS "profile_availability" TEXT NOT NULL DEFAULT '[]';
    `,
  },
  {
    id: "0031_coach_config",
    sql: `
      -- Admin-editable Coach configuration (system prompt + safety keywords).
      -- Was present in the Drizzle schema and incorrectly grandfathered into
      -- the migrations-sync baseline instead of getting a real migration,
      -- which crashed GET /api/admin/coach-config with
      -- "relation coach_config does not exist" (42P01).
      CREATE TABLE IF NOT EXISTS "coach_config" (
        "key"            TEXT PRIMARY KEY DEFAULT 'default',
        "system_prompt"  TEXT,
        "safety_keywords" TEXT,
        "updated_by"     UUID REFERENCES "users"("id") ON DELETE SET NULL,
        "updated_at"     TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `,
  },
];

const BOOTSTRAP_SQL = `
  CREATE TABLE IF NOT EXISTS "_migrations" (
    "id"         TEXT PRIMARY KEY,
    "applied_at" TIMESTAMPTZ NOT NULL DEFAULT now()
  );
`;

/**
 * Runs all pending schema migrations against the given pg.Pool.
 *
 * Safe to call on every server startup — already-applied migrations are
 * skipped via the `_migrations` tracking table, and every migration's SQL
 * is idempotent regardless (IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).
 *
 * Non-fatal: a failure logs an error and resolves rather than crashing the
 * server, because the production database may already have the schema in
 * place from a prior deployment.
 *
 * @param dbPool  The pg.Pool to run migrations against.
 * @param log     Optional pino-compatible logger; defaults to console.error on errors.
 */
export async function runAppMigrations(
  dbPool: pg.Pool,
  log: MigrationLogger = noopLogger,
): Promise<void> {
  const client = await dbPool.connect();
  try {
    await client.query(BOOTSTRAP_SQL);

    const { rows } = await client.query<{ id: string }>(
      'SELECT id FROM "_migrations"',
    );
    const applied = new Set(rows.map((r) => r.id));

    const failed: string[] = [];

    for (const migration of MIGRATIONS) {
      if (applied.has(migration.id)) {
        log.debug({ migrationId: migration.id }, "Migration already applied — skipping");
        continue;
      }

      log.info({ migrationId: migration.id }, "Applying migration");
      await client.query("BEGIN");
      try {
        await client.query(migration.sql);
        await client.query(
          'INSERT INTO "_migrations" (id) VALUES ($1) ON CONFLICT DO NOTHING',
          [migration.id],
        );
        await client.query("COMMIT");
        log.info({ migrationId: migration.id }, "Migration applied successfully");
      } catch (err) {
        await client.query("ROLLBACK");
        log.error(
          { err, migrationId: migration.id },
          "Migration failed — skipping and continuing with remaining migrations",
        );
        failed.push(migration.id);
      }
    }

    if (failed.length > 0) {
      log.error(
        { failed },
        `Schema migration completed with ${failed.length} failure(s) — server will continue but some features may be unavailable`,
      );
    } else {
      log.info(
        { total: MIGRATIONS.length, pending: MIGRATIONS.length - applied.size },
        "Schema migration check complete",
      );
    }
  } catch (err) {
    log.error(
      { err },
      "Schema migration bootstrap failed — server will continue but some features may be unavailable",
    );
  } finally {
    client.release();
  }
}
