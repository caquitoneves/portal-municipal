import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { eq } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabaseAccess } from "../../src/platform/db/with-org.ts";
import { migrateDatabase, provisionDatabase } from "../../src/platform/db/setup.ts";
import { orgModules } from "../../src/platform/db/schema/orgs.ts";

const password = "local-fixture-only-16";
const schemaTables = { global: ["org_domains", "orgs"], scoped: ["org_modules"] } as const;
type Access = Awaited<ReturnType<typeof createDatabaseAccess>>;

function roleUrl(adminUrl: string, role: string): string {
  const url = new URL(adminUrl);
  url.username = role;
  url.password = password;
  return url.href;
}

async function inspectTables(client: pg.Client) {
  const { rows } = await client.query<{
    name: string;
    schema: string;
    hasOrgId: boolean;
    rls: boolean;
    forced: boolean;
    scopedPolicy: boolean;
  }>(`
    SELECT t.table_name AS name, t.table_schema AS schema,
      EXISTS (
        SELECT 1 FROM information_schema.columns c
        WHERE c.table_schema = t.table_schema AND c.table_name = t.table_name
          AND c.column_name = 'org_id' AND c.udt_name = 'uuid' AND c.is_nullable = 'NO'
      ) AS "hasOrgId", c.relrowsecurity AS rls, c.relforcerowsecurity AS forced,
      EXISTS (
        SELECT 1 FROM pg_policy p JOIN pg_roles r ON r.oid = ANY(p.polroles)
        WHERE p.polrelid = c.oid AND p.polname = 'org_scope' AND p.polcmd = '*'
          AND r.rolname = 'portal_app' AND p.polqual IS NOT NULL AND p.polwithcheck IS NOT NULL
      ) AS "scopedPolicy"
    FROM information_schema.tables t
    JOIN pg_namespace n ON n.nspname = t.table_schema
    JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = t.table_name
    WHERE t.table_schema NOT IN ('information_schema', 'portal_migrations')
      AND t.table_schema !~ '^pg_' AND t.table_type = 'BASE TABLE'
    ORDER BY t.table_schema, t.table_name
  `);
  return rows;
}

function unprotectedTables(tables: Awaited<ReturnType<typeof inspectTables>>) {
  return tables.filter(
    (t) =>
      !(t.schema === "portal" && schemaTables.global.some((name) => name === t.name)) &&
      (t.schema !== "portal" ||
        !schemaTables.scoped.some((name) => name === t.name) ||
        !t.hasOrgId ||
        !t.rls ||
        !t.forced ||
        !t.scopedPolicy),
  );
}

