import { orgModules } from "../src/platform/db/schema/orgs.ts";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { hash, verify } from "@node-rs/argon2";
import { sql } from "drizzle-orm";
import pg from "pg";
import { z } from "zod";
import {
  createEntry,
  listAdminEntries,
  publishEntry,
  submitEntry,
} from "../src/modules/site/site-content.ts";
import {
  publishLoad,
  readPublishedScopes,
  stageSiga,
} from "../src/modules/transparency/publication.ts";
import type { AdminContext } from "../src/platform/auth/admin-access.ts";
import { createDatabaseAccess } from "../src/platform/db/with-org.ts";
import { primaryEntries, secondaryEntries, type DemoEntry } from "./demo-content.ts";
import { pastaMidia, seedAparencia, seedPapeis } from "./demo-aparencia.ts";
import { exerciciosD1, remessaD1 } from "./demo-siga.ts";

const credentialsDir = new URL("../.local/", import.meta.url);
const credentials = new URL("m2a-demo.txt", credentialsDir);
const email = "m2a-demo@portal.example";
const tenants = [
  {
    slug: "demo",
    name: "Prefeitura Municipal de Demonstração",
    hosts: ["localhost", "demo.localhost"],
    color: "#2a6fb0",
    entries: primaryEntries,
  },
  {
    slug: "isolamento",
    name: "Prefeitura Fictícia de Isolamento",
    hosts: ["isolamento.localhost"],
    color: "#2a6fb0",
    entries: secondaryEntries,
  },
] as const;
loadEnvFile(fileURLToPath(new URL("../../../infra/.env", import.meta.url)));
const env = z
  .object({
    PORTAL_OWNER_PASSWORD: z.string().min(16),
    PORTAL_APP_PASSWORD: z.string().min(16),
  })
  .parse(process.env);

function localDatabase(role: string, password: string) {
  const url = new URL("postgresql://127.0.0.1:5432/portal");
  url.username = role;
  url.password = password;
  return url.href;
}

