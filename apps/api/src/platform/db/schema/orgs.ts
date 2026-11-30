import { sql } from "drizzle-orm";
import { boolean, jsonb, pgSchema, primaryKey, text, uuid } from "drizzle-orm/pg-core";

const portal = pgSchema("portal");

export const orgs = portal.table("orgs", {
  id: uuid("id")
    .primaryKey()
    .default(sql`portal.uuid_v7()`),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  theme: jsonb("theme").$type<Record<string, unknown>>().notNull().default({}),
});

export const orgDomains = portal.table("org_domains", {
  host: text("host").primaryKey(),
  orgId: uuid("org_id")
    .notNull()
    .references(() => orgs.id),
});

export const orgModules = portal.table(
  "org_modules",
  {
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id),
    module: text("module").notNull(),
    enabled: boolean("enabled").notNull().default(true),
  },
  (table) => [primaryKey({ columns: [table.orgId, table.module] })],
);
