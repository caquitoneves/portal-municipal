import type { ProtocolMovementKind, ProtocolTracking, ProtocolUpload } from "@portal/contracts";
import { sql } from "drizzle-orm";
import { date, integer, jsonb, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

export type ProtocolStoredFile = ProtocolUpload & { size: number; sha256: string };

const portal = pgSchema("portal");
const id = () =>
  uuid("id")
    .primaryKey()
    .default(sql`portal.uuid_v7()`);
export const protocolRequests = portal.table("protocol_requests", {
  id: id(),
  orgId: uuid("org_id").notNull(),
  protocol: text("protocol").notNull(),
  tokenHash: text("token_hash").notNull(),
  subject: text("subject").notNull(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  status: text("status").$type<ProtocolTracking["status"]>().notNull().default("open"),
  openedAt: timestamp("opened_at", { withTimezone: true }).notNull(),
  due: date("due").notNull(),
  sectorId: uuid("sector_id").notNull(),
  sector: text("sector").notNull(),
  revision: integer("revision").notNull().default(1),
});
export const protocolMovements = portal.table("protocol_movements", {
  id: id(),
  orgId: uuid("org_id").notNull(),
  requestId: uuid("request_id").notNull(),
  sequence: integer("sequence").notNull(),
  kind: text("kind").$type<ProtocolMovementKind>().notNull(),
  at: timestamp("at", { withTimezone: true }).notNull(),
  message: text("message").notNull(),
  sectorId: uuid("sector_id").notNull(),
  sector: text("sector").notNull(),
  files: jsonb("files").$type<ProtocolStoredFile[]>().notNull(),
});

export function movementFingerprintParts(event: typeof protocolMovements.$inferSelect) {
  return [
    event.id,
    event.requestId,
    event.sequence,
    event.kind,
    event.at.toISOString(),
    event.sectorId,
    event.sector,
    event.message,
    event.files,
  ];
}
