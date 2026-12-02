import type { GazetteActInput, GazetteSnapshot } from "@portal/contracts";
import { sql } from "drizzle-orm";
import { integer, jsonb, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

const portal = pgSchema("portal");

export const gazetteActs = portal.table("gazette_acts", {
  id: uuid("id")
    .primaryKey()
    .default(sql`portal.uuid_v7()`),
  orgId: uuid("org_id").notNull(),
  kind: text("kind").$type<GazetteActInput["kind"]>().notNull(),
  department: text("department").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  correctionOf: uuid("correction_of"),
  releaseId: uuid("release_id"),
  revision: integer("revision").notNull().default(1),
  state: text("state").$type<"draft" | "submitted" | "approved">().notNull().default("draft"),
});

export const gazetteReleases = portal.table("gazette_releases", {
  id: uuid("id").primaryKey(),
  orgId: uuid("org_id").notNull(),
  year: integer("year").notNull(),
  number: integer("number").notNull(),
  snapshot: jsonb("snapshot").$type<GazetteSnapshot>().notNull(),
  actorId: uuid("actor_id").notNull(),
  ip: text("ip").notNull(),
});

export const gazetteEditions = portal.table("gazette_editions", {
  id: uuid("id").primaryKey(),
  orgId: uuid("org_id").notNull(),
  hash: text("hash").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
});
