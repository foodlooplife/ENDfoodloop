import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

// Admin-curated Connect partner recommendations. These let an operator promote
// partners against the weakest-pillar logic the app already ranks by: `pillar`
// is the pillar this partner is surfaced for, `rank` orders them, and `active`
// gates whether the recommendation is shown. Curated by an admin; `curatedBy`
// is set null if that admin is later removed.
export const partnerRecommendationsTable = pgTable("partner_recommendations", {
  id: uuid("id").primaryKey().defaultRandom(),
  partnerId: text("partner_id").notNull(),
  partnerName: text("partner_name").notNull(),
  // recover | move | fuel | mind
  pillar: text("pillar").notNull(),
  headline: text("headline").notNull(),
  blurb: text("blurb"),
  rank: integer("rank").notNull().default(0),
  active: boolean("active").notNull().default(true),
  curatedBy: uuid("curated_by").references(() => usersTable.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertPartnerRecommendationSchema = createInsertSchema(
  partnerRecommendationsTable,
).omit({ id: true });
export type InsertPartnerRecommendation = z.infer<
  typeof insertPartnerRecommendationSchema
>;
export type PartnerRecommendation =
  typeof partnerRecommendationsTable.$inferSelect;
