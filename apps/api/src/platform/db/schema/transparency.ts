import { integer, jsonb, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { Publication } from "../../../modules/transparency/model.ts";

export const transparencyPublications = pgSchema("portal").table("transparency_publications", {
  orgId: uuid("org_id").notNull(),
  managementUnit: text("management_unit").notNull(),
  period: text("period").notNull(),
  objectId: uuid("object_id").notNull(),
  revision: integer("revision").notNull(),
  sourceHash: text("source_hash").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }).defaultNow().notNull(),
  payload: jsonb("payload").$type<Publication>().notNull(),
});