describe("RLS com PostgreSQL 16 e portal_app", () => {
  let server: StartedPostgreSqlContainer | undefined;
  let admin: pg.Client | undefined;
  let owner: pg.Client | undefined;
  let rawApp: pg.Client | undefined;
  let app: Access | undefined;
  let a: string;
  let b: string;

  beforeAll(async () => {
    // O Docker Desktop no Windows publica as portas de teste no loopback IPv4.
    // Respeita configuração explícita e Docker remoto.
    if (
      process.platform === "win32" &&
      (!process.env.DOCKER_HOST || process.env.DOCKER_HOST.startsWith("npipe:"))
    ) {
      process.env.TESTCONTAINERS_HOST_OVERRIDE ??= "127.0.0.1";
    }
    server = await new PostgreSqlContainer("postgres:16.16-alpine")
      .withDatabase("portal")
      .withUsername("portal_admin")
      .withPassword(password)
      .start();
    const adminUrl = server.getConnectionUri();
    await provisionDatabase(adminUrl, { portal_owner: password, portal_app: password });
    const ownerUrl = roleUrl(adminUrl, "portal_owner");
    await migrateDatabase(ownerUrl);
    await migrateDatabase(ownerUrl);
    admin = new pg.Client({ connectionString: adminUrl });
    owner = new pg.Client({ connectionString: ownerUrl });
    rawApp = new pg.Client({ connectionString: roleUrl(adminUrl, "portal_app") });
    await Promise.all([admin.connect(), owner.connect(), rawApp.connect()]);
    app = await createDatabaseAccess(roleUrl(adminUrl, "portal_app"), 1);
    const { rows } = await owner.query<{ id: string }>(
      "INSERT INTO portal.orgs (slug, name) VALUES ('demo-a', 'Órgão A'), ('demo-b', 'Órgão B') RETURNING id",
    );
    [a, b] = rows.map(({ id }) => id) as [string, string];
    await owner.query(
      "INSERT INTO portal.org_domains (host, org_id) VALUES ('a.localhost', $1), ('b.localhost', $2)",
      [a, b],
    );
  }, 120_000);

  afterAll(async () => {
    try {
      await Promise.all([app?.close(), rawApp?.end(), owner?.end(), admin?.end()]);
    } finally {
      await server?.stop();
    }
  }, 60_000);

  it("isola leitura e escrita entre órgãos e bloqueia acesso sem contexto", async () => {
    await app!.withOrg(a, (tx) => tx.insert(orgModules).values({ orgId: a, module: "site" }));
    await app!.withOrg(b, (tx) => tx.insert(orgModules).values({ orgId: b, module: "site" }));
    const rowsA = await app!.withOrg(a, (tx) => tx.select().from(orgModules));
    const rowsB = await app!.withOrg(b, (tx) => tx.select().from(orgModules));
    expect(rowsA).toEqual([{ orgId: a, module: "site", enabled: true }]);
    expect(rowsB).toEqual([{ orgId: b, module: "site", enabled: true }]);

    const updated = await app!.withOrg(a, (tx) =>
      tx.update(orgModules).set({ enabled: false }).where(eq(orgModules.orgId, b)).returning(),
    );
    const deleted = await app!.withOrg(b, (tx) =>
      tx.delete(orgModules).where(eq(orgModules.orgId, a)).returning(),
    );
    expect(updated).toEqual([]);
    expect(deleted).toEqual([]);
    await expect(
      app!.withOrg(a, (tx) => tx.insert(orgModules).values({ orgId: b, module: "secretaria" })),
    ).rejects.toMatchObject({ cause: { code: "42501" } });
    await expect(
      app!.withOrg(a, (tx) =>
        tx.update(orgModules).set({ orgId: b, module: "outro" }).where(eq(orgModules.orgId, a)),
      ),
    ).rejects.toMatchObject({ cause: { code: "42501" } });
    await expect(app!.withOrg(b, (tx) => tx.select().from(orgModules))).resolves.toEqual(rowsB);
    expect((await rawApp!.query("select * from portal.org_modules")).rows).toEqual([]);
    await expect(
      rawApp!.query("insert into portal.org_modules (org_id, module) values ($1, 'sem-contexto')", [
        a,
      ]),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("barra tabelas novas ou sem FORCE RLS na varredura do catálogo", async () => {
    expect(await inspectTables(admin!)).toEqual([
      expect.objectContaining({ name: "org_domains" }),
      {
        name: "org_modules",
        schema: "portal",
        hasOrgId: true,
        rls: true,
        forced: true,
        scopedPolicy: true,
      },
      expect.objectContaining({ name: "orgs" }),
    ]);
    expect(unprotectedTables(await inspectTables(admin!))).toEqual([]);
    await admin!.query("begin");
    try {
      await admin!.query("create table portal.fixture_nova (org_id uuid not null)");
      await admin!.query("alter table portal.org_modules no force row level security");
      expect(unprotectedTables(await inspectTables(admin!)).map((t) => t.name)).toEqual([
        "fixture_nova",
        "org_modules",
      ]);
    } finally {
      await admin!.query("rollback");
    }
  });

  it("resolve o host com o papel da aplicação e protege as tabelas globais", async () => {
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab]/i);
    expect(await app!.resolveOrgByHost("A.LOCALHOST.")).toEqual({ orgId: a, slug: "demo-a" });
    expect(await app!.resolveOrgByHost("b.localhost")).toEqual({ orgId: b, slug: "demo-b" });
    expect(await app!.resolveOrgByHost("desconhecido.localhost")).toBeNull();
    for (const table of schemaTables.global) {
      await expect(rawApp!.query(`select * from portal.${table}`)).rejects.toMatchObject({
        code: "42501",
      });
    }
    const result = await admin!.query<{
      rolname: string;
      rolsuper: boolean;
      rolbypassrls: boolean;
    }>(
      "select rolname, rolsuper, rolbypassrls from pg_roles where rolname in ('portal_app', 'portal_owner') order by rolname",
    );
    expect(result.rows).toEqual([
      { rolname: "portal_app", rolsuper: false, rolbypassrls: false },
      { rolname: "portal_owner", rolsuper: false, rolbypassrls: false },
    ]);
    await expect(
      createDatabaseAccess(roleUrl(server!.getConnectionUri(), "portal_owner")),
    ).rejects.toThrow("portal_app");
  });
});
