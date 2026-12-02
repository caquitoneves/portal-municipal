import type { PncpForm, PncpIssue, PncpPackage, PncpReceipt, PncpRecord } from "@portal/contracts";
import { sql } from "drizzle-orm";
import { integer, jsonb, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

const portal = pgSchema("portal");
export const pncpProcesses = portal.table("pncp_processes", {
  id: uuid("id")
    .primaryKey()
    .default(sql`portal.uuid_v7()`),
  orgId: uuid("org_id").notNull(),
  sourceId: uuid("source_id"),
  form: jsonb("form").$type<PncpForm>().notNull(),
  status: text("status").$type<PncpRecord["status"]>().notNull().default("draft"),
  revision: integer("revision").notNull().default(1),
  package: jsonb("package").$type<PncpPackage>(),
  issues: jsonb("issues").$type<PncpIssue[]>().notNull().default([]),
  receipt: jsonb("receipt").$type<PncpReceipt>(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
});
