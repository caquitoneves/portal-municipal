import { sql } from "drizzle-orm";
import { boolean, date, jsonb, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { ManifestationEvent, ManifestationKind } from "@portal/contracts";

export const manifestations = pgSchema("portal").table("ombudsman_requests", {
  id: uuid("id")
    .primaryKey()
    .default(sql`portal.uuid_v7()`),
  orgId: uuid("org_id").notNull(),
  kind: text("kind").$type<ManifestationKind>().notNull(),
  protocol: text("protocol").notNull(),
  tokenHash: text("token_hash").notNull(),
  name: text("name"),
  email: text("email").notNull(),
  description: text("description").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  deadline: date("deadline").notNull(),
  status: text("status").$type<"open" | "answered" | "closed">().notNull().default("open"),
  extended: boolean("extended").notNull().default(false),
  answeredAt: timestamp("answered_at", { withTimezone: true }),
  history: jsonb("history").$type<ManifestationEvent[]>().notNull(),
});
