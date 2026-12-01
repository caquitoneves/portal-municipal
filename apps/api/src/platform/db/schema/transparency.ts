import { sql } from "drizzle-orm";
import { integer, jsonb, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type {
  TransparencyLoadPreview,
  TransparencyPublishResult,
  TransparencyScope,
} from "@portal/contracts";
import type { Publication } from "../../../modules/transparency/model.ts";

const portal = pgSchema("portal");

export const transparencyPublications = portal.table("transparency_publications", {
  orgId: uuid("org_id").notNull(),
  managementUnit: text("management_unit").notNull(),
  period: text("period").notNull(),
  objectId: uuid("object_id").notNull(),
  revision: integer("revision").notNull(),
  sourceHash: text("source_hash").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }).defaultNow().notNull(),
  payload: jsonb("payload").$type<Publication>().notNull(),
});

/** Staging das cargas: só a projeção pública, nunca os arquivos nem o CPF completo. */
export const transparencyLoads = portal.table("transparency_loads", {
  orgId: uuid("org_id").notNull(),
  id: uuid("id")
    .notNull()
    .default(sql`portal.uuid_v7()`),
  loadHash: text("load_hash").notNull(),
  sourceHash: text("source_hash").notNull(),
  scopes: jsonb("scopes").$type<TransparencyScope[]>().notNull(),
  files: jsonb("files").$type<TransparencyLoadPreview["files"]>().notNull(),
  payload: jsonb("payload").$type<Publication[]>().notNull(),
  status: text("status").$type<"staged" | "published">().notNull().default("staged"),
  createdBy: uuid("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  publishedBy: uuid("published_by"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  result: jsonb("result").$type<TransparencyPublishResult>(),
});
