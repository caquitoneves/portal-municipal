import { integer, jsonb, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { SiteKind, SiteState } from "@portal/contracts";

export interface AuditSnapshot {
  kind: SiteKind;
  state: SiteState;
  title: string;
  revision: number;
}

const portal = pgSchema("portal");

export const auditEvents = portal.table("audit_events", {
  orgId: uuid("org_id").notNull(),
  sequence: integer("sequence").notNull(),
  objectId: uuid("object_id").notNull(),
  actorId: uuid("actor_id").notNull(),
  action: text("action").notNull(),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  ip: text("ip").notNull(),
  before: jsonb("before_data").$type<AuditSnapshot>(),
  after: jsonb("after_data").$type<AuditSnapshot>(),
  publishedVersion: integer("published_version"),
  publishedHash: text("published_hash"),
  previousHash: text("previous_hash"),
  hash: text("hash").notNull(),
});
