import type { SicEvent } from "@portal/contracts";
import { sql } from "drizzle-orm";
import { boolean, date, jsonb, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

const portal = pgSchema("portal");
export const sicRequests = portal.table("sic_requests", {
  id: uuid("id")
    .primaryKey()
    .default(sql`portal.uuid_v7()`),
  orgId: uuid("org_id").notNull(),
  protocol: text("protocol").notNull(),
  tokenHash: text("token_hash").notNull(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  description: text("description").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  deadline: date("deadline").notNull(),
  status: text("status")
    .$type<"open" | "answered" | "closed" | "appeal">()
    .notNull()
    .default("open"),
  extended: boolean("extended").notNull().default(false),
  outcome: text("outcome").$type<"granted" | "denied">(),
  reason: text("reason"),
  answeredBy: uuid("answered_by"),
  appealUntil: date("appeal_until"),
  appealDeadline: date("appeal_deadline"),
  history: jsonb("history").$type<SicEvent[]>().notNull(),
});
export const orgHolidays = portal.table("org_holidays", {
  orgId: uuid("org_id").notNull(),
  day: date("day").notNull(),
});
