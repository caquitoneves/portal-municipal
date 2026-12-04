import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  publicTransparencyResponseSchema,
  attendanceReceiptSchema,
  protocolCatalogSchema,
  protocolInboxSchema,
  protocolTrackingSchema,
  manifestationDetailSchema,
  radarDashboardSchema,
  radarReportSchema,
  pncpAdminSchema,
  pncpPublicSchema,
  pncpRecordSchema,
  gazetteAdminSchema,
  gazetteArchiveSchema,
  gazettePreviewSchema,
  gazetteReceiptSchema,
  gazetteVerificationSchema,
  type SitePayload,
  manifestationListSchema,
  manifestationPublicSchema,
  manifestationReportSchema,
  sicDetailSchema,
  sicListSchema,
  sicPublicSchema,
  sicReceiptSchema,
  sicReportSchema,
  transparencyLoadListSchema,
  transparencyLoadPreviewSchema,
  transparencyLoadRejectionSchema,
  transparencyPublishResultSchema,
  adminAppearanceSchema,
  adminSiteEntrySchema,
  aparenciaPadrao,
  publicSiteEntrySchema,
  siteVersionSchema,
} from "@portal/contracts";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { hash } from "@node-rs/argon2";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { eq, sql } from "drizzle-orm";
import pg from "pg";
import { inspect } from "node:util";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { criarApp } from "../../src/app.ts";
import { lerEnv } from "../../src/env.ts";
import { createDatabaseAccess, type OrgTransaction } from "../../src/platform/db/with-org.ts";
import { migrateDatabase, provisionDatabase } from "../../src/platform/db/setup.ts";
import { createEntry, publishEntry, submitEntry } from "../../src/modules/site/site-content.ts";
import { verifyAuditChain } from "../../src/modules/audit/index.ts";
import { decodeSigaLoad } from "../../src/modules/transparency/importers/siga-load.ts";
import { publicPublication } from "../../src/modules/transparency/model.ts";
import { publishSiga } from "../../src/modules/transparency/publication.ts";
import {
  transparencyLoads,
  transparencyPublications,
} from "../../src/platform/db/schema/transparency.ts";
import { auditEvents } from "../../src/platform/db/schema/audit.ts";
import { siteAssets, siteEntries, siteVersions } from "../../src/platform/db/schema/site.ts";
import { orgModules } from "../../src/platform/db/schema/orgs.ts";
import { RevalidationQueue } from "../../src/platform/queue/revalidation.ts";
import { queueName, queueSchema } from "../../src/platform/queue/schema.ts";

