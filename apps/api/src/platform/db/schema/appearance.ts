import { integer, jsonb, pgSchema, timestamp, uuid } from "drizzle-orm/pg-core";
import type { Appearance } from "@portal/contracts";

const portal = pgSchema("portal");

export const orgAppearance = portal.table("org_appearance", {
  orgId: uuid("org_id").primaryKey(),
  draft: jsonb("draft").$type<Appearance>().notNull(),
  published: jsonb("published").$type<Appearance>(),
  revision: integer("revision").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
});
