import {
  pgTable,
  pgEnum,
  uuid,
  text,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const PARTNER_TYPES = [
  "gym",
  "run_club",
  "coach",
  "nutrition_expert",
  "physiotherapist",
  "recovery_studio",
  "supplement_brand",
  "health_brand",
  "lab",
  "corporate",
  "insurance",
  "medical_practice",
  "other",
] as const;
export type PartnerType = (typeof PARTNER_TYPES)[number];
export const partnerTypeEnum = pgEnum("partner_type", PARTNER_TYPES);

export const PARTNER_APPLICATION_STATUSES = [
  "draft",
  "pending_review",
  "needs_more_info",
  "approved",
  "rejected",
  "suspended",
] as const;
export type PartnerApplicationStatus =
  (typeof PARTNER_APPLICATION_STATUSES)[number];
export const partnerApplicationStatusEnum = pgEnum(
  "partner_application_status",
  PARTNER_APPLICATION_STATUSES,
);

export const SUPPORTED_PILLARS = [
  "fuel",
  "move",
  "recover",
  "mind",
  "longevity",
  "connect",
  "shop",
  "corporate",
] as const;
export type SupportedPillar = (typeof SUPPORTED_PILLARS)[number];

export const REJECTION_REASONS = [
  "incomplete_information",
  "documents_missing",
  "does_not_fit_positioning",
  "compliance_risk",
  "misleading_claims",
  "not_enough_verification",
  "other",
] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];

export const NEEDS_INFO_REASONS = [
  "missing_business_registration",
  "missing_certification",
  "missing_product_documents",
  "missing_profile_information",
  "unclear_offer_description",
  "compliance_confirmation_missing",
  "other",
] as const;
export type NeedsInfoReason = (typeof NEEDS_INFO_REASONS)[number];

export const partnerApplicationsTable = pgTable("partner_applications", {
  id: uuid("id").primaryKey().defaultRandom(),

  // Optional FK — only set when the applicant already has a FoodLoop account.
  userId: uuid("user_id").references(() => usersTable.id, {
    onDelete: "set null",
  }),

  partnerType: partnerTypeEnum("partner_type").notNull(),
  status: partnerApplicationStatusEnum("status")
    .notNull()
    .default("draft"),

  // Step 2 — Basic Information
  companyName: text("company_name").notNull(),
  legalEntityName: text("legal_entity_name"),
  contactPerson: text("contact_person").notNull(),
  email: text("email").notNull(),
  phone: text("phone"),
  website: text("website"),
  instagram: text("instagram"),
  country: text("country").notNull(),
  city: text("city").notNull(),
  address: text("address"),

  // Step 3 — Offer
  offerDescription: text("offer_description").notNull(),
  targetAudience: text("target_audience"),
  // Stored as JSON array of pillar strings
  supportedPillars: text("supported_pillars").notNull().default("[]"),

  // Step 4 — Documents (stored as JSON array of { name, url } objects)
  documents: text("documents").notNull().default("[]"),

  // Step 5 — Compliance
  complianceAccepted: boolean("compliance_accepted").notNull().default(false),
  termsAccepted: boolean("terms_accepted").notNull().default(false),

  // Profile fields (filled in by approved partners via the dashboard)
  profileLogoUrl: text("profile_logo_url"),
  profilePhotoUrls: text("profile_photo_urls").notNull().default("[]"),
  profilePublicBio: text("profile_public_bio"),
  profileServices: text("profile_services").notNull().default("[]"),
  profileAvailability: text("profile_availability").notNull().default("[]"),
  profileCompletedAt: timestamp("profile_completed_at", { withTimezone: true }),
  profileReminderSentAt: timestamp("profile_reminder_sent_at", { withTimezone: true }),
  profileIsPublished: boolean("profile_is_published").notNull().default(false),

  // Review metadata
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewedBy: uuid("reviewed_by").references(() => usersTable.id, {
    onDelete: "set null",
  }),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  rejectionReason: text("rejection_reason"),
  rejectionNote: text("rejection_note"),
  needsInfoReasons: text("needs_info_reasons").notNull().default("[]"),
  needsInfoNote: text("needs_info_note"),

  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertPartnerApplicationSchema = createInsertSchema(
  partnerApplicationsTable,
).omit({ id: true, createdAt: true, updatedAt: true });

export const selectPartnerApplicationSchema = createSelectSchema(
  partnerApplicationsTable,
);

export type InsertPartnerApplication = z.infer<
  typeof insertPartnerApplicationSchema
>;
export type PartnerApplication =
  typeof partnerApplicationsTable.$inferSelect;