const password = "local-fixture-only-16";
const schemaTables = {
  global: ["login_attempts", "memberships", "org_domains", "orgs", "sessions", "users"],
  scoped: [
    "audit_events",
    "gazette_acts",
    "gazette_editions",
    "gazette_releases",
    "membership_invite",
    "ombudsman_requests",
    "org_appearance",
    "org_holidays",
    "org_modules",
    "pncp_processes",
    "protocol_movements",
    "protocol_requests",
    "radar_alerts",
    "radar_evidence",
    "radar_expiries",
    "radar_reports",
    "site_assets",
    "site_entries",
    "site_versions",
    "sic_requests",
    "transparency_loads",
    "transparency_publications",
  ],
} as const;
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
      AND (t.table_schema <> 'portal_queue' OR EXISTS (
        SELECT 1 FROM information_schema.columns c
        WHERE c.table_schema = t.table_schema AND c.table_name = t.table_name
          AND c.column_name = 'org_id'
      ))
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

  it("D2 do e-SIC: protocolo privado, prazo, prorrogação, recurso, relatório e isolamento", async () => {
    const { rows: organizations } = await owner!.query<{ id: string; slug: string }>(
      "INSERT INTO portal.orgs (slug, name) VALUES ('sic-a', 'SIC A'), ('sic-b', 'SIC B') RETURNING id, slug",
    );
    const orgA = organizations.find(({ slug }) => slug === "sic-a")!.id;
    const orgB = organizations.find(({ slug }) => slug === "sic-b")!.id;
    for (const { id, slug } of organizations) {
      await owner!.query("INSERT INTO portal.org_domains (host, org_id) VALUES ($1, $2)", [
        slug + ".localhost",
        id,
      ]);
      await app!.withOrg(id, (tx) => tx.insert(orgModules).values({ orgId: id, module: "esic" }));
    }
    await admin!.query("INSERT INTO portal.org_holidays (org_id, day) VALUES ($1, '2026-12-28')", [
      orgA,
    ]);
    const emails = [
      "sic-operador@example.test",
      "sic-recurso@example.test",
      "sic-editor@example.test",
    ];
    const secret = await hash(password);
    for (const [i, email] of emails.entries()) {
      const { rows } = await owner!.query<{ id: string }>(
        "INSERT INTO portal.users (email, password_hash) VALUES ($1, $2) RETURNING id",
        [email, secret],
      );
      for (const org of [orgA, orgB]) {
        await owner!.query(
          "INSERT INTO portal.memberships (user_id, org_id, role) VALUES ($1,$2,$3)",
          [rows[0]!.id, org, i === 2 ? "editor" : "sic"],
        );
      }
    }
    const origin = "http://127.0.0.1:5173";
    const web = await criarApp(
      lerEnv({
        DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app"),
        ADMIN_ORIGIN: origin,
      }),
    );
    await web.init();
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-05T15:00:00Z"));
    const sicA = "/api/public/sic/sic-a.localhost";
    const sicB = "/api/public/sic/sic-b.localhost";
    const adminUrl = "/api/admin/sic";
    const login = async (email: string, orgId: string) => {
      const result = await web.inject({
        method: "POST",
        url: "/api/admin/session/login",
        headers: { origin },
        payload: { email, password },
      });
      expect(result.statusCode).toBe(200);
      const cookie = String(result.headers["set-cookie"]).split(";")[0]!;
      const choice = await web.inject({
        method: "POST",
        url: "/api/admin/session/org",
        headers: { origin, cookie },
        payload: { orgId },
      });
      expect(choice.statusCode).toBe(200);
      return { origin, cookie };
    };
    try {
      const body = {
        name: "Solicitante fictício",
        email: "ficticio@example.test",
        description: "Gostaria de consultar o horário de atendimento da unidade.",
        channel: "system",
      };
      const create = await web.inject({ method: "POST", url: sicA, payload: body });
      expect(create.statusCode).toBe(201);
      const receipt = sicReceiptSchema.parse(create.json());
      const headers = { "x-sic-token": receipt.token };
      const track = (url: string, token = headers) =>
        web.inject({ method: "GET", url: url + "/tracking", headers: token });
      const tracked = await track(sicA);
      expect(sicPublicSchema.parse(tracked.json())).toMatchObject({
        protocol: receipt.protocol,
        deadline: "2026-12-29",
        status: "open",
      });
      expect(tracked.headers["cache-control"]).toBe("no-store");
      expect(tracked.json()).not.toHaveProperty("email");
      expect(tracked.json()).not.toHaveProperty("description");
      expect((await track(sicB)).statusCode).toBe(404);
      expect((await track(sicA, { "x-sic-token": "a".repeat(43) })).statusCode).toBe(404);
      expect(
        (
          await web.inject({
            method: "POST",
            url: sicA,
            payload: { ...body, document: "fictício" },
          })
        ).statusCode,
      ).toBe(400);

      const operator = await login(emails[0]!, orgA);
      const reviewer = await login(emails[1]!, orgA);
      const editor = await login(emails[2]!, orgA);
      const otherOrg = await login(emails[0]!, orgB);
      expect((await web.inject({ method: "GET", url: adminUrl, headers: editor })).statusCode).toBe(
        403,
      );
      const list = sicListSchema.parse(
        (await web.inject({ method: "GET", url: adminUrl, headers: operator })).json(),
      );
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({ protocol: receipt.protocol, daysLeft: 24 });
      expect(
        sicListSchema.parse(
          (await web.inject({ method: "GET", url: adminUrl, headers: otherOrg })).json(),
        ),
      ).toEqual([]);
      const url = adminUrl + "/" + list[0]!.id;
      expect((await web.inject({ method: "GET", url, headers: otherOrg })).statusCode).toBe(404);

      const act = (payload: Record<string, unknown>, headers = operator) =>
        web.inject({ method: "POST", url, headers, payload });
      const extended = await act({
        action: "extend",
        text: "É necessário consolidar arquivos de setores distintos.",
      });
      expect(extended.statusCode).toBe(201);
      expect(sicDetailSchema.parse(extended.json())).toMatchObject({
        deadline: "2027-01-04",
        extended: true,
      });
      expect(
        (await act({ action: "extend", text: "Uma segunda prorrogação é recusada." })).statusCode,
      ).toBe(409);
      expect(
        (
          await act({
            action: "answer",
            outcome: "denied",
            text: "O setor precisa reavaliar a disponibilidade.",
          })
        ).statusCode,
      ).toBe(201);
      expect((await act({ action: "close" })).statusCode).toBe(201);
      const denied = sicPublicSchema.parse((await track(sicA)).json());
      expect(denied.history.at(-2)).toMatchObject({
        kind: "answer",
        text: "O setor precisa reavaliar a disponibilidade.",
      });
      expect(denied).toMatchObject({ canAppeal: true, appealUntil: "2026-12-15" });
      const reportUrl = adminUrl + "/report?year=2026";
      const report = async () =>
        sicReportSchema.parse(
          (await web.inject({ method: "GET", url: reportUrl, headers: operator })).json(),
        );
      expect(await report()).toMatchObject({
        requests: 1,
        granted: 0,
        denied: 1,
        denialReasons: [{ count: 1, reason: "O setor precisa reavaliar a disponibilidade." }],
      });
      const appeal = await web.inject({
        method: "POST",
        url: sicA + "/appeal",
        headers,
        payload: { text: "Solicito revisão da negativa, pois o horário é público." },
      });
      expect(appeal.statusCode).toBe(201);
      expect(sicPublicSchema.parse(appeal.json())).toMatchObject({
        status: "appeal",
        appealDeadline: "2026-12-10",
      });
      const decision = {
        action: "decide",
        outcome: "granted",
        text: "A unidade atende em dias úteis das 8h às 14h.",
      };
      expect((await act(decision)).statusCode).toBe(403);
      expect((await act(decision, reviewer)).statusCode).toBe(201);
      expect(sicPublicSchema.parse((await track(sicA)).json())).toMatchObject({
        status: "closed",
        outcome: "granted",
        canAppeal: false,
      });
      expect(await report()).toMatchObject({ requests: 1, granted: 1, denied: 0, pending: 0 });
    } finally {
      clock.mockRestore();
      await web.close();
    }
  });

  it("ordena as notícias da home pela data editorial sem perder a data de migração", async () => {
    const { rows } = await owner!.query<{ id: string }>(
      "INSERT INTO portal.orgs (slug, name) VALUES ('acervo-fixture', 'Acervo fictício') RETURNING id",
    );
    const orgId = rows[0]!.id;
    await owner!.query(
      "INSERT INTO portal.org_domains (host, org_id) VALUES ('acervo.localhost', $1)",
      [orgId],
    );
    const payload = {
      kind: "news" as const,
      title: "Notícia fictícia",
      body: { type: "doc" as const, content: [{ type: "paragraph" as const }] },
    };
    await app!.withOrg(orgId, (tx) =>
      tx.insert(siteEntries).values([
        {
          orgId,
          slug: "nativa",
          kind: "news",
          draft: payload,
          published: payload,
          state: "published",
          publishedAt: new Date("2026-09-01T12:00:00Z"),
        },
        {
          orgId,
          slug: "migrada",
          kind: "news",
          draft: payload,
          published: payload,
          state: "published",
          publishedAt: new Date("2026-10-01T12:00:00Z"),
          originalPublishedAt: new Date("2024-09-01T12:00:00Z"),
        },
      ]),
    );
    const web = await criarApp(
      lerEnv({ DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app") }),
    );
    await web.init();
    try {
      const response = await web.inject({
        method: "GET",
        url: "/api/public/site/acervo.localhost/news",
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual([
        expect.objectContaining({ slug: "nativa", originalPublishedAt: null }),
        expect.objectContaining({
          slug: "migrada",
          originalPublishedAt: "2024-09-01T12:00:00.000Z",
          publishedAt: "2026-10-01T12:00:00.000Z",
        }),
      ]);
    } finally {
      await web.close();
    }
  });

  it("D3: prorroga a manifestação, responde, conta por tipo e isola o órgão", async () => {
    const { rows: organizations } = await owner!.query<{ id: string; slug: string }>(
      "INSERT INTO portal.orgs (slug, name) VALUES ('ouv-a', 'Ouvidoria A'), ('ouv-b', 'Ouvidoria B') RETURNING id, slug",
    );
    for (const { id, slug } of organizations) {
      await owner!.query("INSERT INTO portal.org_domains (host, org_id) VALUES ($1, $2)", [
        slug + ".localhost",
        id,
      ]);
      await app!.withOrg(id, (tx) =>
        tx.insert(orgModules).values({ orgId: id, module: "ouvidoria" }),
      );
    }
    const orgA = organizations.find((row) => row.slug === "ouv-a")!.id;
    const orgB = organizations.find((row) => row.slug === "ouv-b")!.id;
    await admin!.query("INSERT INTO portal.org_holidays (org_id, day) VALUES ($1, '2026-12-28')", [
      orgA,
    ]);
    const email = "ouvidor@example.test";
    const secret = await hash(password);
    const { rows } = await owner!.query<{ id: string }>(
      "INSERT INTO portal.users (email, password_hash) VALUES ($1, $2) RETURNING id",
      [email, secret],
    );
    for (const id of [orgA, orgB]) {
      await owner!.query("INSERT INTO portal.memberships VALUES ($1, $2, 'ouvidor')", [
        rows[0]!.id,
        id,
      ]);
    }
    const origin = "http://127.0.0.1:5173";
    const web = await criarApp(
      lerEnv({
        DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app"),
        ADMIN_ORIGIN: origin,
      }),
    );
    await web.init();
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-11-25T15:00:00Z"));
    const pub = "/api/public/ombudsman/ouv-a.localhost";
    const adminUrl = "/api/admin/ombudsman";
    try {
      const body = {
        kind: "report",
        email: "cidadao@example.test",
        description: "Relato fictício para a análise da unidade municipal.",
        channel: "system",
      };
      const create = await web.inject({ method: "POST", url: pub, payload: body });
      expect(create.statusCode).toBe(201);
      const { protocol, token } = attendanceReceiptSchema.parse(create.json());
      expect(protocol).toMatch(/^OUV-2026-/);
      expect(
        (await web.inject({ method: "POST", url: pub, payload: { ...body, kind: "suggestion" } }))
          .statusCode,
      ).toBe(400);
      expect(
        (
          await web.inject({
            method: "POST",
            url: pub,
            payload: { ...body, kind: "suggestion", name: "Pessoa fictícia" },
          })
        ).statusCode,
      ).toBe(201);
      const headers = { "x-attendance-token": token };
      const track = (base = pub) => web.inject({ method: "GET", url: base + "/tracking", headers });
      const tracking = (await track()).json();
      expect(manifestationPublicSchema.parse(tracking)).toMatchObject({
        protocol,
        kind: "report",
        deadline: "2026-12-29",
        status: "open",
      });
      expect(tracking).not.toHaveProperty("email");
      expect(tracking).not.toHaveProperty("name");
      expect((await track("/api/public/ombudsman/ouv-b.localhost")).statusCode).toBe(404);

      const logged = await web.inject({
        method: "POST",
        url: "/api/admin/session/login",
        headers: { origin },
        payload: { email, password },
      });
      expect(logged.statusCode).toBe(200);
      const cookie = String(logged.headers["set-cookie"]).split(";")[0]!;
      const authenticated = { origin, cookie };
      const select = async (orgId: string) => {
        expect(
          (
            await web.inject({
              method: "POST",
              url: "/api/admin/session/org",
              headers: authenticated,
              payload: { orgId },
            })
          ).statusCode,
        ).toBe(200);
      };
      await select(orgA);
      const list = async () =>
        manifestationListSchema.parse(
          (await web.inject({ method: "GET", url: adminUrl, headers: authenticated })).json(),
        );
      const item = (await list()).find((item) => item.protocol === protocol)!;
      expect(item).toMatchObject({ daysLeft: 34, status: "open" });
      const url = adminUrl + "/" + item.id;
      const update = (action: string, text?: string) =>
        web.inject({
          method: "POST",
          url,
          headers: authenticated,
          payload: { action, ...(text ? { text } : {}) },
        });
      expect(
        manifestationDetailSchema.parse(
          (await web.inject({ method: "GET", url, headers: authenticated })).json(),
        ).name,
      ).toBeNull();
      await select(orgB);
      expect(await list()).toEqual([]);
      expect((await update("extend", "Uma justificativa de outro órgão.")).statusCode).toBe(404);
      await select(orgA);
      expect((await update("close")).statusCode).toBe(409);
      const extended = await update(
        "extend",
        "A equipe precisa conferir os registros da demonstração.",
      );
      expect(extended.statusCode).toBe(201);
      expect(manifestationDetailSchema.parse(extended.json())).toMatchObject({
        extended: true,
        deadline: "2027-01-25",
      });
      expect((await update("extend", "A segunda prorrogação não é permitida.")).statusCode).toBe(
        409,
      );
      clock.mockReturnValue(Date.parse("2027-01-04T15:00:00Z"));
      expect(
        (await update("answer", "A Ouvidoria respondeu ao relato de demonstração.")).statusCode,
      ).toBe(201);
      expect((await update("close")).statusCode).toBe(201);
      expect(manifestationPublicSchema.parse((await track()).json())).toMatchObject({
        status: "closed",
        history: expect.arrayContaining([
          expect.objectContaining({
            kind: "answer",
            text: "A Ouvidoria respondeu ao relato de demonstração.",
          }),
        ]),
      });
      const report = await web.inject({
        method: "GET",
        url: adminUrl + "/report",
        headers: authenticated,
      });
      expect(manifestationReportSchema.parse(report.json())).toMatchObject({
        received: 2,
        answered: 1,
        averageDays: 40,
        byKind: expect.arrayContaining([
          { kind: "report", received: 1, answered: 1 },
          { kind: "suggestion", received: 1, answered: 0 },
        ]),
      });
    } finally {
      clock.mockRestore();
      await web.close();
    }
  });

  it("D4: fecha edições imutáveis com PDF, errata, sequência e isolamento", async () => {
    const storage = await mkdtemp(join(tmpdir(), "portal-d4-"));
    const { rows: orgs } = await owner!.query<{ id: string; slug: string }>(
      "insert into portal.orgs (slug, name) values ('d4-a','Diário fictício A'),('d4-b','Diário fictício B') returning id, slug",
    );
    for (const org of orgs) {
      await owner!.query("insert into portal.org_domains values ($1,$2)", [
        org.slug + ".localhost",
        org.id,
      ]);
      await app!.withOrg(org.id, (tx) =>
        tx.insert(orgModules).values({ orgId: org.id, module: "diario-oficial" }),
      );
    }
    const [orgA, orgB] = orgs;
    const email = "diario-fixture@example.test";
    const { rows } = await owner!.query<{ id: string }>(
      "insert into portal.users (email,password_hash) values ($1,$2) returning id",
      [email, await hash(password)],
    );
    for (const { id } of orgs)
      await owner!.query("insert into portal.memberships values ($1,$2,'admin')", [
        rows[0]!.id,
        id,
      ]);
    const origin = "http://127.0.0.1:5173";
    const web = await criarApp(
      lerEnv({
        DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app"),
        ADMIN_ORIGIN: origin,
        API_STORAGE_DIR: storage,
        GAZETTE_DEMO: "1",
      }),
    );
    await web.init();
    try {
      const login = await web.inject({
        method: "POST",
        url: "/api/admin/session/login",
        headers: { origin },
        payload: { email, password },
      });
      expect(login.statusCode).toBe(200);
      const headers = { origin, cookie: String(login.headers["set-cookie"]).split(";")[0]! };
      async function post(path: string, payload?: Record<string, unknown>) {
        return web.inject({
          method: "POST",
          url: "/api/admin/" + path,
          headers,
          ...(payload ? { payload } : {}),
        });
      }
      async function select(orgId: string) {
        expect((await post("session/org", { orgId })).statusCode).toBe(200);
      }
      async function act(title: string, kind = "ordinance", correctionOf: string | null = null) {
        const result = await post("gazette/acts", {
          title,
          kind,
          correctionOf,
          department: "Gabinete fictício",
          body: "Texto de teste com a expressão feira-livre.",
        });
        expect(result.statusCode, result.body).toBe(201);
        const { id } = gazetteReceiptSchema.parse(result.json());
        for (const [action, revision] of [
          ["submit", 1],
          ["approve", 2],
        ] as const) {
          const transition = await post("gazette/acts/" + id + "/action", { action, revision });
          expect(transition.statusCode, transition.body).toBe(201);
        }
        return id;
      }
      const read = (org: typeof orgA, suffix = "") =>
        web.inject({
          method: "GET",
          url: "/api/public/gazette/" + org!.slug + ".localhost" + suffix,
        });
      async function preview(actIds: string[], number: number) {
        const result = await post("gazette/preview", { actIds });
        expect(result.statusCode, result.body).toBe(200);
        const data = gazettePreviewSchema.parse(result.json());
        expect(data.edition.number).toBe(number);
        expect(data.edition.acts.map((entry) => entry.id)).toEqual(actIds);
        return { data, payload: { actIds, confirm: true, previewHash: data.previewHash } };
      }
      async function visible(org: typeof orgA, suffix: string) {
        return vi.waitFor(
          async () => {
            const response = await read(org, suffix);
            expect(response.statusCode, response.body).toBe(200);
            return gazetteVerificationSchema.parse(response.json());
          },
          { timeout: 20000, interval: 200 },
        );
      }
      await select(orgA!.id);
      const acts = [];
      for (const title of ["Portaria da feira", "Portaria do gabinete", "Portaria da secretaria"])
        acts.push(await act(title));
      const original = await preview(acts, 1);
      const year = original.data.edition.year;
      const base = "/edition/" + year + "/";
      expect(
        (await post("gazette/publish", { ...original.payload, confirm: false })).statusCode,
      ).toBe(400);
      expect(
        (await post("gazette/publish", { ...original.payload, previewHash: "f".repeat(64) }))
          .statusCode,
      ).toBe(409);
      const concurrent = await Promise.all([
        post("gazette/publish", original.payload),
        post("gazette/publish", original.payload),
      ]);
      expect(concurrent.map((item) => item.statusCode).sort()).toEqual([202, 409]);
      const first = await visible(orgA, base + "1");
      expect(first.intact).toBe(true);
      const pdf = await read(orgA, base + "1/pdf");
      expect(pdf.statusCode).toBe(200);
      expect(pdf.rawPayload.subarray(0, 5).toString()).toBe("%PDF-");
      expect(createHash("sha256").update(pdf.rawPayload).digest("hex")).toBe(first.edition.hash);
      expect((await visible(orgA, base + "1?hash=" + first.edition.hash)).matches).toBe(true);
      expect((await visible(orgA, base + "1?hash=" + "0".repeat(64))).matches).toBe(false);
      const items = await web.inject({ method: "GET", url: "/api/admin/radar", headers });
      expect(
        radarDashboardSchema
          .parse(items.json())
          .current.items.filter(
            (item) => item.id === "diario-atualidade" || item.id === "diario-acervo",
          )
          .map((item) => item.status),
      ).toEqual(["passed", "passed"]);
      await expect(
        admin!.query("update portal.gazette_editions set hash=$1 where id=$2", [
          "0".repeat(64),
          first.edition.id,
        ]),
      ).rejects.toThrow(/imutáveis/);
      await expect(
        admin!.query("delete from portal.gazette_releases where id=$1", [first.edition.id]),
      ).rejects.toThrow(/imutáveis/);
      await expect(
        admin!.query("update portal.gazette_acts set body='editado' where id=$1", [acts[0]]),
      ).rejects.toThrow(/imutável/);
      await expect(
        rawApp!.query("delete from portal.gazette_editions where id=$1", [first.edition.id]),
      ).rejects.toThrow(/permission denied/);
      const correction = await act("Errata da feira", "errata", first.edition.id);
      const errata = await preview([correction], 2);
      expect((await post("gazette/publish", errata.payload)).statusCode).toBe(202);
      const second = await visible(orgA, base + "2");
      expect(second.edition.originals.map((ref) => ref.id)).toEqual([first.edition.id]);
      const again = await visible(orgA, base + "1");
      expect(again.edition.erratas.map((ref) => ref.id)).toEqual([second.edition.id]);
      expect((await read(orgA, base + "1/pdf")).rawPayload.equals(pdf.rawPayload)).toBe(true);
      const filter = "?date=" + first.edition.date + "&number=1&kind=ordinance&query=feira-livre";
      const archive = gazetteArchiveSchema.parse((await read(orgA, filter)).json());
      expect(archive.latest?.number).toBe(2);
      expect(archive.editions.map((edition) => edition.number)).toEqual([1]);
      expect(await app!.withOrg(orgA!.id, verifyAuditChain)).toBe(true);
      await select(orgB!.id);
      expect((await read(orgB, base + "1")).statusCode).toBe(404);
      expect(
        gazetteAdminSchema.parse(
          (await web.inject({ method: "GET", url: "/api/admin/gazette", headers })).json(),
        ).acts,
      ).toEqual([]);
      expect(
        (
          await post("gazette/acts", {
            title: "Errata cruzada",
            kind: "errata",
            correctionOf: first.edition.id,
            department: "Gabinete",
            body: "Texto fictício",
          })
        ).statusCode,
      ).toBe(404);
      const independent = await preview([await act("Portaria de outro órgão")], 1);
      expect((await post("gazette/publish", independent.payload)).statusCode).toBe(202);
      const own = await visible(orgB, base + "1");
      expect(own.edition.acts[0]?.title).toBe("Portaria de outro órgão");
      expect(own.edition.id).not.toBe(first.edition.id);
    } finally {
      await web.close();
      await rm(storage, { recursive: true, force: true });
    }
  }, 90000);

  it("D5: valida e simula o pacote na fila, publica o acervo e isola os órgãos", async () => {
    const { rows: tenants } = await owner!.query<{ id: string; slug: string }>(
      "insert into portal.orgs (slug,name) values ('d5-a','Licitações A'),('d5-b','Licitações B') returning id,slug",
    );
    const [orgA, orgB] = tenants;
    for (const org of tenants) {
      await owner!.query("insert into portal.org_domains values ($1,$2)", [
        org.slug + ".localhost",
        org.id,
      ]);
      await app!.withOrg(org.id, (tx) =>
        tx.insert(orgModules).values({ orgId: org.id, module: "licitacoes-e-contratos" }),
      );
    }
    const { rows: accounts } = await owner!.query<{ id: string; email: string }>(
      "insert into portal.users (email,password_hash) values ('d5-admin@example.test',$1),('d5-editor@example.test',$1) returning id,email",
      [await hash(password)],
    );
    for (const account of accounts) {
      for (const org of tenants) {
        await owner!.query("insert into portal.memberships values ($1,$2,$3)", [
          account.id,
          org.id,
          account.email.includes("admin") ? "admin" : "editor",
        ]);
      }
    }
    const origin = "http://127.0.0.1:5173";
    const web = await criarApp(
      lerEnv({
        DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app"),
        ADMIN_ORIGIN: origin,
        PNCP_DEMO: "1",
      }),
    );
    await web.init();
    try {
      const login = async (email: string) => {
        const result = await web.inject({
          method: "POST",
          url: "/api/admin/session/login",
          headers: { origin },
          payload: { email, password },
        });
        expect(result.statusCode, result.body).toBe(200);
        return { origin, cookie: String(result.headers["set-cookie"]).split(";")[0]! };
      };
      const adminHeaders = await login("d5-admin@example.test");
      const editorHeaders = await login("d5-editor@example.test");
      const run = (
        method: "GET" | "POST" | "PATCH",
        path: string,
        payload?: Record<string, unknown>,
        headers = adminHeaders,
      ) =>
        web.inject({ method, url: "/api/admin/" + path, headers, ...(payload ? { payload } : {}) });
      expect((await run("POST", "session/org", { orgId: orgA!.id })).statusCode).toBe(200);
      expect(
        (await run("POST", "session/org", { orgId: orgA!.id }, editorHeaders)).statusCode,
      ).toBe(200);
      const date = (plus: number) =>
        new Date(Date.now() + 86400000 * plus).toISOString().slice(0, 10);
      const blob = {
        name: "demonstracao.pdf",
        data: Buffer.from("%PDF-1.7\n%%EOF").toString("base64"),
      };
      const input = {
        cnpj: "DEMODEMODEMO56",
        buyingUnit: "1010",
        number: "D5-01",
        year: Number(date(0).slice(0, 4)),
        process: "01/D5",
        subject: "Aquisição fictícia de papel reciclado",
        opening: date(3) + "T08:00:00",
        closing: date(18) + "T12:00:00",
        modality: "dispensa",
        sourceId: null,
        notice: blob,
        items: [
          {
            type: "M",
            description: "Papel reciclado",
            quantity: "2.5",
            unit: "Pacote",
            estimate: "40.1259",
            judgment: 1,
          },
        ],
      };
      const create = await run("POST", "pncp", input, editorHeaders);
      expect(create.statusCode, create.body).toBe(201);
      const draft = pncpRecordSchema.parse(create.json());
      const resource = "pncp/" + draft.id;
      const verify = async (revision: number) => {
        const result = await run("POST", resource + "/validate", { revision }, editorHeaders);
        expect(result.statusCode, result.body).toBe(200);
        return pncpRecordSchema.parse(result.json());
      };
      const missing = await verify(draft.revision);
      expect(missing.status).toBe("draft");
      expect(missing.issues.map((issue) => issue.field)).toContain("reference");
      expect(
        (
          await run("POST", resource + "/queue", {
            revision: missing.revision,
            packageHash: "0".repeat(64),
          })
        ).statusCode,
      ).toBe(409);
      const update = await run(
        "PATCH",
        resource,
        { revision: missing.revision, process: { ...input, reference: blob } },
        editorHeaders,
      );
      expect(update.statusCode, update.body).toBe(200);
      const ready = await verify(pncpRecordSchema.parse(update.json()).revision);
      expect(ready.status).toBe("validated");
      expect(ready.package?.compra).toMatchObject({ amparoLegalId: 19, modalidadeId: 8 });
      const body = { revision: ready.revision, packageHash: ready.packageHash };
      expect((await run("POST", resource + "/queue", body, editorHeaders)).statusCode).toBe(403);
      expect(
        (await run("POST", resource + "/queue", { ...body, packageHash: "f".repeat(64) }))
          .statusCode,
      ).toBe(409);
      const concurrent = await Promise.all([
        run("POST", resource + "/queue", body),
        run("POST", resource + "/queue", body),
      ]);
      expect(concurrent.map((result) => result.statusCode).sort()).toEqual([202, 409]);
      const getPublic = (slug: string, tail = "") =>
        web.inject({ method: "GET", url: "/api/public/pncp/" + slug + ".localhost" + tail });
      const before = await vi.waitFor(
        async () => {
          const listing = pncpPublicSchema.parse(
            (
              await getPublic(orgA!.slug, "?modality=dispensa&status=upcoming&query=aquisicao")
            ).json(),
          );
          expect(listing.processes).toHaveLength(1);
          return listing.processes[0]!;
        },
        { timeout: 15000, interval: 200 },
      );
      expect(before.receipt.code).toMatch(/^SIM-PNCP-/);
      expect(before.receipt.packageHash).toBe(ready.packageHash);
      expect(before.items[0]?.valorTotal).toBe(100.3148);
      const notice = await getPublic(orgA!.slug, "/" + draft.id + "/notice");
      expect(notice.statusCode, notice.body).toBe(200);
      expect(notice.rawPayload).toEqual(Buffer.from(blob.data, "base64"));
      expect((await getPublic(orgA!.slug, "/export/csv?query=aquisicao")).body).toContain(
        before.receipt.code,
      );
      expect(
        (await getPublic(orgA!.slug, "/export/json?query=sem-resultado")).json().processes,
      ).toEqual([]);
      const dashboard = radarDashboardSchema.parse((await run("GET", "radar")).json());
      expect(dashboard.current.items.find((item) => item.id === "licitacoes-prazos")?.status).toBe(
        "passed",
      );
      expect(
        dashboard.current.items.find((item) => item.id === "licitacoes-documentos")?.status,
      ).toBe("passed");
      expect(dashboard.current.items.find((item) => item.id === "licitacoes-pncp")?.status).toBe(
        "missing",
      );
      expect(await app!.withOrg(orgA!.id, verifyAuditChain)).toBe(true);
      expect((await run("POST", "session/org", { orgId: orgB!.id })).statusCode).toBe(200);
      expect(pncpAdminSchema.parse((await run("GET", "pncp")).json()).processes).toEqual([]);
      expect(pncpPublicSchema.parse((await getPublic(orgB!.slug)).json()).processes).toEqual([]);
      expect((await getPublic(orgB!.slug, "/" + draft.id + "/notice")).statusCode).toBe(404);
      expect((await run("POST", resource + "/queue", body)).statusCode).toBe(404);
    } finally {
      await web.close();
    }
  }, 45000);

  it("D7: protocola anexos, tramita, complementa e conclui com isolamento e auditoria", async () => {
    const { rows: tenants } = await owner!.query<{ id: string; slug: string }>(
      "insert into portal.orgs (slug,name) values ('d7-a','Protocolo A'),('d7-b','Protocolo B') returning id,slug",
    );
    const [orgA, orgB] = tenants;
    for (const org of tenants) {
      await owner!.query("insert into portal.org_domains values ($1,$2)", [
        org.slug + ".localhost",
        org.id,
      ]);
      await app!.withOrg(org.id, (tx) =>
        tx.insert(orgModules).values({ orgId: org.id, module: "protocolo" }),
      );
    }
    const { rows: accounts } = await owner!.query<{ id: string; email: string }>(
      "insert into portal.users (email,password_hash) values ('d7-protocolo@example.test',$1),('d7-editor@example.test',$1) returning id,email",
      [await hash(password)],
    );
    const operator = accounts.find((account) => account.email.includes("protocolo"))!;
    const editor = accounts.find((account) => account.email.includes("editor"))!;
    for (const org of tenants) {
      await owner!.query(
        "insert into portal.memberships values ($1,$2,'protocolo'),($3,$2,'editor')",
        [operator.id, org.id, editor.id],
      );
    }
    await app!.withOrg(orgA!.id, async (tx) => {
      const author = {
        orgId: orgA!.id,
        userId: editor.id,
        ip: "127.0.0.1",
        role: "editor" as const,
      };
      const reviewer = { ...author, userId: operator.id, role: "publicador" as const };
      const service = {
        kind: "service",
        title: "Certidão negativa municipal",
        requirements: "Dados fictícios",
        steps: "Protocolar e aguardar análise",
        deadline: "Prazo de referência",
        channel: "Portal",
        cost: "Gratuito",
      } as const;
      const unit = {
        kind: "org-unit",
        title: "Administração",
        responsible: "Equipe fictícia",
        address: "Balcão fictício",
        hours: "Horário comercial",
        contact: "Atendimento no portal",
      } as const;
      for (const [slug, payload] of [
        ["administracao", unit],
        ["financas", { ...unit, title: "Finanças" }],
        ["certidao-negativa", service],
      ] as const) {
        const item = await createEntry(tx, author, { slug, payload });
        const review = await submitEntry(tx, author, item.id, item.revision);
        await publishEntry(tx, reviewer, item.id, review.revision);
      }
    });
    const origin = "http://127.0.0.1:5173";
    const web = await criarApp(
      lerEnv({
        DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app"),
        ADMIN_ORIGIN: origin,
      }),
    );
    await web.init();
    try {
      const publicCall = (
        method: "GET" | "POST",
        tenant: string,
        suffix: string,
        token?: string,
        payload?: Record<string, unknown>,
      ) =>
        web.inject({
          url: "/api/public/protocol/" + tenant + ".localhost" + suffix,
          method,
          ...(token ? { headers: { "x-attendance-token": token } } : {}),
          ...(payload ? { payload } : {}),
        });
      expect(
        protocolCatalogSchema
          .parse((await publicCall("GET", orgA!.slug, "/catalog")).json())
          .map((item) => item.slug),
      ).toEqual(["certidao-negativa"]);
      const pdf = {
        name: "resposta.pdf",
        mediaType: "application/pdf",
        data: Buffer.from("%PDF-1.7\n%%EOF").toString("base64"),
      };
      const png = {
        name: "pedido.png",
        mediaType: "image/png",
        data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p1sAAAAASUVORK5CYII=",
      };
      const input = {
        service: "certidao-negativa",
        name: "Cidadã fictícia",
        email: "d7-cidada@example.test",
        message: "Gostaria de uma certidão de demonstração.",
        files: [png],
      };
      expect(
        (
          await publicCall("POST", orgA!.slug, "", undefined, {
            ...input,
            files: [{ ...png, data: Buffer.from("invalido").toString("base64") }],
          })
        ).statusCode,
      ).toBe(400);
      const opened = await publicCall("POST", orgA!.slug, "", undefined, input);
      expect(opened.statusCode, opened.body).toBe(201);
      const { token, protocol } = attendanceReceiptSchema.parse(opened.json());
      expect((await publicCall("GET", orgB!.slug, "/tracking", token)).statusCode).toBe(404);
      const initialResponse = await publicCall("GET", orgA!.slug, "/tracking", token);
      const initial = protocolTrackingSchema.parse(initialResponse.json());
      expect(initial).toMatchObject({ protocol, sector: "Administração", status: "open" });
      for (const secret of [token, input.name, input.email, png.data])
        expect(initialResponse.body).not.toContain(secret);
      expect(initial.history[0]?.files[0]?.name).toBe("pedido.png");
      const initialFile = await publicCall(
        "GET",
        orgA!.slug,
        "/tracking/" + initial.history[0]!.id + "/0",
        token,
      );
      expect(initialFile.rawPayload).toEqual(Buffer.from(png.data, "base64"));

      const login = await web.inject({
        method: "POST",
        url: "/api/admin/session/login",
        headers: { origin },
        payload: { email: operator.email, password },
      });
      expect(login.statusCode).toBe(200);
      const headers = { origin, cookie: String(login.headers["set-cookie"]).split(";")[0]! };
      const adminCall = (method: "GET" | "POST", path: string, payload?: Record<string, unknown>) =>
        web.inject({ method, url: "/api/admin/" + path, headers, ...(payload ? { payload } : {}) });
      expect((await adminCall("POST", "session/org", { orgId: orgA!.id })).statusCode).toBe(200);
      const inbox = protocolInboxSchema.parse((await adminCall("GET", "protocol")).json());
      const row = inbox.requests.find((item) => item.protocol === protocol)!;
      const finance = inbox.sectors.find((item) => item.title === "Finanças")!;
      const path = "protocol/" + row.id + "/actions";
      const forward = {
        revision: row.revision,
        action: "forward",
        destination: finance.id,
        message: "Encaminhado para análise de Finanças.",
        files: [],
      };
      const concurrent = await Promise.all([
        adminCall("POST", path, forward),
        adminCall("POST", path, forward),
      ]);
      expect(concurrent.map((response) => response.statusCode).sort()).toEqual([200, 409]);
      const request = await adminCall("POST", path, {
        revision: 2,
        action: "request",
        message: "Anexe comprovante fictício.",
        files: [],
      });
      expect(request.statusCode, request.body).toBe(200);
      expect(
        (
          await publicCall("POST", orgA!.slug, "/tracking", token, {
            revision: 2,
            message: "Comprovante fictício.",
            files: [],
          })
        ).statusCode,
      ).toBe(409);
      expect(
        (
          await publicCall("POST", orgA!.slug, "/tracking", token, {
            revision: 3,
            message: "Comprovante fictício.",
            files: [png],
          })
        ).statusCode,
      ).toBe(200);
      const grant = await adminCall("POST", path, {
        revision: 4,
        action: "grant",
        message: "Requerimento deferido na demonstração.",
        files: [pdf],
      });
      expect(grant.statusCode, grant.body).toBe(200);
      const final = protocolTrackingSchema.parse(
        (await publicCall("GET", orgA!.slug, "/tracking", token)).json(),
      );
      expect(final).toMatchObject({ status: "granted", revision: 5, sector: "Finanças" });
      expect(final.history.map((event) => event.kind)).toEqual([
        "opened",
        "forward",
        "request",
        "complement",
        "grant",
      ]);
      const attachment = "/tracking/" + final.history[4]!.id + "/0";
      expect((await publicCall("GET", orgA!.slug, attachment, token)).rawPayload).toEqual(
        Buffer.from(pdf.data, "base64"),
      );
      expect((await publicCall("GET", orgB!.slug, attachment, token)).statusCode).toBe(404);
      expect(await app!.withOrg(orgA!.id, verifyAuditChain)).toBe(true);
      await expect(
        rawApp!.query("delete from portal.protocol_movements where id=$1", [final.history[4]!.id]),
      ).rejects.toThrow(/permission denied/);
      expect((await adminCall("POST", "session/org", { orgId: orgB!.id })).statusCode).toBe(200);
      expect(
        protocolInboxSchema.parse((await adminCall("GET", "protocol")).json()).requests,
      ).toEqual([]);
      expect((await adminCall("GET", "protocol/" + row.id)).statusCode).toBe(404);
    } finally {
      await web.close();
    }
  });

  it("D6: calcula o recorte, confirma evidência, reflete o D1 e protege o relatório por órgão", async () => {
    const { rows: organizations } = await owner!.query<{ id: string; slug: string }>(
      "INSERT INTO portal.orgs (slug, name) VALUES ('radar-a', 'Radar A'), ('radar-b', 'Radar B') RETURNING id, slug",
    );
    const orgA = organizations.find((row) => row.slug === "radar-a")!.id;
    const orgB = organizations.find((row) => row.slug === "radar-b")!.id;
    for (const { id } of organizations) {
      await app!.withOrg(id, (tx) =>
        tx.insert(orgModules).values({ orgId: id, module: "transparencia" }),
      );
    }
    const email = "radar-controle@example.test";
    const { rows } = await owner!.query<{ id: string }>(
      "INSERT INTO portal.users (email, password_hash) VALUES ($1, $2) RETURNING id",
      [email, await hash(password)],
    );
    for (const orgId of [orgA, orgB]) {
      await owner!.query("INSERT INTO portal.memberships VALUES ($1,$2,'admin')", [
        rows[0]!.id,
        orgId,
      ]);
    }
    const folder = new URL("../fixtures/d1-siga-105/", import.meta.url);
    const files = await Promise.all(
      (await readdir(folder))
        .filter((name) => name.endsWith(".txt"))
        .map((name) => readFile(new URL(name, folder))),
    );
    const fixtures = decodeSigaLoad(files, [
      { managementUnit: "9001", period: "202512" },
      { managementUnit: "9001", period: "202601" },
    ]);
    const payload = publicPublication(fixtures[0]!);
    const publish = (period: string, at: string) =>
      app!.withOrg(orgA, (tx) =>
        tx.insert(transparencyPublications).values({
          orgId: orgA,
          managementUnit: "9001",
          period,
          revision: 1,
          objectId: "019ac8ba-ad1c-7ce6-adfd-0729cce6827c",
          sourceHash: "a".repeat(64),
          publishedAt: new Date(at),
          payload: { ...payload, period },
        }),
      );
    const radarEditorialPage: SitePayload = {
      kind: "page",
      title: "Referências do Radar",
      body: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Página ausente",
                marks: [{ type: "link", attrs: { href: "/paginas/ausente#topo" } }],
              },
              {
                type: "text",
                text: "Página publicada",
                marks: [{ type: "link", attrs: { href: "/paginas/%72adar-referencia" } }],
              },
              {
                type: "text",
                text: "Externo",
                marks: [
                  { type: "link", attrs: { href: "https://exemplo.gov.br/paginas/ausente" } },
                ],
              },
            ],
          },
        ],
      },
    };
    await publish("202512", "2026-03-01T12:00:00Z");
    await app!.withOrg(orgA, (tx) =>
      tx.insert(siteEntries).values({
        orgId: orgA,
        kind: "page",
        slug: "radar-referencia",
        state: "published",
        publishedAt: new Date("2026-06-15"),
        draft: radarEditorialPage,
        published: radarEditorialPage,
      }),
    );
    const origin = "http://127.0.0.1:5173";
    const web = await criarApp(
      lerEnv({
        DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app"),
        ADMIN_ORIGIN: origin,
      }),
    );
    await web.init();
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-06-16T15:00:00Z"));
    try {
      const login = await web.inject({
        method: "POST",
        url: "/api/admin/session/login",
        headers: { origin },
        payload: { email, password },
      });
      expect(login.statusCode).toBe(200);
      const cookie = String(login.headers["set-cookie"]).split(";")[0]!;
      const headers = { origin, cookie };
      const select = async (orgId: string) =>
        expect(
          (
            await web.inject({
              method: "POST",
              url: "/api/admin/session/org",
              headers,
              payload: { orgId },
            })
          ).statusCode,
        ).toBe(200);
      await select(orgA);
      const root = "/api/admin/radar";
      const get = (suffix = "") => web.inject({ method: "GET", url: root + suffix, headers });
      const post = (suffix: string, payload?: Record<string, unknown>) =>
        web.inject({
          method: "POST",
          url: root + suffix,
          headers,
          ...(payload === undefined ? {} : { payload }),
        });
      const read = async () => radarDashboardSchema.parse((await get()).json());
      const initial = await read();
      expect(initial.current.score).toBe(25);
      expect(initial.brokenLinks).toEqual([
        { source: "/paginas/radar-referencia", target: "/paginas/ausente" },
      ]);
      expect(initial.current.verifiedWeight).toBe(80);
      expect(initial.benchmarks.find((row) => row.cycle === 2026)?.sample).toBeGreaterThan(200);
      expect(initial.current.items.find((i) => i.id === "receitas")?.status).toBe("failed");
      expect((await post("/evidence/relatorio-rreo/confirm")).statusCode).toBe(404);
      expect(
        (
          await post("/evidence/relatorio-rreo", {
            type: "link",
            link: "https://exemplo.gov.br/rreo",
          })
        ).statusCode,
      ).toBe(201);
      expect((await read()).current.items.find((i) => i.id === "relatorio-rreo")?.status).toBe(
        "review",
      );
      expect((await read()).current.score).toBe(25);
      expect((await post("/evidence/relatorio-rreo/confirm")).statusCode).toBe(201);
      expect((await read()).current.score).toBe(42.9);
      await publish("202605", "2026-06-15T12:00:00Z");
      expect((await read()).current.score).toBe(100);
      expect(
        (await post("/expiries", { title: "Documento de teste", due: "2026-06-18" })).statusCode,
      ).toBe(201);
      const saved = radarReportSchema.parse((await post("/verify")).json());
      expect(saved.alerts).toContainEqual(
        expect.objectContaining({ kind: "document", critical: true, daysLeft: 2 }),
      );
      expect((await read()).history).toHaveLength(1);
      expect((await get("/reports/2026-06?format=csv")).body).toContain("Atualidade da receita");
      await select(orgB);
      const other = await read();
      expect(other.history).toEqual([]);
      expect(other.brokenLinks).toEqual([]);
      expect(other.current.items.find((i) => i.id === "relatorio-rreo")?.attachment).toBeNull();
      expect(other.current.alerts.some((a) => a.kind === "document")).toBe(false);
      expect((await get("/reports/2026-06?format=json")).statusCode).toBe(404);
      expect((await post("/evidence/relatorio-rreo/confirm")).statusCode).toBe(404);
    } finally {
      clock.mockRestore();
      await web.close();
    }
  });

  it("preserva publicação do D1 após erro e versiona somente unidades e competências corrigidas", async () => {
    const fixtures = new URL("../fixtures/d1-siga-105/", import.meta.url);
    const names = (await readdir(fixtures)).filter((name) => name.endsWith(".txt"));
    const fixture = async () => Promise.all(names.map((name) => readFile(new URL(name, fixtures))));
    const email = "carga-d1@example.test";
    const { rows } = await owner!.query<{ id: string }>(
      "INSERT INTO portal.users (email, password_hash) VALUES ($1, $2) RETURNING id",
      [email, await hash(password)],
    );
    const userId = rows[0]!.id;
    const { rows: orgs } = await owner!.query<{ id: string }>(
      "INSERT INTO portal.orgs (slug, name) VALUES ('demo-d1-duas-unidades', 'D1 fictício') RETURNING id",
    );
    const d1Org = orgs[0]!.id;
    await owner!.query(
      "INSERT INTO portal.org_domains (host, org_id) VALUES ('d1.localhost', $1)",
      [d1Org],
    );
    const context = { orgId: d1Org, userId, role: "admin", ip: "127.0.0.1" } as const;
    const december = { managementUnit: "9001", period: "202512" };
    const january = { managementUnit: "9001", period: "202601" };
    const other = { managementUnit: "9002", period: "202512" };
    const first = await fixture();
    const otherForecast = Buffer.from(first[names.indexOf("PrevRec-2025.txt")]!);
    otherForecast.write("9002", 48, "ascii");
    otherForecast.write("9002", 164 + 5, "ascii");
    first.push(otherForecast);
    const publish = (files: readonly Buffer[], scopes: readonly (typeof december)[]) =>
      app!.withOrg(d1Org, (tx) => publishSiga(tx, context, files, scopes));

    const web = await criarApp(
      lerEnv({ NODE_ENV: "test", DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app") }),
    );
    await web.init();
    try {
      const response = async (host = "d1.localhost", query = "") =>
        await web
          .getHttpAdapter()
          .getInstance()
          .inject({ method: "GET", url: "/api/public/transparency/" + host + query });
      await publish(first, [december, january, other]);
      const initial = await response();
      expect(initial.statusCode).toBe(200);
      const initialData = initial.json();
      expect(initialData).toHaveLength(3);
      expect((await response("b.localhost")).json()).toEqual([]);

      const invalid = await fixture();
      invalid[names.indexOf("PagEmp2-2026-01.txt")]!.write("0000000000900000", 164 + 31, "ascii");
      await expect(publish(invalid, [december, january])).rejects.toThrow("não conciliam");
      expect((await response()).json()).toEqual(initialData);
      const incompatible = (await fixture()).filter(
        (_, index) => !names[index]!.startsWith("PagEmp2"),
      );
      incompatible[names.indexOf("LiqEmp-2025-12.txt")]!.write(
        "0000000000600000",
        164 + 27,
        "ascii",
      );
      await expect(publish(incompatible, [december])).rejects.toThrow("competências preservadas");
      expect((await response()).json()).toEqual(initialData);

      const corrected = await fixture();
      corrected[names.indexOf("PrevRec-2025.txt")]!.write("0000000011000000", 164 + 27, "ascii");
      const commitment = corrected[names.indexOf("Empenho-2025-12.txt")]!;
      commitment.write("12345678900   ", 164 + 442, "ascii");
      commitment.write("1", 164 + 456, "ascii");
      await publish(corrected, [december]);
      await publish(corrected, [december]);
      await publish(first, [december, january, other]);
      const actual = (await response()).json();
      expect(actual[0].revenues[0].forecast).toBe(11_500_000);
      expect(actual.slice(1)).toEqual(initialData.slice(1));
      expect(actual[0].expenses[0].creditorDocument).toBe("***.456.789-**");
      const csv = await response("d1.localhost", "?formato=csv&unidade=9001&competencia=202512");
      expect(csv.body).toContain("***.456.789-**");
      expect(csv.body).not.toContain("12345678900");

      const versions = await app!.withOrg(d1Org, (tx) =>
        tx.select().from(transparencyPublications),
      );
      expect(versions).toHaveLength(4);
      const history = versions.filter(
        (row) => row.managementUnit === "9001" && row.period === "202512",
      );
      expect(history.map((row) => row.revision).sort()).toEqual([1, 2]);
      expect(history.find((row) => row.revision === 1)?.payload).toEqual(initialData[0]);
      expect(new Set(history.map((row) => row.objectId)).size).toBe(1);
      const events = await app!.withOrg(d1Org, (tx) =>
        tx.select().from(auditEvents).where(eq(auditEvents.action, "transparency.publish")),
      );
      expect(events).toHaveLength(4);
      expect(await app!.withOrg(d1Org, verifyAuditChain)).toBe(true);
    } finally {
      await web.close();
    }
  });

  it("consulta pública do D1 filtra, exporta todas as páginas e isola o órgão pelo host", async () => {
    const fixtures = new URL("../fixtures/d1-siga-105/", import.meta.url);
    const files = await Promise.all(
      (await readdir(fixtures))
        .filter((name) => name.endsWith(".txt"))
        .map(async (name) => {
          const bytes = await readFile(new URL(name, fixtures));
          if (name.startsWith("Empenho-")) {
            bytes.write("12345678900   ", 164 + 442, "ascii");
            bytes.write("1", 164 + 456, "ascii");
          }
          return bytes;
        }),
    );
    const scope = { managementUnit: "9001", period: "202512" };
    const payload = publicPublication(
      decodeSigaLoad(files, [scope, { ...scope, period: "202601" }])[0]!,
    );
    const expenses = Array.from({ length: 25 }, (_, index) => ({
      ...payload.expenses[0]!,
      number: String(index + 1),
      date: `2025-12-${String(index + 1).padStart(2, "0")}`,
    }));
    const { rows } = await owner!.query<{ id: string }>(
      "INSERT INTO portal.orgs (slug, name) VALUES ('d1-consulta', 'Consulta fictícia') RETURNING id",
    );
    const orgId = rows[0]!.id;
    await owner!.query(
      "INSERT INTO portal.org_domains (host, org_id) VALUES ('consulta-d1.localhost', $1)",
      [orgId],
    );
    await app!.withOrg(orgId, (tx) =>
      tx.insert(transparencyPublications).values({
        ...scope,
        orgId,
        objectId: "019ac8ba-ad1c-7ce6-adfd-0729cce6827c",
        revision: 1,
        sourceHash: "a".repeat(64),
        payload: { ...payload, expenses },
      }),
    );

    const web = await criarApp(
      lerEnv({ NODE_ENV: "test", DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app") }),
    );
    await web.init();
    try {
      const query = "exercicio=2025&orgao=0010&credor=" + encodeURIComponent("***.456.789-**");
      const read = (params: string, host = "consulta-d1.localhost") =>
        web.inject({
          method: "GET",
          url: `/api/public/transparency/${host}/consulta/empenhos?${params}`,
        });

      const first = await read(query);
      const second = await read(query + "&pagina=2");
      expect(first.statusCode).toBe(200);
      expect(second.statusCode).toBe(200);
      const page1 = publicTransparencyResponseSchema.parse(first.json());
      const page2 = publicTransparencyResponseSchema.parse(second.json());
      expect(page1.linhas).toHaveLength(20);
      expect(page2.linhas).toHaveLength(5);
      expect(page1.meta).toMatchObject({ total: 25, competencias: ["202512"] });

      const json = await read(query + "&formato=json&pagina=2");
      expect(json.statusCode).toBe(200);
      expect(json.headers["content-disposition"]).toContain("empenhos-2025.json");
      expect(json.json().linhas).toEqual([...page1.linhas, ...page2.linhas]);
      const csv = await read(query + "&formato=csv");
      expect(csv.statusCode).toBe(200);
      expect(csv.headers["content-disposition"]).toContain("empenhos-2025.csv");
      expect(csv.body.match(/\*\*\*\.456\.789-\*\*/g)).toHaveLength(25);
      expect(csv.body).not.toContain("12345678900");
      expect(json.body).not.toContain("12345678900");

      const fullDocument = await read("credor=123.456.789-00&formato=json");
      expect(fullDocument.statusCode).toBe(400);
      expect(fullDocument.body).not.toContain("123.456.789-00");
      const emptyFilter = await read("exercicio=2025&orgao=0099");
      expect(emptyFilter.statusCode).toBe(200);
      expect(emptyFilter.json().linhas).toEqual([]);
      const other = await read(query + "&formato=json", "b.localhost");
      expect(other.statusCode).toBe(200);
      expect(other.json().linhas).toEqual([]);
    } finally {
      await web.close();
    }
  });

  it("carga do D1 pelo painel: staging idempotente, órgão da sessão e publicação auditada", async () => {
    const fixtures = new URL("../fixtures/d1-siga-105/", import.meta.url);
    const names = (await readdir(fixtures)).filter((name) => name.endsWith(".txt"));
    const read = async () => Promise.all(names.map((name) => readFile(new URL(name, fixtures))));
    const asFiles = (buffers: readonly Buffer[]) =>
      buffers.map((bytes, index) => ({ name: names[index]!, base64: bytes.toString("base64") }));
    const december = { managementUnit: "9001", period: "202512" };
    const january = { managementUnit: "9001", period: "202601" };

    const pass = "credencial local da carga";
    const secret = await hash(pass);
    const { rows: orgs } = await owner!.query<{ id: string }>(
      "INSERT INTO portal.orgs (slug, name) VALUES ('demo-d1-carga', 'D1 carga fictícia') RETURNING id",
    );
    const cargaOrg = orgs[0]!.id;
    await owner!.query(
      "INSERT INTO portal.org_domains (host, org_id) VALUES ('carga.localhost', $1)",
      [cargaOrg],
    );
    const users = await owner!.query<{ id: string; email: string }>(
      "insert into portal.users (email, password_hash) values ('editor-carga@example.test',$1),('publicador-carga@example.test',$1) returning id,email",
      [secret],
    );
    for (const user of users.rows) {
      const role = user.email.split("-")[0];
      await owner!.query("insert into portal.memberships (user_id,org_id,role) values ($1,$2,$3)", [
        user.id,
        cargaOrg,
        role,
      ]);
    }
    // O publicador também atua no órgão B, para provar que o lote segue o órgão da sessão.
    await owner!.query(
      "insert into portal.memberships (user_id,org_id,role) values ($1,$2,'publicador')",
      [users.rows.find((u) => u.email.startsWith("publicador"))!.id, b],
    );

    const origin = "http://127.0.0.1:5173";
    const web = await criarApp(
      lerEnv({
        DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app"),
        ADMIN_ORIGIN: origin,
      }),
    );
    await web.init();
    const login = async (email: string, orgId: string) => {
      const response = await web.inject({
        method: "POST",
        url: "/api/admin/session/login",
        headers: { origin },
        payload: { email, password: pass },
      });
      const cookie = String(response.headers["set-cookie"]).split(";")[0]!;
      const selected = await web.inject({
        method: "POST",
        url: "/api/admin/session/org",
        headers: { origin, cookie },
        payload: { orgId },
      });
      expect(selected.statusCode).toBe(200);
      return cookie;
    };
    const stage = (cookie: string, payload: unknown, headers: Record<string, string> = {}) =>
      web.inject({
        method: "POST",
        url: "/api/admin/transparency/loads",
        headers: { origin, cookie, ...headers },
        payload: payload as Record<string, unknown>,
      });
    const confirm = (cookie: string, loadId: string, loadHash: string) =>
      web.inject({
        method: "POST",
        url: `/api/admin/transparency/loads/${loadId}/publish`,
        headers: { origin, cookie },
        payload: { loadHash },
      });
    const publicRead = async () =>
      (await web.inject({ method: "GET", url: "/api/public/transparency/carga.localhost" })).json();
    const count = async (orgId: string) =>
      app!.withOrg(orgId, async (tx) => ({
        loads: (await tx.select().from(transparencyLoads)).length,
        publications: (await tx.select().from(transparencyPublications)).length,
        audit: (await tx.select().from(auditEvents)).length,
      }));

    try {
      const editor = await login("editor-carga@example.test", cargaOrg);
      const publisher = await login("publicador-carga@example.test", cargaOrg);
      const body = { files: asFiles(await read()), scopes: [january, december] };

      // Sem Origin do painel, a rota que grava é recusada (CSRF).
      const noOrigin = await web.inject({
        method: "POST",
        url: "/api/admin/transparency/loads",
        headers: { cookie: editor },
        payload: body,
      });
      expect(noOrigin.statusCode).toBe(403);
      // O órgão nunca vem do corpo.
      expect((await stage(editor, { ...body, orgId: b })).statusCode).toBe(400);

      // 1. Staging: prévia sem publicar nada.
      const first = await stage(editor, body);
      expect(first.statusCode).toBe(200);
      const preview = transparencyLoadPreviewSchema.parse(first.json());
      expect(preview).toMatchObject({ status: "staged", reused: false, publishedAt: null });
      expect(preview.files).toHaveLength(names.length);
      expect(preview.scopes.map((s) => [s.period, s.change])).toEqual([
        ["202512", "new"],
        ["202601", "new"],
      ]);
      expect(await publicRead()).toEqual([]);
      const afterStage = await count(cargaOrg);
      expect(afterStage).toEqual({ loads: 1, publications: 0, audit: 1 });

      // Idempotência: o mesmo lote, mesmo com arquivos e escopos em outra ordem,
      // devolve a prévia existente sem gravar nada.
      const again = await stage(editor, {
        files: [...body.files].reverse(),
        scopes: [december, january],
      });
      expect(again.statusCode).toBe(200);
      expect(transparencyLoadPreviewSchema.parse(again.json())).toEqual({
        ...preview,
        reused: true,
      });
      expect(await count(cargaOrg)).toEqual(afterStage);

      // Recusa: relatório legível e nada gravado.
      const broken = await read();
      broken[names.indexOf("PagEmp2-2026-01.txt")]!.write("0000000000900000", 164 + 31, "ascii");
      const rejected = await stage(editor, { files: asFiles(broken), scopes: [december, january] });
      expect(rejected.statusCode).toBe(422);
      const report = transparencyLoadRejectionSchema.parse(rejected.json());
      expect(report.message).toContain("não conciliam");
      const badHeader = await read();
      badHeader[names.indexOf("Empenho-2025-12.txt")]!.write("X", 0, "ascii");
      const headerReport = transparencyLoadRejectionSchema.parse(
        (await stage(editor, { files: asFiles(badHeader), scopes: [december] })).json(),
      );
      expect(headerReport.reasons).toEqual([
        {
          file: "Empenho-2025-12.txt",
          table: null,
          record: 1,
          message: "cabeçalho SIGA inválido.",
        },
      ]);
      expect(await count(cargaOrg)).toEqual(afterStage);

      // 2. Publicação: só quem publica, com o hash da prévia conferida.
      expect((await confirm(editor, preview.loadId, preview.loadHash)).statusCode).toBe(403);
      expect((await confirm(publisher, preview.loadId, "0".repeat(64))).statusCode).toBe(409);
      const published = await confirm(publisher, preview.loadId, preview.loadHash);
      expect(published.statusCode).toBe(200);
      const result = transparencyPublishResultSchema.parse(published.json());
      expect(result.published.map((s) => [s.period, s.revision])).toEqual([
        ["202512", 1],
        ["202601", 1],
      ]);
      expect(await publicRead()).toHaveLength(2);
      const afterPublish = await count(cargaOrg);
      // Duas revisões, dois "transparency.publish" e um "transparency.load.publish".
      expect(afterPublish).toEqual({ loads: 1, publications: 2, audit: 4 });
      const actions = await app!.withOrg(cargaOrg, (tx) =>
        tx.select({ action: auditEvents.action, objectId: auditEvents.objectId }).from(auditEvents),
      );
      expect(actions.filter((e) => e.objectId === preview.loadId).map((e) => e.action)).toEqual([
        "transparency.load.stage",
        "transparency.load.publish",
      ]);
      expect(await app!.withOrg(cargaOrg, verifyAuditChain)).toBe(true);

      // Confirmar de novo devolve o mesmo resultado, sem efeito.
      const twice = await confirm(publisher, preview.loadId, preview.loadHash);
      expect(twice.statusCode).toBe(200);
      expect(twice.json()).toEqual(result);
      expect(await count(cargaOrg)).toEqual(afterPublish);
      // O mesmo lote reenviado já aparece como publicado.
      expect(transparencyLoadPreviewSchema.parse((await stage(editor, body)).json())).toMatchObject(
        {
          loadId: preview.loadId,
          status: "published",
          reused: true,
        },
      );

      // Uma correção que não concilia com o publicado é recusada na prévia e
      // a publicação vigente continua igual.
      const before = await publicRead();
      const incompatible = (await read()).filter((_, i) => !names[i]!.startsWith("PagEmp2"));
      const ledger = names.filter((name) => !name.startsWith("PagEmp2"));
      incompatible[ledger.indexOf("LiqEmp-2025-12.txt")]!.write(
        "0000000000600000",
        164 + 27,
        "ascii",
      );
      const correction = await stage(editor, {
        files: incompatible.map((bytes, i) => ({
          name: ledger[i]!,
          base64: bytes.toString("base64"),
        })),
        scopes: [december],
      });
      expect(correction.statusCode).toBe(422);
      expect(transparencyLoadRejectionSchema.parse(correction.json()).message).toContain(
        "competências preservadas",
      );
      expect(await publicRead()).toEqual(before);
      expect(await count(cargaOrg)).toEqual(afterPublish);

      // 3. Isolamento: com o órgão B selecionado, o lote do órgão da carga não existe.
      const publisherInB = await login("publicador-carga@example.test", b);
      expect((await confirm(publisherInB, preview.loadId, preview.loadHash)).statusCode).toBe(404);
      expect(await app!.withOrg(b, (tx) => tx.select().from(transparencyLoads))).toEqual([]);
      await expect(
        app!.withOrg(b, (tx) =>
          tx.insert(transparencyLoads).values({
            orgId: cargaOrg,
            loadHash: "b".repeat(64),
            sourceHash: "b".repeat(64),
            scopes: [],
            files: [],
            payload: [],
            createdBy: users.rows[0]!.id,
          }),
        ),
      ).rejects.toMatchObject({ cause: { code: "42501" } });

      // A aplicação não apaga lotes e não reabre um lote publicado.
      const grants = await rawApp!.query(
        "select has_table_privilege(current_user, 'portal.transparency_loads', 'DELETE,TRUNCATE') as removable",
      );
      expect(grants.rows).toEqual([{ removable: false }]);
      await expect(
        app!.withOrg(cargaOrg, (tx) =>
          tx
            .update(transparencyLoads)
            .set({ status: "staged", publishedAt: null, publishedBy: null, result: null })
            .where(eq(transparencyLoads.id, preview.loadId)),
        ),
      ).rejects.toMatchObject({ cause: { code: "55000" } });
      // Credor pessoa física: o staging guarda só o CPF mascarado.
      const withCpf = await read();
      const commitment = withCpf[names.indexOf("Empenho-2025-12.txt")]!;
      commitment.write("12345678900   ", 164 + 442, "ascii");
      commitment.write("1", 164 + 456, "ascii");
      const cpfPreview = await stage(editor, { files: asFiles(withCpf), scopes: [december] });
      expect(cpfPreview.statusCode).toBe(200);
      expect(cpfPreview.body).not.toContain("12345678900");
      const stored = JSON.stringify(
        await app!.withOrg(cargaOrg, (tx) => tx.select().from(transparencyLoads)),
      );
      expect(stored).toContain("***.456.789-**");
      expect(stored).not.toContain("12345678900");
    } finally {
      await web.close();
    }
  }, 30_000);

  it("fluxo editor → publicador: lista, abre e publica a carga; carga superada é recusada e renovada", async () => {
    const fixtures = new URL("../fixtures/d1-siga-105/", import.meta.url);
    const names = (await readdir(fixtures)).filter((name) => name.endsWith(".txt"));
    const read = async () => Promise.all(names.map((name) => readFile(new URL(name, fixtures))));
    const asFiles = (buffers: readonly Buffer[]) =>
      buffers.map((bytes, index) => ({ name: names[index]!, base64: bytes.toString("base64") }));
    const december = { managementUnit: "9001", period: "202512" };
    const january = { managementUnit: "9001", period: "202601" };

    const pass = "credencial local do fluxo";
    const secret = await hash(pass);
    const { rows: orgs } = await owner!.query<{ id: string }>(
      "INSERT INTO portal.orgs (slug, name) VALUES ('demo-d1-fluxo', 'D1 fluxo fictício') RETURNING id",
    );
    const fluxo = orgs[0]!.id;
    await owner!.query(
      "INSERT INTO portal.org_domains (host, org_id) VALUES ('fluxo.localhost', $1)",
      [fluxo],
    );
    const users = await owner!.query<{ id: string; email: string }>(
      "insert into portal.users (email, password_hash) values ('editor-fluxo@example.test',$1),('publicador-fluxo@example.test',$1) returning id,email",
      [secret],
    );
    const editorId = users.rows.find((u) => u.email.startsWith("editor"))!.id;
    const publicadorId = users.rows.find((u) => u.email.startsWith("publicador"))!.id;
    for (const user of users.rows) {
      await owner!.query("insert into portal.memberships (user_id,org_id,role) values ($1,$2,$3)", [
        user.id,
        fluxo,
        user.email.split("-")[0],
      ]);
    }

    const origin = "http://127.0.0.1:5173";
    const web = await criarApp(
      lerEnv({
        DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app"),
        ADMIN_ORIGIN: origin,
      }),
    );
    await web.init();
    const login = async (email: string) => {
      const response = await web.inject({
        method: "POST",
        url: "/api/admin/session/login",
        headers: { origin },
        payload: { email, password: pass },
      });
      const cookie = String(response.headers["set-cookie"]).split(";")[0]!;
      const selected = await web.inject({
        method: "POST",
        url: "/api/admin/session/org",
        headers: { origin, cookie },
        payload: { orgId: fluxo },
      });
      expect(selected.statusCode).toBe(200);
      return cookie;
    };
    const loads = "/api/admin/transparency/loads";
    const get = (cookie: string, url: string) =>
      web.inject({ method: "GET", url, headers: { cookie } });
    const stage = (cookie: string, payload: unknown) =>
      web.inject({
        method: "POST",
        url: loads,
        headers: { origin, cookie },
        payload: payload as Record<string, unknown>,
      });
    const confirm = (cookie: string, loadId: string, loadHash: string) =>
      web.inject({
        method: "POST",
        url: `${loads}/${loadId}/publish`,
        headers: { origin, cookie },
        payload: { loadHash },
      });
    const list = async (cookie: string, query = "") => {
      const response = await get(cookie, loads + query);
      expect(response.statusCode).toBe(200);
      return transparencyLoadListSchema.parse(response.json());
    };

    try {
      const editor = await login("editor-fluxo@example.test");
      const publicador = await login("publicador-fluxo@example.test");
      expect((await get(editor, loads)).headers["cache-control"]).toBe("no-store");
      expect(await list(publicador)).toEqual([]);
      expect((await get(publicador, loads + "?situacao=outra")).statusCode).toBe(400);

      // 1. O editor prepara a carga; o publicador não prepara.
      const body = { files: asFiles(await read()), scopes: [december, january] };
      expect((await stage(publicador, body)).statusCode).toBe(403);
      const staged = transparencyLoadPreviewSchema.parse((await stage(editor, body)).json());

      // 2. O publicador lista as pendentes e vê quem enviou.
      const pending = await list(publicador, "?situacao=pendentes");
      expect(pending).toEqual([
        expect.objectContaining({
          loadId: staged.loadId,
          status: "staged",
          rejection: null,
          createdBy: { userId: editorId, email: "editor-fluxo@example.test", you: false },
          publishedBy: null,
          files: names.length,
          scopes: [december, january],
          totals: expect.objectContaining({ forecast: 10_500_000, paid: 600_000 }),
        }),
      ]);
      expect((await list(editor))[0]!.createdBy.you).toBe(true);
      expect(await list(publicador, "?situacao=publicadas")).toEqual([]);

      // 3. Abre a prévia preparada pelo editor e confere os totais.
      const opened = await get(publicador, `${loads}/${staged.loadId}`);
      expect(opened.statusCode).toBe(200);
      expect(transparencyLoadPreviewSchema.parse(opened.json())).toEqual({
        ...staged,
        reused: false,
      });

      // Enquanto isso, o editor prepara uma correção de dezembro.
      const corrected = await read();
      corrected[names.indexOf("PrevRec-2025.txt")]!.write("0000000011000000", 164 + 27, "ascii");
      const correctionBody = { files: asFiles(corrected), scopes: [december] };
      const correction = transparencyLoadPreviewSchema.parse(
        (await stage(editor, correctionBody)).json(),
      );

      // 4. O publicador publica a primeira carga.
      const published = await confirm(publicador, staged.loadId, staged.loadHash);
      expect(published.statusCode).toBe(200);
      const history = await list(publicador);
      const first = history.find((load) => load.loadId === staged.loadId)!;
      expect(first).toMatchObject({
        status: "published",
        publishedBy: { userId: publicadorId, email: "publicador-fluxo@example.test", you: true },
      });

      // 5. A correção preparada antes ficou superada: não sobrescreve o que foi
      // publicado depois dela.
      const stale = history.find((load) => load.loadId === correction.loadId)!;
      expect(stale.status).toBe("rejected");
      expect(stale.rejection).toContain("superada");
      expect(history.map((load) => load.loadId)).toEqual([correction.loadId, staged.loadId]);
      const staleOpen = await get(publicador, `${loads}/${correction.loadId}`);
      expect(staleOpen.statusCode).toBe(422);
      expect(transparencyLoadRejectionSchema.parse(staleOpen.json()).reasons).toEqual([
        expect.objectContaining({ message: expect.stringContaining("competência 202512") }),
      ]);
      const before = await app!.withOrg(fluxo, (tx) => tx.select().from(transparencyPublications));
      expect((await confirm(publicador, correction.loadId, correction.loadHash)).statusCode).toBe(
        422,
      );
      expect(await app!.withOrg(fluxo, (tx) => tx.select().from(transparencyPublications))).toEqual(
        before,
      );

      // 6. O editor reenvia os mesmos arquivos: a conferência é renovada e a
      // prévia mostra a substituição; o publicador publica a versão 2.
      const renewed = transparencyLoadPreviewSchema.parse(
        (await stage(editor, correctionBody)).json(),
      );
      expect(renewed).toMatchObject({ loadId: correction.loadId, reused: false, status: "staged" });
      expect(renewed.scopes.map((scope) => scope.change)).toEqual(["revision"]);
      expect((await list(publicador, "?situacao=pendentes"))[0]!.status).toBe("staged");
      const second = await confirm(publicador, renewed.loadId, renewed.loadHash);
      expect(transparencyPublishResultSchema.parse(second.json()).published).toEqual([
        { ...december, revision: 2 },
      ]);
      expect(await list(publicador, "?situacao=pendentes")).toEqual([]);
      expect(await app!.withOrg(fluxo, verifyAuditChain)).toBe(true);

      // 7. Isolamento: outro órgão não vê as cargas nem os e-mails da equipe.
      expect(await app!.withOrg(b, (tx) => tx.select().from(transparencyLoads))).toEqual([]);
      const foreign = await app!.withOrg(b, (tx) =>
        tx.execute(
          sql`select * from portal.org_member_emails(array[${editorId}::uuid, ${publicadorId}::uuid])`,
        ),
      );
      expect(foreign.rows).toEqual([]);
      const own = await app!.withOrg(fluxo, (tx) =>
        tx.execute(sql`select email from portal.org_member_emails(array[${editorId}::uuid])`),
      );
      expect(own.rows).toEqual([{ email: "editor-fluxo@example.test" }]);
    } finally {
      await web.close();
    }
  }, 30_000);

  describe("riscos do D1 verificados antes da camada pública", () => {
    const fixtures = new URL("../fixtures/d1-siga-105/", import.meta.url);
    const nomes = () => readdir(fixtures).then((all) => all.filter((n) => n.endsWith(".txt")));
    const december = { managementUnit: "9001", period: "202512" };
    const january = { managementUnit: "9001", period: "202601" };
    const otherUnit = { managementUnit: "9002", period: "202512" };
    const origin = "http://127.0.0.1:5173";
    const pass = "credencial local dos riscos";

    async function adminEm(slug: string, host: string) {
      const { rows } = await owner!.query<{ id: string }>(
        "INSERT INTO portal.orgs (slug, name) VALUES ($1, $1) RETURNING id",
        [slug],
      );
      const orgId = rows[0]!.id;
      await owner!.query("INSERT INTO portal.org_domains (host, org_id) VALUES ($1, $2)", [
        host,
        orgId,
      ]);
      const email = `admin-${slug}@example.test`;
      const user = await owner!.query<{ id: string }>(
        "insert into portal.users (email, password_hash) values ($1,$2) returning id",
        [email, await hash(pass)],
      );
      await owner!.query(
        "insert into portal.memberships (user_id,org_id,role) values ($1,$2,'admin')",
        [user.rows[0]!.id, orgId],
      );
      return { orgId, email };
    }

    async function sessao(web: Awaited<ReturnType<typeof criarApp>>, email: string, orgId: string) {
      const login = await web.inject({
        method: "POST",
        url: "/api/admin/session/login",
        headers: { origin },
        payload: { email, password: pass },
      });
      const cookie = String(login.headers["set-cookie"]).split(";")[0]!;
      await web.inject({
        method: "POST",
        url: "/api/admin/session/org",
        headers: { origin, cookie },
        payload: { orgId },
      });
      return {
        stage: (files: { name: string; bytes: Buffer }[], scopes: (typeof december)[]) =>
          web.inject({
            method: "POST",
            url: "/api/admin/transparency/loads",
            headers: { origin, cookie },
            payload: {
              files: files.map((f) => ({ name: f.name, base64: f.bytes.toString("base64") })),
              scopes,
            },
          }),
        publish: (loadId: string, loadHash: string) =>
          web.inject({
            method: "POST",
            url: `/api/admin/transparency/loads/${loadId}/publish`,
            headers: { origin, cookie },
            payload: { loadHash },
          }),
      };
    }

    it("CPF completo não aparece no 422 nem em nenhum log quando o empenho é recusado", async () => {
      const { orgId, email } = await adminEm("demo-d1-cpf", "cpf.localhost");
      const cpf = "12345678900";
      const logs: string[] = [];
      const guardar = (...args: unknown[]) => {
        logs.push(
          args.map((a) => (typeof a === "string" ? a : inspect(a, { depth: 10 }))).join(" "),
        );
      };
      const espioes = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
        vi.spyOn(console, m).mockImplementation(guardar),
      );
      const web = await criarApp(
        lerEnv({
          DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app"),
          ADMIN_ORIGIN: origin,
        }),
      );
      web.useLogger({
        log: guardar,
        error: guardar,
        warn: guardar,
        debug: guardar,
        verbose: guardar,
        fatal: guardar,
      });
      await web.init();
      try {
        const api = await sessao(web, email, orgId);
        const casos: Array<[string, (b: Buffer) => void]> = [
          ["valor negativo", (b) => b.write("-000000001000000", 164 + 90, "ascii")],
          ["competência inválida", (b) => b.write("202513", 164 + 436, "ascii")],
          ["credor ausente", (b) => b.write(" ".repeat(50), 164 + 386, "latin1")],
        ];
        for (const [caso, estragar] of casos) {
          const files = await Promise.all(
            (await nomes()).map(async (name) => {
              const bytes = await readFile(new URL(name, fixtures));
              if (name.startsWith("Empenho-")) {
                bytes.write(cpf.padEnd(14), 164 + 442, "ascii");
                bytes.write("1", 164 + 456, "ascii");
                bytes.write(("Material para " + cpf).padEnd(255), 164 + 106, "latin1");
                estragar(bytes);
              }
              return { name, bytes };
            }),
          );
          const response = await api.stage(files, [december, january]);
          expect(response.statusCode, caso).toBe(422);
          expect(response.body, caso).not.toContain(cpf);
          expect(response.body, caso).not.toContain("123.456.789-00");
        }
        const tudo = logs.join("\n");
        expect(tudo).not.toContain(cpf);
        expect(tudo).not.toContain("123.456.789-00");
        expect(await app!.withOrg(orgId, (tx) => tx.select().from(transparencyLoads))).toEqual([]);
      } finally {
        await web.close();
        for (const espiao of espioes) espiao.mockRestore();
      }
    });

    it("correção que só toca a unidade 9001 preserva a unidade 9002 intacta", async () => {
      const { orgId, email } = await adminEm("demo-d1-unidades", "unidades.localhost");
      const web = await criarApp(
        lerEnv({
          DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app"),
          ADMIN_ORIGIN: origin,
        }),
      );
      await web.init();
      try {
        const api = await sessao(web, email, orgId);
        const base = await Promise.all(
          (await nomes()).map(async (name) => ({
            name,
            bytes: await readFile(new URL(name, fixtures)),
          })),
        );
        // Unidade 9002: previsão de receita própria em dezembro.
        const forecast9002 = Buffer.from(base.find((f) => f.name === "PrevRec-2025.txt")!.bytes);
        forecast9002.write("9002", 48, "ascii");
        forecast9002.write("9002", 164 + 5, "ascii");
        const first = [...base, { name: "PrevRec-9002-2025.txt", bytes: forecast9002 }];
        const staged = transparencyLoadPreviewSchema.parse(
          (await api.stage(first, [december, january, otherUnit])).json(),
        );
        expect((await api.publish(staged.loadId, staged.loadHash)).statusCode).toBe(200);

        const publicar = (scope = "") =>
          web.inject({ method: "GET", url: "/api/public/transparency/unidades.localhost" + scope });
        const rows9002 = () =>
          app!.withOrg(orgId, (tx) =>
            tx
              .select()
              .from(transparencyPublications)
              .where(eq(transparencyPublications.managementUnit, "9002")),
          );
        const before9002 = await rows9002();
        const public9002 = (await publicar("?unidade=9002")).json();
        expect(before9002).toHaveLength(1);
        expect(public9002).toHaveLength(1);

        // Correção só da unidade 9001 em dezembro (previsão alterada).
        const corrected = base.map((f) => {
          if (f.name !== "PrevRec-2025.txt") return f;
          const bytes = Buffer.from(f.bytes);
          bytes.write("0000000011000000", 164 + 27, "ascii");
          return { ...f, bytes };
        });
        const correction = transparencyLoadPreviewSchema.parse(
          (await api.stage(corrected, [december])).json(),
        );
        expect(correction.scopes.map((s) => [s.managementUnit, s.change])).toEqual([
          ["9001", "revision"],
        ]);
        expect((await api.publish(correction.loadId, correction.loadHash)).statusCode).toBe(200);

        // A unidade 9002 continua exatamente igual: mesma linha, revisão, hash e conteúdo.
        expect(await rows9002()).toEqual(before9002);
        expect((await publicar("?unidade=9002")).json()).toEqual(public9002);
        // A 9001 de dezembro mudou; janeiro da 9001 ficou como estava.
        const dez = (await publicar("?unidade=9001&competencia=202512")).json();
        expect(dez[0].revenues[0].forecast).toBe(11_500_000);
        const versoes9001 = await app!.withOrg(orgId, (tx) =>
          tx
            .select()
            .from(transparencyPublications)
            .where(eq(transparencyPublications.managementUnit, "9001")),
        );
        expect(
          versoes9001
            .map((v) => [v.period, v.revision])
            .sort((x, y) => String(x).localeCompare(String(y))),
        ).toEqual([
          ["202512", 1],
          ["202512", 2],
          ["202601", 1],
        ]);
        // A aplicação nem tem permissão para apagar ou alterar publicações.
        const { rows } = await rawApp!.query(
          "select has_table_privilege(current_user, 'portal.transparency_publications', 'UPDATE,DELETE,TRUNCATE') as alteravel",
        );
        expect(rows).toEqual([{ alteravel: false }]);
        expect(await app!.withOrg(orgId, verifyAuditChain)).toBe(true);
      } finally {
        await web.close();
      }
    });
  });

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
      expect.objectContaining({ name: "audit_events" }),
      expect.objectContaining({ name: "gazette_acts", forced: true }),
      expect.objectContaining({ name: "gazette_editions", forced: true }),
      expect.objectContaining({ name: "gazette_releases", forced: true }),
      expect.objectContaining({ name: "login_attempts" }),
      expect.objectContaining({ name: "membership_invite" }),
      expect.objectContaining({ name: "memberships" }),
      expect.objectContaining({ name: "ombudsman_requests", forced: true, scopedPolicy: true }),
      expect.objectContaining({ name: "org_appearance" }),
      expect.objectContaining({ name: "org_domains" }),
      expect.objectContaining({ name: "org_holidays", forced: true, scopedPolicy: true }),
      {
        name: "org_modules",
        schema: "portal",
        hasOrgId: true,
        rls: true,
        forced: true,
        scopedPolicy: true,
      },
      expect.objectContaining({ name: "orgs" }),
      expect.objectContaining({ name: "pncp_processes", forced: true }),
      expect.objectContaining({ name: "protocol_movements", forced: true }),
      expect.objectContaining({ name: "protocol_requests", forced: true }),
      expect.objectContaining({ name: "radar_alerts", forced: true }),
      expect.objectContaining({ name: "radar_evidence", forced: true }),
      expect.objectContaining({ name: "radar_expiries", forced: true }),
      expect.objectContaining({ name: "radar_reports", forced: true }),
      expect.objectContaining({ name: "sessions" }),
      expect.objectContaining({ name: "sic_requests", forced: true, scopedPolicy: true }),
      expect.objectContaining({ name: "site_assets" }),
      expect.objectContaining({ name: "site_entries" }),
      expect.objectContaining({ name: "site_versions" }),
      expect.objectContaining({ name: "transparency_loads" }),
      expect.objectContaining({ name: "transparency_publications" }),
      expect.objectContaining({ name: "users" }),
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

  it("reserva todas as permissões diretas nas tabelas globais", async () => {
    const { rows } = await admin!.query(
      `
      SELECT t.name AS table_name, p.name AS privilege
      FROM unnest($1::text[]) AS t(name)
      CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS p(name)
      WHERE has_table_privilege('portal_app', format('portal.%I', t.name), p.name)
      UNION ALL
      SELECT t.name, 'column ' || p.name
      FROM unnest($1::text[]) AS t(name)
      CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','REFERENCES']) AS p(name)
      WHERE has_any_column_privilege('portal_app', format('portal.%I', t.name), p.name)
      `,
      [schemaTables.global],
    );
    expect(rows).toEqual([]);
  });

  it("exige search_path fixo nas funções SECURITY DEFINER da aplicação", async () => {
    const { rows } = await admin!.query<{ name: string; fixedPath: boolean }>(`
      SELECT n.nspname || '.' || p.proname AS name,
        COALESCE('search_path=pg_catalog' = ANY(p.proconfig), false) AS "fixedPath"
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE p.prosecdef AND n.nspname !~ '^pg_' AND n.nspname <> 'information_schema'
      ORDER BY name
    `);
    expect(rows.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        "portal.resolve_org_by_host",
        "portal.check_login_rate",
        "portal.find_login",
        "portal.create_session",
        "portal.read_session",
        "portal.list_session_orgs",
        "portal.select_session_org",
        "portal.revoke_session",
        "portal.read_account_profile",
        "portal.update_account_profile",
      ]),
    );
    expect(rows.filter(({ fixedPath }) => !fixedPath)).toEqual([]);
  });

  it("gerencia convites e equipe com isolamento, aceite único e proteção da última Administração", async () => {
    const {
      rows: [org, another],
    } = await owner!.query<{ id: string }>(
      "insert into portal.orgs (slug,name) values ('team-access-a','Equipe A'),('team-access-b','Equipe B') returning id",
    );
    const pass = "senha da equipe fictícia";
    const passwordHash = await hash(pass);
    const emails = {
      admin: "team-admin-a@example.test",
      other: "team-admin-b@example.test",
      invited: "team-nova-conta@example.test",
      deputy: "team-segunda-admin@example.test",
    };
    const {
      rows: [adminA, adminB],
    } = await owner!.query<{ id: string }>(
      "insert into portal.users (email, password_hash) values ($1,$3),($2,$3) returning id",
      [emails.admin, emails.other, passwordHash],
    );
    await owner!.query(
      "insert into portal.memberships (user_id,org_id,role) values ($1,$2,'admin_org'),($3,$4,'admin_org')",
      [adminA!.id, org!.id, adminB!.id, another!.id],
    );
    const origin = "http://127.0.0.1:5173";
    const web = await criarApp(
      lerEnv({
        DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app"),
        ADMIN_ORIGIN: origin,
        SIC_MAILPIT: "1",
      }),
    );
    await web.init();
    const sent: { email: string; link: URL }[] = [];
    const nativeFetch = globalThis.fetch;
    const mail = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
      if (String(input) !== "http://127.0.0.1:8025/api/v1/send") return nativeFetch(input, options);
      const payload = JSON.parse(String(options?.body)) as {
        To: { Email: string }[];
        Text: string;
      };
      sent.push({
        email: payload.To[0]!.Email,
        link: new URL(payload.Text.trim().split("\n").at(-1)!),
      });
      return new Response(null, { status: 200 });
    });
    const endpoint = "/api/admin/team";
    async function login(email: string, password = pass) {
      const response = await web.inject({
        method: "POST",
        url: "/api/admin/session/login",
        payload: { email, password },
        headers: { origin },
      });
      expect(response.statusCode).toBe(200);
      return {
        cookie: String(response.headers["set-cookie"]).split(";")[0]!,
        session: response.json(),
      };
    }
    function team(
      cookie: string,
      orgId: string,
      method: "GET" | "POST" | "PATCH" | "DELETE",
      path = "",
      payload?: object,
    ) {
      return web.inject({
        method,
        url: endpoint + path,
        headers: { origin, cookie, "x-portal-org": orgId },
        payload,
      });
    }
    function inviteLink() {
      const [orgId, token] = sent.at(-1)!.link.hash.slice(1).split(".");
      return { orgId, token };
    }
    function invite(path: "accept" | "inspect", payload: object, cookie?: string) {
      return web.inject({
        method: "POST",
        url: endpoint + "/invite/" + path,
        headers: { origin, ...(cookie ? { cookie } : {}) },
        payload,
      });
    }
    try {
      const first = await login(emails.admin);
      const second = await login(emails.other);
      expect((await team(first.cookie, another!.id, "GET")).statusCode).toBe(403);
      expect(
        (
          await team(first.cookie, org!.id, "POST", "/invites", {
            email: emails.invited,
            roles: ["implantacao"],
          })
        ).statusCode,
      ).toBe(400);
      const issued = await team(first.cookie, org!.id, "POST", "/invites", {
        email: emails.invited.toUpperCase(),
        roles: ["editor", "sic"],
      });
      expect(issued.statusCode, issued.body).toBe(201);
      expect(sent.at(-1)?.email).toBe(emails.invited);
      expect(issued.json()).toEqual({ id: expect.any(String) });
      const firstLink = inviteLink();
      const list = await team(first.cookie, org!.id, "GET", "/invites");
      expect(list.statusCode, list.body).toBe(200);
      expect(list.json()).toEqual([
        {
          id: issued.json().id,
          email: emails.invited,
          roles: ["editor", "sic"],
          expiresAt: expect.any(String),
        },
      ]);
      expect(
        (await team(second.cookie, another!.id, "POST", "/invites/" + issued.json().id + "/resend"))
          .statusCode,
      ).toBe(404);
      expect(
        (
          await team(first.cookie, org!.id, "POST", "/invites", {
            email: emails.invited,
            roles: ["editor"],
          })
        ).statusCode,
      ).toBe(409);
      const resend = await team(
        first.cookie,
        org!.id,
        "POST",
        "/invites/" + issued.json().id + "/resend",
      );
      expect(resend.statusCode, resend.body).toBe(200);
      const link = inviteLink();
      expect(link.orgId).toBe(org!.id);
      expect(link.token).not.toBe(firstLink.token);
      expect((await invite("inspect", firstLink)).statusCode).toBe(404);
      expect((await invite("inspect", { ...link, orgId: another!.id })).statusCode).toBe(404);
      const preview = await invite("inspect", link);
      expect(preview.json()).toEqual({
        email: emails.invited,
        orgName: "Equipe A",
        existingAccount: false,
        signedIn: false,
      });
      const accepted = await invite("accept", { ...link, password: pass });
      expect(accepted.statusCode, accepted.body).toBe(204);
      expect((await invite("accept", { ...link, password: pass })).statusCode).toBe(404);
      const member = await login(emails.invited);
      expect(member.session).toMatchObject({ selectedOrgId: org!.id, roles: ["editor", "sic"] });
      expect((await team(member.cookie, org!.id, "GET")).statusCode).toBe(403);

      const membershipEdit = await team(
        first.cookie,
        org!.id,
        "PATCH",
        "/members/" + member.session.userId,
        { roles: ["publicador", "sic"] },
      );
      expect(membershipEdit.statusCode, membershipEdit.body).toBe(204);
      const memberView = await web.inject({
        method: "GET",
        url: "/api/admin/session",
        headers: { cookie: member.cookie },
      });
      expect(memberView.json()).toMatchObject({ roles: ["publicador", "sic"] });
      expect(
        (await team(first.cookie, org!.id, "DELETE", "/members/" + adminA!.id)).statusCode,
      ).toBe(409);
      expect(
        (
          await team(first.cookie, org!.id, "PATCH", "/members/" + adminA!.id, {
            roles: ["editor"],
          })
        ).statusCode,
      ).toBe(409);

      expect(
        (
          await team(second.cookie, another!.id, "POST", "/invites", {
            email: emails.invited,
            roles: ["ouvidor"],
          })
        ).statusCode,
      ).toBe(201);
      const otherLink = inviteLink();
      expect((await invite("accept", otherLink, second.cookie)).statusCode).toBe(403);
      expect((await invite("accept", otherLink, member.cookie)).statusCode).toBe(204);
      const revoked = await team(
        first.cookie,
        org!.id,
        "DELETE",
        "/members/" + member.session.userId,
      );
      expect(revoked.statusCode).toBe(204);
      const after = await web.inject({
        method: "GET",
        url: "/api/admin/session",
        headers: { cookie: member.cookie },
      });
      expect(after.json()).toMatchObject({
        selectedOrgId: null,
        orgs: [{ orgId: another!.id, role: "ouvidor" }],
      });

      const cancelled = await team(first.cookie, org!.id, "POST", "/invites", {
        email: "team-revogado@example.test",
        roles: ["editor"],
      });
      const cancelledLink = inviteLink();
      expect(
        (await team(first.cookie, org!.id, "DELETE", "/invites/" + cancelled.json().id)).statusCode,
      ).toBe(204);
      expect((await invite("accept", { ...cancelledLink, password: pass })).statusCode).toBe(404);

      expect(
        (
          await team(first.cookie, org!.id, "POST", "/invites", {
            email: emails.deputy,
            roles: ["admin_org"],
          })
        ).statusCode,
      ).toBe(201);
      expect((await invite("accept", { ...inviteLink(), password: pass })).statusCode).toBe(204);
      const expired = await team(first.cookie, org!.id, "POST", "/invites", {
        email: "team-expirado@example.test",
        roles: ["editor"],
      });
      expect(expired.statusCode).toBe(201);
      const expiredLink = inviteLink();
      await admin!.query(
        "update portal.membership_invite set created_at = now() - interval '8 days', expires_at = now() - interval '1 day' where id = $1",
        [expired.json().id],
      );
      expect((await invite("inspect", expiredLink)).statusCode).toBe(404);
      expect((await invite("accept", { ...expiredLink, password: pass })).statusCode).toBe(404);

      const deputy = await login(emails.deputy);
      const concurrent = await Promise.all([
        team(first.cookie, org!.id, "DELETE", "/members/" + adminA!.id),
        team(deputy.cookie, org!.id, "DELETE", "/members/" + deputy.session.userId),
      ]);
      expect(concurrent.map((response) => response.statusCode).sort()).toEqual([204, 409]);
      await app!.withOrg(org!.id, async (tx) => {
        expect(await verifyAuditChain(tx)).toBe(true);
      });
    } finally {
      mail.mockRestore();
      await web.close();
    }
  }, 30_000);

  it("autentica por cookie, limita a seleção à membership e revoga a sessão", async () => {
    const pass = "senha de fixture do M2a";
    const passwordHash = await hash(pass, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
    const inserted = await owner!.query<{ id: string }>(
      "insert into portal.users (email, password_hash) values ($1,$2) returning id",
      ["fixture@example.test", passwordHash],
    );
    const id = inserted.rows[0]!.id;
    await owner!.query(
      "insert into portal.memberships (user_id,org_id,role) values ($1,$2,'editor')",
      [id, a],
    );
    const origin = "https://painel.example.test";
    const web = await criarApp(
      lerEnv({
        DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app"),
        ADMIN_ORIGIN: origin,
      }),
    );
    await web.init();
    const login = { email: "FIXTURE@example.test", password: pass };
    const endpoint = "/api/admin/session";
    try {
      const publicOrg = await web.inject({
        method: "GET",
        url: "/api/public/orgs/by-host/a.localhost",
      });
      expect(publicOrg.statusCode).toBe(200);
      expect(publicOrg.json()).toEqual({
        orgId: a,
        slug: "demo-a",
        name: expect.any(String),
        theme: {},
      });
      const missing = await web.inject({
        method: "GET",
        url: "/api/public/orgs/by-host/ausente.localhost",
      });
      expect(missing.statusCode).toBe(404);

      const crossOrigin = await web.inject({
        method: "POST",
        url: endpoint + "/login",
        payload: login,
        headers: { origin: "https://outra.example.test" },
      });
      expect(crossOrigin.statusCode).toBe(403);
      const noUser = await web.inject({
        method: "POST",
        url: endpoint + "/login",
        payload: { ...login, email: "sem-conta@example.test" },
        headers: { origin },
      });
      const badPass = await web.inject({
        method: "POST",
        url: endpoint + "/login",
        payload: { ...login, password: "errada" },
        headers: { origin },
      });
      expect(noUser.statusCode).toBe(401);
      expect(noUser.json()).toEqual(badPass.json());

      const response = await web.inject({
        method: "POST",
        url: endpoint + "/login",
        payload: login,
        headers: { origin },
      });
      expect(response.statusCode).toBe(200);
      expect(response.headers["cache-control"]).toBe("no-store");
      const setCookie = String(response.headers["set-cookie"]);
      expect(setCookie).toMatch(/HttpOnly; SameSite=Strict; Secure/);
      const cookie = setCookie.split(";")[0]!;
      const accountUrl = endpoint + "/profile";
      const anonymousProfile = await web.inject({ method: "GET", url: accountUrl });
      expect(anonymousProfile.statusCode).toBe(401);
      const profile = await web.inject({ method: "GET", url: accountUrl, headers: { cookie } });
      expect(profile.statusCode).toBe(200);
      expect(profile.headers["cache-control"]).toBe("no-store");
      expect(profile.json()).toEqual({ email: "fixture@example.test", displayName: null });
      const forbiddenProfile = await web.inject({
        method: "PATCH",
        url: accountUrl,
        headers: { cookie, origin: "https://outra.example.test" },
        payload: { displayName: "Nome inválido" },
      });
      expect(forbiddenProfile.statusCode).toBe(403);
      const wrongScope = await web.inject({
        method: "PATCH",
        url: accountUrl,
        headers: { cookie, origin },
        payload: { displayName: "Nome inválido", userId: id },
      });
      expect(wrongScope.statusCode).toBe(400);
      const updatedProfile = await web.inject({
        method: "PATCH",
        url: accountUrl,
        headers: { cookie, origin },
        payload: { displayName: "  Servidora de Teste  " },
      });
      expect(updatedProfile.statusCode).toBe(200);
      expect(updatedProfile.json()).toEqual({
        email: "fixture@example.test",
        displayName: "Servidora de Teste",
      });
      const restoredProfile = await web.inject({
        method: "GET",
        url: accountUrl,
        headers: { cookie },
      });
      expect(restoredProfile.json()).toEqual(updatedProfile.json());
      expect(response.json()).toEqual({
        userId: id,
        selectedOrgId: a,
        role: "editor",
        orgs: [{ orgId: a, slug: "demo-a", name: "Órgão A", role: "editor" }],
      });
      expect(
        (await owner!.query("select token_hash from portal.sessions where user_id=$1", [id])).rows,
      ).toEqual([{ token_hash: createHash("sha256").update(cookie.split("=")[1]!).digest("hex") }]);

      const select = (orgId: string) =>
        web.inject({
          method: "POST",
          url: endpoint + "/org",
          headers: { origin, cookie },
          payload: { orgId },
        });
      expect((await select(b)).statusCode).toBe(403);
      const selected = await select(a);
      expect(selected.statusCode).toBe(200);
      expect(selected.json()).toMatchObject({ selectedOrgId: a, role: "editor" });

      await owner!.query(
        "update portal.memberships set roles = array['editor', 'publicador'] where user_id = $1 and org_id = $2",
        [id, a],
      );
      const combined = await web.inject({ method: "GET", url: endpoint, headers: { cookie } });
      expect(combined.json()).toMatchObject({
        selectedOrgId: a,
        role: "editor",
        roles: ["editor", "publicador"],
        orgs: [{ orgId: a, role: "editor", roles: ["editor", "publicador"] }],
      });
      const noTeam = await web.inject({
        method: "GET",
        url: "/api/admin/team",
        headers: { cookie },
      });
      expect(noTeam.statusCode).toBe(403);
      await owner!.query(
        "update portal.memberships set roles = array['editor', 'admin_org'] where user_id = $1 and org_id = $2",
        [id, a],
      );
      const team = await web.inject({
        method: "GET",
        url: "/api/admin/team",
        headers: { cookie, "x-portal-org": a },
      });
      expect(team.statusCode).toBe(200);
      expect(team.headers["cache-control"]).toBe("no-store");
      expect(team.json()).toEqual(
        expect.arrayContaining([
          {
            userId: id,
            email: "fixture@example.test",
            displayName: "Servidora de Teste",
            active: true,
            roles: ["editor", "admin_org"],
          },
        ]),
      );
      const otherTeam = await web.inject({
        method: "GET",
        url: "/api/admin/team",
        headers: { cookie, "x-portal-org": b },
      });
      expect(otherTeam.statusCode).toBe(403);
      const { rows: invitationAccess } = await admin!.query(
        "select has_table_privilege('portal_app', 'portal.membership_invite', 'SELECT') as can_select, has_table_privilege('portal_app', 'portal.membership_invite', 'INSERT') as can_insert",
      );
      expect(invitationAccess).toEqual([{ can_select: false, can_insert: false }]);

      await owner!.query("delete from portal.memberships where user_id=$1 and org_id=$2", [id, a]);
      const current = await web.inject({ method: "GET", url: endpoint, headers: { cookie } });
      expect(current.json()).toMatchObject({ selectedOrgId: null, role: null, orgs: [] });
      expect((await select(a)).statusCode).toBe(403);
      expect(
        (await web.inject({ method: "GET", url: accountUrl, headers: { cookie } })).statusCode,
      ).toBe(403);
      expect(
        (
          await web.inject({
            method: "PATCH",
            url: accountUrl,
            headers: { cookie, origin },
            payload: { displayName: "Conta sem vínculo" },
          })
        ).statusCode,
      ).toBe(403);
      expect(
        (
          await web.inject({
            method: "GET",
            url: "/api/admin/site/entries/page",
            headers: { cookie, "x-portal-org": a },
          })
        ).statusCode,
      ).toBe(403);
      const awaiting = await web.inject({
        method: "POST",
        url: endpoint + "/login",
        payload: login,
        headers: { origin },
      });
      expect(awaiting.statusCode).toBe(200);
      expect(awaiting.json()).toEqual({ userId: id, selectedOrgId: null, role: null, orgs: [] });
      await owner!.query(
        "insert into portal.memberships (user_id,org_id,role) values ($1,$2,'editor'), ($1,$3,'publicador')",
        [id, a, b],
      );
      const multiple = await web.inject({
        method: "POST",
        url: endpoint + "/login",
        payload: login,
        headers: { origin },
      });
      expect(multiple.statusCode).toBe(200);
      expect(multiple.json()).toEqual({
        userId: id,
        selectedOrgId: null,
        role: null,
        orgs: [
          { orgId: a, slug: "demo-a", name: "Órgão A", role: "editor" },
          { orgId: b, slug: "demo-b", name: "Órgão B", role: "publicador" },
        ],
      });

      const logout = await web.inject({
        method: "POST",
        url: endpoint + "/logout",
        headers: { origin, cookie },
      });
      expect(logout.statusCode).toBe(204);
      expect(String(logout.headers["set-cookie"])).toContain("Max-Age=0");
      expect(
        (await web.inject({ method: "GET", url: endpoint, headers: { cookie } })).statusCode,
      ).toBe(401);
    } finally {
      await web.close();
    }
  });

  it("limita tentativas por conta e por IP usando o papel portal_app", async () => {
    const bucket = (value: string) => createHash("sha256").update(value).digest("hex");
    const counter = app!.identity.consumeLoginAttempt;
    for (let i = 0; i < 5; i++) {
      expect(await counter(bucket("ip-" + i), bucket("conta-limitada"))).toBe(true);
    }
    expect(await counter(bucket("ip-distinto"), bucket("conta-limitada"))).toBe(false);
    for (let i = 0; i < 30; i++) {
      expect(await counter(bucket("ip-limitado"), bucket("conta-" + i))).toBe(true);
    }
    expect(await counter(bucket("ip-limitado"), bucket("conta-nova"))).toBe(false);
  });

  it("entrega a revalidação após o commit e descarta o job junto com o rollback", async () => {
    const token = "credencial-de-teste-de-revalidacao";
    const publications: unknown[] = [];
    const listener = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk);
      if (
        req.method !== "POST" ||
        req.url !== "/api/revalidate" ||
        req.headers.authorization !== "Bearer " + token
      ) {
        res.writeHead(401).end();
        return;
      }
      publications.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      res.writeHead(204).end();
    });
    listener.listen(0, "127.0.0.1");
    await once(listener, "listening");
    const address = listener.address();
    if (!address || typeof address === "string") throw new Error("Endereço de teste ausente.");
    const web = await criarApp(
      lerEnv({
        DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app"),
        SITE_REVALIDATION_ORIGIN: "http://127.0.0.1:" + address.port,
        SITE_REVALIDATION_TOKEN: token,
      }),
    );
    try {
      await web.init();
      const queue = web.get(RevalidationQueue);
      const publication = { orgId: a, kind: "news", slug: "fila-confirmada" } as const;
      await expect(
        app!.withOrg(b, async (tx) => {
          await queue.enqueue(tx, { ...publication, orgId: b, slug: "fila-revertida" });
          throw new Error("rollback");
        }),
      ).rejects.toThrow("rollback");
      expect(
        await rawApp!.query(
          "select has_schema_privilege(current_user, $1, 'CREATE') as can_create",
          [queueSchema],
        ),
      ).toMatchObject({ rows: [{ can_create: false }] });
      expect(
        await rawApp!.query(
          "select id from portal_queue.job where name = $1 and data->>'slug' = 'fila-revertida'",
          [queueName],
        ),
      ).toMatchObject({ rowCount: 0 });
      await app!.withOrg(a, (tx) => queue.enqueue(tx, publication));
      await expect.poll(() => publications, { timeout: 4500 }).toEqual([publication]);
    } finally {
      await web.close();
      await new Promise<void>((resolve) => listener.close(() => resolve()));
    }
  }, 15_000);

  it("isola a publicação editorial, grava histórico e detecta alteração da trilha", async () => {
    const pass = "credencial local da fixture";
    const secret = await hash(pass);
    const users = await owner!.query<{ id: string; email: string }>(
      "insert into portal.users (email, password_hash) values ('editor-site@example.test',$1),('admin-site@example.test',$1),('publicador-site@example.test',$1),('implantacao-site@example.test',$1) returning id,email",
      [secret],
    );
    for (const user of users.rows) {
      const role = user.email.split("-")[0];
      await owner!.query("insert into portal.memberships (user_id,org_id,role) values ($1,$2,$3)", [
        user.id,
        a,
        role,
      ]);
    }
    const storage = await mkdtemp(join(tmpdir(), "mencer-site-test-"));
    const origin = "http://127.0.0.1:5173";
    const web = await criarApp(
      lerEnv({
        DATABASE_URL: roleUrl(server!.getConnectionUri(), "portal_app"),
        API_STORAGE_DIR: storage,
        ADMIN_ORIGIN: origin,
      }),
    );
    const entries = "/api/admin/site/entries";
    const publicA = "/api/public/site/a.localhost";
    const publicB = "/api/public/site/b.localhost";
    const body = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Conteúdo de teste" }] }],
    };
    const login = async (email: string) => {
      const response = await web.inject({
        method: "POST",
        url: "/api/admin/session/login",
        headers: { origin },
        payload: { email, password: pass },
      });
      expect(response.statusCode).toBe(200);
      return String(response.headers["set-cookie"]).split(";")[0]!;
    };
    const switchToA = (cookie: string) =>
      web.inject({
        method: "POST",
        url: "/api/admin/session/org",
        headers: { origin, cookie },
        payload: { orgId: a },
      });
    const get = (url: string) => web.inject({ method: "GET", url });
    const search = (origin: string, q: string) =>
      get(origin + "/search?q=" + encodeURIComponent(q));
    await web.init();
    try {
      expect((await get(entries + "/page")).statusCode).toBe(401);
      const editor = await login("editor-site@example.test");
      const publisher = await login("admin-site@example.test");
      const publicador = await login("publicador-site@example.test");
      const implantacao = await login("implantacao-site@example.test");
      expect(
        (await web.inject({ method: "GET", url: entries + "/page", headers: { cookie: editor } }))
          .statusCode,
      ).toBe(200);
      expect((await switchToA(editor)).statusCode).toBe(200);
      expect((await switchToA(publisher)).statusCode).toBe(200);
      expect((await switchToA(publicador)).statusCode).toBe(200);
      expect((await switchToA(implantacao)).statusCode).toBe(200);

      const create = (payload: Record<string, unknown>, withOrigin = true) =>
        web.inject({
          method: "POST",
          url: entries,
          headers: withOrigin ? { cookie: editor, origin } : { cookie: editor },
          payload,
        });
      const pageDraft = {
        slug: "institucional",
        payload: { kind: "page", title: "Institucional", body },
      };
      expect((await create(pageDraft, false)).statusCode).toBe(403);
      const created = await create(pageDraft);
      expect(created.statusCode).toBe(201);
      const page = adminSiteEntrySchema.parse(created.json());
      expect((await create(pageDraft)).statusCode).toBe(409);
      const childRes = await create({
        parentId: page.id,
        slug: "historia",
        payload: { kind: "page", title: "História", body },
      });
      expect(childRes.statusCode).toBe(201);
      const child = adminSiteEntrySchema.parse(childRes.json());
      expect(child.parentId).toBe(page.id);

      const extras = [
        {
          slug: "principal",
          payload: { kind: "menu", title: "Menu", links: [{ label: "Início", href: "/" }] },
        },
        {
          slug: "financas",
          payload: {
            kind: "org-unit",
            title: "Finanças",
            responsible: "Equipe",
            address: "Centro",
            hours: "8h",
            contact: "recepção",
          },
        },
        {
          slug: "protocolo",
          payload: {
            kind: "service",
            title: "Protocolo",
            requirements: "Documento",
            steps: "Enviar",
            deadline: "5 dias",
            channel: "Balcão",
            cost: "Gratuito",
          },
        },
      ];
      for (const extra of extras) expect((await create(extra)).statusCode).toBe(201);

      const image =
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=";
      const upload = await web.inject({
        method: "POST",
        url: "/api/admin/site/media",
        headers: { origin, cookie: editor },
        payload: { type: "image/png", base64: image },
      });
      expect(upload.statusCode).toBe(201);
      const assetId: string = upload.json().assetId;
      const appearancePath = "/api/admin/appearance";
      const sendCrest = (cookie: string) =>
        web.inject({
          method: "POST",
          url: appearancePath + "/crest",
          headers: { origin, cookie },
          payload: {
            type: "image/svg+xml",
            base64: Buffer.from(
              '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8"/></svg>',
            ).toString("base64"),
          },
        });
      // Brasão e marca só pelo perfil de implantação da Mencer (V8, 30/11/2026).
      expect((await sendCrest(publisher)).statusCode).toBe(403);
      const crest = await sendCrest(implantacao);
      expect(crest.statusCode).toBe(201);
      const crestId: string = crest.json().assetId;
      expect((await get(publicA + "/media/" + crestId)).statusCode).toBe(404);
      const publicAppearance = "/api/public/appearance/";
      expect((await get(publicAppearance + "a.localhost")).json()).toMatchObject({
        configured: false,
      });
      expect(
        (await web.inject({ method: "GET", url: appearancePath, headers: { cookie: editor } }))
          .statusCode,
      ).toBe(200);
      // O editor lê a aparência (marca e cor no painel), mas não salva.
      expect(
        (
          await web.inject({
            method: "PATCH",
            url: appearancePath,
            headers: { origin, cookie: editor },
            payload: { revision: 0, appearance: aparenciaPadrao() },
          })
        ).statusCode,
      ).toBe(403);
      // A prefeitura (admin) não muda cores nem brasão: o servidor mantém a identidade.
      const byAdmin = await web.inject({
        method: "PATCH",
        url: appearancePath,
        headers: { origin, cookie: publisher },
        payload: {
          revision: 0,
          appearance: {
            ...aparenciaPadrao(),
            capa: "ilustracao",
            corPrincipal: "#ff0000",
            brasao: { assetId: crestId },
          },
        },
      });
      expect(byAdmin.statusCode).toBe(200);
      const adminDraft = adminAppearanceSchema.parse(byAdmin.json());
      expect(adminDraft.draft).toMatchObject({ capa: "ilustracao", corPrincipal: "#2a6fb0" });
      expect(adminDraft.draft.brasao).toBeUndefined();
      const saved = await web.inject({
        method: "PATCH",
        url: appearancePath,
        headers: { origin, cookie: implantacao },
        payload: {
          revision: adminDraft.revision,
          appearance: { ...adminDraft.draft, brasao: { assetId: crestId } },
        },
      });
      expect(saved.statusCode).toBe(200);
      const appearance = adminAppearanceSchema.parse(saved.json());
      expect(appearance.revision).toBe(2);
      expect((await get(publicAppearance + "a.localhost")).json()).toMatchObject({
        configured: false,
      });
      const madePublic = await web.inject({
        method: "POST",
        url: appearancePath + "/publish",
        headers: { origin, cookie: publisher },
        payload: { revision: appearance.revision },
      });
      expect(madePublic.statusCode).toBe(200);
      const publicCrest = await get(publicA + "/media/" + crestId);
      expect(publicCrest.statusCode).toBe(200);
      expect(publicCrest.headers["content-type"]).toBe("image/svg+xml");
      expect(publicCrest.headers["content-security-policy"]).toContain("sandbox");
      expect((await get(publicB + "/media/" + crestId)).statusCode).toBe(404);
      expect((await get(publicAppearance + "a.localhost")).json()).toMatchObject({
        configured: true,
        appearance: { capa: "ilustracao", brasao: { assetId: crestId } },
      });
      expect((await get(publicAppearance + "b.localhost")).json()).toMatchObject({
        configured: false,
      });
      const stale = await web.inject({
        method: "POST",
        url: appearancePath + "/publish",
        headers: { origin, cookie: publisher },
        payload: { revision: appearance.revision },
      });
      expect(stale.statusCode).toBe(409);
      const previewUrl = "/api/admin/site/media/" + assetId;
      expect((await get(previewUrl)).statusCode).toBe(401);
      const preview = await web.inject({
        method: "GET",
        url: previewUrl,
        headers: { cookie: editor, "x-portal-org": a },
      });
      expect(preview.statusCode).toBe(200);
      expect(preview.headers["cache-control"]).toBe("no-store");
      expect(preview.rawPayload).toEqual(Buffer.from(image, "base64"));
      const foreignScope = await web.inject({
        method: "GET",
        url: previewUrl,
        headers: { cookie: editor, "x-portal-org": b },
      });
      expect(foreignScope.statusCode).toBe(403);
      expect((await get(publicA + "/media/" + assetId)).statusCode).toBe(404);
      const newsDraft = {
        slug: "noticia",
        payload: {
          kind: "news",
          title: "Notícia",
          body,
          image: { assetId, alt: "Ilustração de teste" },
        },
      };
      expect(
        (
          await create({
            ...newsDraft,
            payload: { ...newsDraft.payload, image: { assetId, alt: "" } },
          })
        ).statusCode,
      ).toBe(400);
      const newsResponse = await create(newsDraft);
      expect(newsResponse.statusCode).toBe(201);
      const news = adminSiteEntrySchema.parse(newsResponse.json());
      expect((await get(publicA + "/page/institucional")).statusCode).toBe(404);
      expect((await search(publicA, "conteúdos")).json()).toEqual([]);

      const transition = (
        id: string,
        action: "submit" | "publish" | "unpublish",
        revision: number,
        cookie: string,
      ) =>
        web.inject({
          method: "POST",
          url: entries + "/" + id + "/" + action,
          headers: { origin, cookie },
          payload: { revision },
        });
      expect((await transition(page.id, "publish", page.revision, publisher)).statusCode).toBe(409);
      for (const entry of [page, news, child])
        expect((await transition(entry.id, "submit", entry.revision, editor)).statusCode).toBe(200);
      expect((await transition(page.id, "publish", page.revision + 1, editor)).statusCode).toBe(
        403,
      );
      expect(
        (await transition(child.id, "publish", child.revision + 1, publisher)).statusCode,
      ).toBe(409);
      const published = await Promise.all(
        [page, news].map((entry) => transition(entry.id, "publish", entry.revision + 1, publisher)),
      );
      expect(published.map((response) => response.statusCode)).toEqual([200, 200]);
      expect(
        (await transition(child.id, "publish", child.revision + 1, publisher)).statusCode,
      ).toBe(200);
      const live = await get(publicA + "/news/noticia");
      expect(publicSiteEntrySchema.parse(live.json())).toMatchObject({
        payload: { title: "Notícia" },
      });
      expect((await get(publicB + "/news/noticia")).statusCode).toBe(404);
      expect((await get(publicA + "/news?org=" + b)).statusCode).toBe(404);
      expect((await search(publicA, "noticia")).json()).toEqual([
        expect.objectContaining({ id: news.id, kind: "news", title: "Notícia" }),
      ]);
      expect((await search(publicA, "conteúdos")).json()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: news.id }),
          expect.objectContaining({ id: page.id }),
        ]),
      );
      expect((await search(publicB, "noticia")).json()).toEqual([]);

      const service = adminSiteEntrySchema.parse(
        (
          await create({
            slug: "segunda-via-iptu",
            payload: {
              kind: "service",
              title: "2ª via do IPTU",
              requirements: "Inscrição imobiliária",
              steps: "Consulte a guia",
              deadline: "No atendimento",
              channel: "Balcão",
              cost: "Gratuito",
            },
          })
        ).json(),
      );
      expect((await search(publicA, "segunda via")).json()).toEqual([]);
      expect((await transition(service.id, "submit", service.revision, editor)).statusCode).toBe(
        200,
      );
      expect((await search(publicA, "segunda via")).json()).toEqual([]);
      expect(
        (await transition(service.id, "publish", service.revision + 1, publisher)).statusCode,
      ).toBe(200);
      const searchResult = [expect.objectContaining({ id: service.id, kind: "service" })];
      expect((await search(publicA, "segunda via")).json()).toEqual(searchResult);
      expect((await search(publicA, "inscricao imobiliaria")).json()).toEqual(searchResult);
      expect((await search(publicB, "segunda via")).json()).toEqual([]);
      expect(
        (await transition(service.id, "unpublish", service.revision + 2, publicador)).statusCode,
      ).toBe(200);
      expect((await search(publicA, "segunda via")).json()).toEqual([]);

      const media = await get(publicA + "/media/" + assetId);
      expect(media.headers["content-type"]).toBe("image/png");
      expect(media.rawPayload).toEqual(Buffer.from(image, "base64"));
      expect((await get(publicB + "/media/" + assetId)).statusCode).toBe(404);

      const patch = (revision: number) =>
        web.inject({
          method: "PATCH",
          url: entries + "/" + page.id,
          headers: { origin, cookie: editor },
          payload: { revision, payload: { ...pageDraft.payload, title: "Rascunho novo" } },
        });
      expect((await patch(page.revision)).statusCode).toBe(409);
      const newDraft = await patch(page.revision + 2);
      expect(newDraft.statusCode).toBe(200);
      expect((await get(publicA + "/page/institucional")).json()).toMatchObject({
        payload: { title: "Institucional" },
      });
      expect(await app!.withOrg(a, verifyAuditChain)).toBe(true);
      expect((await search(publicA, "rascunho")).json()).toEqual([]);
      const revision = adminSiteEntrySchema.parse(newDraft.json()).revision;
      expect((await transition(page.id, "submit", revision, editor)).statusCode).toBe(200);
      expect((await transition(page.id, "publish", revision + 1, publisher)).statusCode).toBe(200);
      const versions = await web.inject({
        method: "GET",
        url: entries + "/" + page.id + "/versions",
        headers: { cookie: editor },
      });
      expect(
        versions.json().map((version: unknown) => siteVersionSchema.parse(version).payload.title),
      ).toEqual(["Rascunho novo", "Institucional"]);
      const audit = await web.inject({
        method: "GET",
        url: entries + "/" + page.id + "/audit",
        headers: { cookie: publisher },
      });
      expect(audit.json().map((event: { action: string }) => event.action)).toEqual([
        "site.publish",
        "site.submit",
        "site.edit",
        "site.publish",
        "site.submit",
        "site.create",
      ]);

      const publishedNews = adminSiteEntrySchema.parse(published[1]!.json());
      const newsUrl = publicA + "/news/noticia";
      const mediaUrl = publicA + "/media/" + assetId;
      const publishedPage = adminSiteEntrySchema.parse(
        (
          await web.inject({
            method: "GET",
            url: entries + "/page",
            headers: { cookie: editor },
          })
        )
          .json()
          .find((entry: { id: string }) => entry.id === page.id),
      );
      expect(
        (await transition(page.id, "unpublish", publishedPage.revision, publisher)).statusCode,
      ).toBe(409);
      expect(
        (await transition(news.id, "unpublish", publishedNews.revision, editor)).statusCode,
      ).toBe(403);
      expect(
        (await transition(news.id, "unpublish", publishedNews.revision - 1, publisher)).statusCode,
      ).toBe(409);

      const shared = adminSiteEntrySchema.parse(
        (await create({ ...newsDraft, slug: "noticia-compartilhada" })).json(),
      );
      expect((await transition(shared.id, "submit", shared.revision, editor)).statusCode).toBe(200);
      expect(
        (await transition(shared.id, "publish", shared.revision + 1, publisher)).statusCode,
      ).toBe(200);

      const withdrawn = await transition(news.id, "unpublish", publishedNews.revision, publicador);
      expect(withdrawn.statusCode).toBe(200);
      const draft = adminSiteEntrySchema.parse(withdrawn.json());
      expect(draft).toMatchObject({
        revision: publishedNews.revision + 1,
        state: "draft",
        publishedAt: null,
        payload: newsDraft.payload,
      });
      expect((await get(newsUrl)).statusCode).toBe(404);
      expect((await search(publicA, "noticia")).json()).toEqual([
        expect.objectContaining({ id: shared.id }),
      ]);
      expect((await get(publicA + "/news")).json()).toEqual([
        expect.objectContaining({ slug: "noticia-compartilhada" }),
      ]);
      expect((await get(mediaUrl)).statusCode).toBe(200);
      expect(
        (await transition(shared.id, "unpublish", shared.revision + 2, publisher)).statusCode,
      ).toBe(200);
      expect((await get(mediaUrl)).statusCode).toBe(404);
      expect((await get(publicA + "/news")).json()).toEqual([]);
      expect(await app!.withOrg(a, verifyAuditChain)).toBe(true);

      expect((await transition(news.id, "submit", draft.revision, editor)).statusCode).toBe(200);
      expect((await transition(news.id, "publish", draft.revision + 1, publisher)).statusCode).toBe(
        200,
      );
      expect((await get(newsUrl)).statusCode).toBe(200);

      // Ninguém publica o que ele mesmo enviou (decisão do fundador, 30/11/2026):
      // o admin envia e não consegue publicar; o publicador publica.
      const ownDraft = await web.inject({
        method: "POST",
        url: entries,
        headers: { cookie: publisher, origin },
        payload: { slug: "aviso-proprio", payload: { kind: "page", title: "Aviso", body } },
      });
      expect(ownDraft.statusCode).toBe(201);
      const own = adminSiteEntrySchema.parse(ownDraft.json());
      const sent = await transition(own.id, "submit", own.revision, publisher);
      expect(adminSiteEntrySchema.parse(sent.json()).submittedBy).not.toBeNull();
      const blocked = await transition(own.id, "publish", own.revision + 1, publisher);
      expect(blocked.statusCode).toBe(403);
      expect(blocked.json().message).toContain("Quem enviou para revisão não pode publicar");
      expect((await transition(own.id, "publish", own.revision + 1, publicador)).statusCode).toBe(
        200,
      );

      const newsVersions = await web.inject({
        method: "GET",
        url: entries + "/" + news.id + "/versions",
        headers: { cookie: editor },
      });
      expect(
        newsVersions.json().map((version: unknown) => siteVersionSchema.parse(version).version),
      ).toEqual([2, 1]);
      const newsAudit = await web.inject({
        method: "GET",
        url: entries + "/" + news.id + "/audit",
        headers: { cookie: publisher },
      });
      expect(newsAudit.json().slice(0, 4)).toEqual([
        expect.objectContaining({
          action: "site.publish",
          publishedVersion: 2,
          publishedHash: expect.stringMatching(/^[0-9a-f]{64}$/),
        }),
        expect.objectContaining({ action: "site.submit" }),
        expect.objectContaining({ action: "site.unpublish" }),
        expect.objectContaining({
          action: "site.publish",
          publishedVersion: 1,
          publishedHash: expect.stringMatching(/^[0-9a-f]{64}$/),
        }),
      ]);

      const actorId = users.rows[0]!.id;
      const writes: Array<(tx: OrgTransaction) => Promise<unknown>> = [
        (tx) =>
          tx.insert(siteEntries).values({
            orgId: a,
            kind: "page",
            slug: "escopo-invalido",
            draft: page.payload,
          }),
        (tx) =>
          tx.insert(siteVersions).values({
            orgId: a,
            entryId: page.id,
            version: 100,
            payload: page.payload,
            publishedAt: new Date(),
            actorId,
          }),
        (tx) => tx.insert(siteAssets).values({ orgId: a, mediaType: "image/png", size: 8 }),
        (tx) =>
          tx.insert(auditEvents).values({
            orgId: a,
            sequence: 100,
            objectId: page.id,
            actorId,
            action: "teste",
            occurredAt: new Date(),
            ip: "127.0.0.1",
            hash: "a".repeat(64),
          }),
      ];
      for (const table of [siteEntries, siteVersions, siteAssets, auditEvents]) {
        expect(await app!.withOrg(b, async (tx) => tx.select().from(table))).toEqual([]);
      }
      for (const write of writes) {
        await expect(app!.withOrg(b, write)).rejects.toMatchObject({ cause: { code: "42501" } });
      }
      const grants = await rawApp!.query(
        "select has_table_privilege(current_user, 'portal.audit_events', 'UPDATE,DELETE,TRUNCATE') as writable",
      );
      expect(grants.rows).toEqual([{ writable: false }]);
      expect(await app!.withOrg(a, verifyAuditChain)).toBe(true);
      const textPath = "{body,content,0,content,0,text}";
      const forgedText = "Texto adulterado";
      await admin!.query(
        "update portal.site_entries set published=jsonb_set(published,$2,to_jsonb($3::text),false) where id=$1",
        [news.id, textPath, forgedText],
      );
      expect(await app!.withOrg(a, verifyAuditChain)).toBe(false);
      await admin!.query("update portal.site_entries set published=$2 where id=$1", [
        news.id,
        news.payload,
      ]);
      expect(await app!.withOrg(a, verifyAuditChain)).toBe(true);
      await admin!.query(
        "update portal.site_versions set payload=jsonb_set(payload,$2,to_jsonb($3::text),false) where entry_id=$1 and version=1",
        [news.id, textPath, forgedText],
      );
      expect(await app!.withOrg(a, verifyAuditChain)).toBe(false);
      await admin!.query(
        "update portal.site_versions set payload=$2 where entry_id=$1 and version=1",
        [news.id, news.payload],
      );
      expect(await app!.withOrg(a, verifyAuditChain)).toBe(true);

      // A migração mantém o formato do hash de eventos gravados antes dela.
      const legacyTime = new Date("2026-11-30T12:00:00.000Z");
      const legacyHash = createHash("sha256")
        .update(
          JSON.stringify([
            b,
            1,
            b,
            actorId,
            "site.media.upload",
            legacyTime.toISOString(),
            "127.0.0.1",
            null,
            null,
            null,
          ]),
        )
        .digest("hex");
      await admin!.query(
        "insert into portal.audit_events (org_id,sequence,object_id,actor_id,action,occurred_at,ip,hash) values ($1,1,$1,$2,'site.media.upload',$3,'127.0.0.1',$4)",
        [b, actorId, legacyTime, legacyHash],
      );
      expect(await app!.withOrg(b, verifyAuditChain)).toBe(true);
      await admin!.query(
        "update portal.audit_events set action='alterado' where org_id=$1 and sequence=1",
        [a],
      );
      expect(await app!.withOrg(a, verifyAuditChain)).toBe(false);
    } finally {
      await web.close();
      await rm(storage, { recursive: true, force: true });
    }
  }, 30_000);
});
