import { pgTable, pgEnum, uuid, text, date, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const USER_ROLES = [
  "user",
  "coach",
  "partner",
  "admin",
  "corporate_admin",
  "insurance_admin",
  "physio",
  "lab_partner",
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const userRoleEnum = pgEnum("user_role", USER_ROLES);

// Subscription tiers / entitlement levels. "free" is the implicit default and is
// NOT a paid Stripe product; Athlete and Longevity are Stripe subscriptions whose
// product metadata carries `tier`. The "demo" tier is a super-tier for the demo
// account (demo@foodloop.life) that grants access to all features without a real
// payment. The entitlement column is a denormalized cache of the user's currently
// active Stripe subscription tier — Stripe (via the synced `stripe` schema, kept
// fresh by webhooks) remains the source of truth. For demo accounts, the
// isDemoAccount flag is the source of truth.
export const ENTITLEMENT_TIERS = ["free", "athlete", "longevity", "demo"] as const;
export type EntitlementTier = (typeof ENTITLEMENT_TIERS)[number];

export const usersTable = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  clerkUserId: text("clerk_user_id").unique(),
  email: text("email").notNull().unique(),
  name: text("name"),
  role: userRoleEnum("role").notNull().default("user"),
  dateOfBirth: date("date_of_birth"),
  gender: text("gender"),
  height: integer("height"),
  timezone: text("timezone"),
  country: text("country"),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  entitlement: text("entitlement").notNull().default("free"),
  /**
   * Store (RevenueCat / App Store / Google Play) entitlement tier. Nullable —
   * only set when the user has an active or recently cancelled store subscription.
   * The effective tier is the highest of this and the Stripe-derived entitlement.
   */
  storeEntitlement: text("store_entitlement"),
  /**
   * When the store entitlement expires. A lazy re-check in reconcileEntitlement
   * ensures this date is respected even if the webhook was missed or delayed.
   */
  storeEntitlementExpiresAt: timestamp("store_entitlement_expires_at", {
    withTimezone: true,
  }),
  /**
   * Demo account flag. When true, reconcileEntitlement short-circuits and
   * returns "demo" immediately, bypassing all Stripe/RevenueCat checks.
   * The demo account (demo@foodloop.life) has this set to true.
   */
  isDemoAccount: boolean("is_demo_account").notNull().default(false),
  /**
   * Trial entitlement tier. When set together with trialEndsAt in the future,
   * reconcileEntitlement returns this tier until the trial expires.
   * After expiry the user reverts to their base Stripe/store-derived tier.
   */
  trialTier: text("trial_tier"),
  /**
   * When the trial ends. Set by POST /api/billing/start-trial. Only honoured
   * when trialTier is also set and the timestamp is in the future.
   */
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertUserSchema = createInsertSchema(usersTable).omit({
  id: true,
  createdAt: true,
});
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;
