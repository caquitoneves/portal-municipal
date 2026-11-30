import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { prepareRevalidationQueue, queueSchema } from "../queue/schema.ts";

const roles = ["portal_owner", "portal_app"] as const;

export async function provisionDatabase(
  adminUrl: string,
  passwords: Record<(typeof roles)[number], string>,
) {
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try {
    const result = await client.query<{ name: string; superuser: boolean }>(
      "select current_user as name, rolsuper as superuser from pg_roles where rolname = current_user",
    );
    if (result.rows[0]?.name !== "portal_admin" || !result.rows[0].superuser) {
      throw new Error("Provisione com o papel administrativo portal_admin.");
    }
    await client.query("begin");
    await client.query("SELECT pg_advisory_xact_lock(14720, 1)");
    for (const role of roles) {
      const existing = await client.query("select 1 from pg_roles where rolname = $1", [role]);
      if (existing.rowCount === 0) await client.query(`create role ${role}`);
      const statement = await client.query<{ command: string }>(
        "select format('ALTER ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD %L', $1::text, $2::text) as command",
        [role, passwords[role]],
      );
      await client.query(statement.rows[0]!.command);
    }
    await client.query(`
      CREATE SCHEMA IF NOT EXISTS portal AUTHORIZATION portal_owner;
      CREATE SCHEMA IF NOT EXISTS portal_migrations AUTHORIZATION portal_owner;
      REVOKE ALL ON SCHEMA portal, portal_migrations FROM PUBLIC;
      GRANT USAGE ON SCHEMA portal TO portal_app;
    `);
    const grant = await client.query<{ command: string }>(
      "select format('GRANT CREATE ON DATABASE %I TO portal_owner', current_database()) as command",
    );
    await client.query(grant.rows[0]!.command);
    await client.query("commit");
  } finally {
    await client.end();
  }
}

export async function migrateDatabase(ownerUrl: string) {
  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    const role = await client.query<{ name: string; privileged: boolean }>(
      "select current_user as name, (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or exists (select 1 from pg_auth_members where member = pg_roles.oid)) as privileged from pg_roles where rolname = current_user",
    );
    if (role.rows[0]?.name !== "portal_owner" || role.rows[0].privileged) {
      throw new Error("Migre com o papel portal_owner sem privilégios administrativos.");
    }
    await client.query("select pg_advisory_lock(14720, 2)");
    await migrate(drizzle(client), {
      migrationsFolder: fileURLToPath(new URL("./migrations/", import.meta.url)),
      migrationsSchema: "portal_migrations",
    });
    await prepareRevalidationQueue(ownerUrl);
    await client.query(`
      REVOKE ALL ON SCHEMA ${queueSchema} FROM PUBLIC;
      GRANT USAGE ON SCHEMA ${queueSchema} TO portal_app;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${queueSchema} TO portal_app;
      GRANT USAGE ON ALL SEQUENCES IN SCHEMA ${queueSchema} TO portal_app;
      REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA ${queueSchema} FROM PUBLIC;
      GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA ${queueSchema} TO portal_app;
    `);
  } finally {
    await client.end();
  }
}
