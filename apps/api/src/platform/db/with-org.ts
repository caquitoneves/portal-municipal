import { publicOrgSchema } from "@portal/contracts";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { z } from "zod";
import { identityQueries } from "./identity-queries.ts";
import * as schema from "./schema/orgs.ts";

const orgIdSchema = z.uuid();
const hostnameSchema = z.hostname();

export async function createDatabaseAccess(connectionString: string, max = 10) {
  const pool = new pg.Pool({ connectionString, max });
  try {
    const result = await pool.query<{ name: string; privileged: boolean }>(
      "select current_user as name, (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or exists (select 1 from pg_auth_members where member = pg_roles.oid)) as privileged from pg_roles where rolname = current_user",
    );
    if (result.rows[0]?.name !== "portal_app" || result.rows[0].privileged) {
      throw new Error(
        "A aplicação precisa conectar como portal_app sem privilégios administrativos.",
      );
    }
  } catch (error) {
    await pool.end();
    throw error;
  }
  const db = drizzle(pool, { schema });

  return {
    identity: identityQueries(db),
    withOrg<T>(
      orgId: string,
      operation: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>,
    ): Promise<T> {
      const id = orgIdSchema.parse(orgId);
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_catalog.set_config('app.org_id', ${id}, true)`);
        return operation(tx);
      });
    },

    async resolveOrgByHost(host: string): Promise<{ orgId: string; slug: string } | null> {
      const hostname = hostnameSchema.parse(host.trim().toLowerCase().replace(/\.$/, ""));
      const result = await db.execute<{ orgId: string; slug: string }>(
        sql`select org_id as "orgId", slug from portal.resolve_org_by_host(${hostname})`,
      );
      return result.rows[0] ?? null;
    },

    async publicOrgProfile(host: string) {
      const hostname = hostnameSchema.parse(host.trim().toLowerCase().replace(/\.$/, ""));
      const { rows } = await db.execute<{
        orgId: string;
        slug: string;
        name: string;
        primary: unknown;
      }>(sql`select org_id as "orgId", slug, name, primary_color as "primary"
        from portal.public_org_profile(${hostname})`);
      const row = rows[0];
      if (!row) return null;
      const primary =
        typeof row.primary === "string" && /^#[0-9a-f]{6}$/i.test(row.primary)
          ? row.primary
          : undefined;
      return publicOrgSchema.parse({
        orgId: row.orgId,
        slug: row.slug,
        name: row.name,
        theme: { primary },
      });
    },

    close: () => pool.end(),
  };
}

export type OrgTransaction = Parameters<
  Parameters<Awaited<ReturnType<typeof createDatabaseAccess>>["withOrg"]>[1]
>[0];