async function localCredential() {
  await mkdir(credentialsDir, { recursive: true });
  const generated = randomBytes(24).toString("hex");
  try {
    await writeFile(credentials, email + "\n" + generated + "\n", { flag: "wx", mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  const [storedEmail, password] = (await readFile(credentials, "utf8")).trim().split(/\r?\n/);
  if (storedEmail !== email || !password || !/^[a-f0-9]{48}$/.test(password)) {
    throw new Error("O arquivo de credenciais da demonstração não está no formato do seed.");
  }
  return password;
}

async function seedContent(
  access: Awaited<ReturnType<typeof createDatabaseAccess>>,
  context: AdminContext,
  entries: readonly DemoEntry[],
  publicador: string,
) {
  return access.withOrg(context.orgId, async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(14720, hashtext(${context.orgId}))`);
    const found = new Map<string, string>();
    for (const kind of new Set(entries.map(({ payload }) => payload.kind))) {
      for (const entry of await listAdminEntries(tx, kind))
        found.set(kind + ":" + entry.slug, entry.id);
    }
    let inserted = 0;
    for (const { parentSlug, ...input } of entries) {
      const key = input.payload.kind + ":" + input.slug;
      if (found.has(key)) continue;
      const parentId = parentSlug ? found.get(input.payload.kind + ":" + parentSlug) : undefined;
      if (parentSlug && !parentId) throw new Error("Conteúdo pai ausente no seed: " + parentSlug);
      const draft = await createEntry(tx, context, { ...input, parentId });
      const review = await submitEntry(tx, context, draft.id, draft.revision);
      // Quem envia não publica: o publicador da demonstração aprova.
      await publishEntry(
        tx,
        { ...context, userId: publicador, role: "publicador" },
        review.id,
        review.revision,
      );
      found.set(key, draft.id);
      inserted++;
    }
    return inserted;
  });
}

/**
 * Série histórica do D1 (roteiro, critérios 3.1 e 4.1): a Edição envia e a
 * Publicação efetiva uma carga por exercício. Só roda em órgão sem nenhuma
 * publicação de transparência, para não reescrever o que o ensaio publicou.
 * A competência 11/2026 fica de fora: é a remessa conferida ao vivo no roteiro.
 */
async function seedSerieD1(
  access: Awaited<ReturnType<typeof createDatabaseAccess>>,
  orgId: string,
  editora: string,
  publicador: string,
) {
  return access.withOrg(orgId, async (tx) => {
    if ((await readPublishedScopes(tx)).length > 0) return 0;
    const base = { orgId, ip: "127.0.0.1" };
    for (const exercicio of exerciciosD1) {
      const { files, scopes } = remessaD1(exercicio);
      const preview = await stageSiga(
        tx,
        { ...base, userId: editora, role: "editor" },
        files,
        scopes,
      );
      await publishLoad(
        tx,
        { ...base, userId: publicador, role: "publicador" },
        preview.loadId,
        preview.loadHash,
      );
    }
    return exerciciosD1.length;
  });
}

const owner = new pg.Client({
  connectionString: localDatabase("portal_owner", env.PORTAL_OWNER_PASSWORD),
});
const access = await createDatabaseAccess(localDatabase("portal_app", env.PORTAL_APP_PASSWORD));
try {
  await owner.connect();
  await owner.query("begin");
  // Only the two reserved local tenants and the generated demo account can be provisioned.
  await owner.query("select pg_advisory_xact_lock(14720, 28)");
  const password = await localCredential();
  const existing = (
    await owner.query<{ id: string; password_hash: string; active: boolean }>(
      "select id,password_hash,active from portal.users where email=$1",
      [email],
    )
  ).rows[0];
  if (existing && (!existing.active || !(await verify(existing.password_hash, password)))) {
    throw new Error("A conta existente não corresponde à credencial da demonstração.");
  }
  const account =
    existing ??
    (
      await owner.query<{ id: string }>(
        "insert into portal.users (email, password_hash, display_name) values ($1,$2,$3) returning id",
        [email, await hash(password), "Marina Santos"],
      )
    ).rows[0];
  if (account)
    await owner.query(
      "update portal.users set display_name=$2 where id=$1 and display_name is null",
      [account.id, "Marina Santos"],
    );
  if (!account) throw new Error("Conta de demonstração indisponível.");
  const orgs = [];
  for (const tenant of tenants) {
    await owner.query(
      "insert into portal.orgs (slug, name, theme) values ($1,$2,$3) on conflict (slug) do nothing",
      [tenant.slug, tenant.name, { primary: tenant.color }],
    );
    const org = (
      await owner.query<{ id: string; name: string }>(
        "select id,name from portal.orgs where slug=$1",
        [tenant.slug],
      )
    ).rows[0];
    if (!org || org.name !== tenant.name)
      throw new Error("Identificador de demonstração já está em uso: " + tenant.slug);
    for (const host of tenant.hosts) {
      await owner.query(
        "insert into portal.org_domains (host, org_id) values ($1,$2) on conflict (host) do nothing",
        [host, org.id],
      );
      const mapping = await owner.query(
        "select 1 from portal.org_domains where host=$1 and org_id=$2",
        [host, org.id],
      );
      if (!mapping.rowCount) throw new Error("Domínio de demonstração já está em uso: " + host);
    }
    await owner.query(
      "insert into portal.memberships (user_id,org_id,role) values ($1,$2,'admin') on conflict do nothing",
      [account.id, org.id],
    );
    orgs.push({ ...tenant, orgId: org.id });
  }
  const papeis = await seedPapeis(
    owner,
    orgs.map((org) => org.orgId),
  );
  await owner.query("commit");
  for (const tenant of orgs) {
    const inserted = await seedContent(
      access,
      { orgId: tenant.orgId, userId: account.id, role: "admin", ip: "127.0.0.1" },
      tenant.entries,
      papeis.publicador!,
    );
    console.log(tenant.slug + ": " + inserted + " novos itens fictícios.");
    if (tenant.slug === "demo") {
      const gravada = await seedAparencia(
        access,
        { orgId: tenant.orgId, userId: account.id, role: "implantacao", ip: "127.0.0.1" },
        pastaMidia(process.env.API_STORAGE_DIR),
      );
      if (gravada) console.log("demo: aparência da V8 publicada (marca fictícia, azul e coral).");
      // D1: módulo de transparência ativo na demonstração (rotas /transparencia/...).
      await access.withOrg(tenant.orgId, (tx) =>
        tx
          .insert(orgModules)
          .values(
            [
              "transparencia",
              "esic",
              "acesso-informacao",
              "ouvidoria",
              "diario-oficial",
              "licitacoes-e-contratos",
              "protocolo",
            ].map((module) => ({
              orgId: tenant.orgId,
              module,
            })),
          )
          .onConflictDoNothing(),
      );
      console.log("demo: módulos de transparência e e-SIC ativos.");
      const series = await seedSerieD1(access, tenant.orgId, papeis.editor!, papeis.publicador!);
      if (series)
        console.log(
          "demo: série SIGA fictícia de 2022 a 2025 e jan/2026 publicada (" + series + " cargas).",
        );
    }
  }
  console.log("Credencial local do painel: apps/api/.local/m2a-demo.txt");
  console.log(
    "Contas por papel (editora, publicador, implantação e SIC): apps/api/.local/m2a-demo-papeis.txt",
  );
} finally {
  await Promise.all([owner.end(), access.close()]);
}
