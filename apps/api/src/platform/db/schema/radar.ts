import type { RadarItemId, RadarReport } from "@portal/contracts";
import { sql } from "drizzle-orm";
import { date, integer, jsonb, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

const portal = pgSchema("portal");
export const radarEvidence = portal.table("radar_evidence", {
  orgId: uuid("org_id").notNull(),
  cycle: integer("cycle").notNull(),
  item: text("item").$type<RadarItemId>().notNull(),
  link: text("link"),
  fileName: text("file_name"),
  fileBase64: text("file_base64"),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  confirmedBy: uuid("confirmed_by"),
});
export const radarReports = portal.table("radar_reports", {
  orgId: uuid("org_id").notNull(),
  month: text("month").notNull(),
  report: jsonb("report").$type<RadarReport>().notNull(),
});
export const radarExpiries = portal.table("radar_expiries", {
  orgId: uuid("org_id").notNull(),
  id: uuid("id")
    .default(sql`portal.uuid_v7()`)
    .notNull(),
  title: text("title").notNull(),
  due: date("due").notNull(),
});
export const radarAlerts = portal.table("radar_alerts", {
  orgId: uuid("org_id").notNull(),
  key: text("key").notNull(),
});
