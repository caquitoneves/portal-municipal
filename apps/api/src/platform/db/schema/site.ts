import { sql } from "drizzle-orm";
import { integer, jsonb, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { SiteKind, SitePayload, SiteState, StoredMediaType } from "@portal/contracts";

const portal = pgSchema("portal");

export const siteEntries = portal.table("site_entries", {
  id: uuid("id")
    .primaryKey()
    .default(sql`portal.uuid_v7()`),
  orgId: uuid("org_id").notNull(),
  kind: text("kind").$type<SiteKind>().notNull(),
  slug: text("slug").notNull(),
  parentId: uuid("parent_id"),
  state: text("state").$type<SiteState>().notNull().default("draft"),
  revision: integer("revision").notNull().default(1),
  draft: jsonb("draft").$type<SitePayload>().notNull(),
  published: jsonb("published").$type<SitePayload>(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  originalPublishedAt: timestamp("original_published_at", { withTimezone: true }),
  /** Quem enviou para revisão; volta a vazio quando o conteúdo volta a rascunho. */
  submittedBy: uuid("submitted_by"),
});

export const siteVersions = portal.table("site_versions", {
  orgId: uuid("org_id").notNull(),
  entryId: uuid("entry_id").notNull(),
  version: integer("version").notNull(),
  payload: jsonb("payload").$type<SitePayload>().notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
  actorId: uuid("actor_id").notNull(),
});

export const siteAssets = portal.table("site_assets", {
  id: uuid("id")
    .primaryKey()
    .default(sql`portal.uuid_v7()`),
  orgId: uuid("org_id").notNull(),
  mediaType: text("media_type").$type<StoredMediaType>().notNull(),
  size: integer("size").notNull(),
});
