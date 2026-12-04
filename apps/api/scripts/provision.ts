import { randomBytes } from "node:crypto";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { verify } from "@node-rs/argon2";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { z } from "zod";
import { lerEnv } from "../src/env.ts";
import { appendAudit } from "../src/modules/audit/index.ts";
import { deliverLocalInvite } from "../src/modules/identity/invite-mail.ts";
import { digest } from "../src/platform/auth/session.ts";
import * as schema from "../src/platform/db/schema/orgs.ts";
import type { OrgTransaction } from "../src/platform/db/with-org.ts";

const slug = z
  .string()
  .min(1)
  .max(63)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const orgName = z
  .string()
  .trim()
  .min(2)
  .max(180)
  .refine((name) => !/[\p{Cc}]/u.test(name));
const host = z.string().trim().toLowerCase().max(253).pipe(z.hostname());
const moduleName = z.enum([
  "transparencia",
  "esic",
  "acesso-informacao",
  "ouvidoria",
  "diario-oficial",
  "licitacoes-e-contratos",
  "protocolo",
]);
const createOptions = z.strictObject({
  slug,
  nome: orgName,
  host: z.array(host).min(1),
  modulo: z.array(moduleName).default([]),
  operador: email,
});
const inviteOptions = z.strictObject({
  slug,
  email,
  operador: email,
  reenviar: z.boolean().default(false),
});
const listOptions = z.strictObject({ operador: email, slug: slug.optional() });

const usage = [
  "pnpm admin:create-org --slug <slug> --nome <nome> --host <domínio> [--host <domínio>] [--modulo <módulo>] --operador <e-mail>",
  "pnpm admin:invite-admin --slug <slug> --email <e-mail indicado> --operador <e-mail> [--reenviar]",
  "pnpm admin:list-orgs --operador <e-mail> [--slug <slug>]",
].join("\n");

class ProvisioningError extends Error {}

function validated<T>(validator: z.ZodType<T>, input: unknown): T {
  const result = validator.safeParse(input);
  if (!result.success) {
    throw new ProvisioningError(
      "Confira as opções: " +
        result.error.issues.map((issue) => issue.path.join(".") || "comando").join(", ") +
        ".\n" +
        usage,
    );
  }
  return result.data;
}

function uniqueSorted(items: string[]) {
  return [...new Set(items)].sort();
}

async function scope(tx: OrgTransaction, id: string) {
  await tx.execute(sql`select set_config('app.org_id', ${id}, true)`);
}

async function scopedConfig(tx: OrgTransaction, id: string) {
  const hosts = await tx.execute<{ host: string }>(
    sql`select host from portal.org_domains where org_id = ${id} order by host`,
  );
  const modules = await tx.execute<{ module: string }>(
    sql`select module from portal.org_modules where org_id = ${id} and enabled order by module`,
  );
  return {
    hosts: hosts.rows.map((row) => row.host),
    modules: modules.rows.map((row) => row.module),
  };
}

async function provision(
  tx: OrgTransaction,
  actor: string,
  options: z.infer<typeof createOptions>,
) {
  const hosts = uniqueSorted(options.host);
  const modules = uniqueSorted(options.modulo);
  const {
    rows: [created],
  } = await tx.execute<{ id: string }>(sql`
    insert into portal.orgs (slug, name) values (${options.slug}, ${options.nome})
    on conflict (slug) do nothing returning id
  `);
  if (!created) {
    const {
      rows: [current],
    } = await tx.execute<{ id: string; name: string }>(sql`
      select id, name from portal.orgs where slug = ${options.slug} for update
    `);
    if (!current || current.name !== options.nome) {
      throw new ProvisioningError("O identificador já pertence a outro cadastro.");
    }
    await scope(tx, current.id);
    const previous = await scopedConfig(tx, current.id);
    if (JSON.stringify(previous) !== JSON.stringify({ hosts, modules })) {
      throw new ProvisioningError(
        "O órgão já existe com outra configuração de domínios ou módulos.",
      );
    }
    return { id: current.id, status: "já configurado" };
  }

  await scope(tx, created.id);
  for (const domain of hosts) {
    const result = await tx.execute(sql`
      insert into portal.org_domains (host, org_id) values (${domain}, ${created.id})
      on conflict (host) do nothing returning host
    `);
    if (!result.rows.length) throw new ProvisioningError("Domínio em uso: " + domain);
  }
  if (modules.length) {
    await tx.execute(sql`
      insert into portal.org_modules (org_id, module)
      select ${created.id}::uuid, jsonb_array_elements_text(${JSON.stringify(modules)}::jsonb)
    `);
  }
  await appendAudit(
    tx,
    { orgId: created.id, userId: actor, ip: "127.0.0.1" },
    {
      objectId: created.id,
      action: "org.provision",
      before: null,
      after: null,
    },
  );
  return { id: created.id, status: "configurado" };
}

async function bootstrapInvite(
  tx: OrgTransaction,
  actor: string,
  options: z.infer<typeof inviteOptions>,
  tokenHash: string,
) {
  const {
    rows: [org],
  } = await tx.execute<{ id: string }>(
    sql`select id from portal.orgs where slug = ${options.slug}`,
  );
  if (!org) throw new ProvisioningError("Órgão não encontrado.");
  await scope(tx, org.id);
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${org.id}::text, 221))`);

  const {
    rows: [state],
  } = await tx.execute<{ configured: boolean; administered: boolean }>(sql`
    select
      exists(select 1 from portal.audit_events where org_id = ${org.id} and object_id = ${org.id} and action = 'org.provision') as configured,
      (
        exists(select 1 from portal.memberships where org_id = ${org.id}
          and coalesce(roles, array[role]) && array['admin', 'admin_org'])
        or exists(
          select 1 from portal.membership_invite as i
          join portal.audit_events as a on a.org_id = i.org_id and a.object_id = i.id
          where i.org_id = ${org.id} and i.accepted_at is not null and a.action = 'org.bootstrap.invite'
        )
      ) as administered
  `);
  if (!state?.configured || state.administered) {
    throw new ProvisioningError(
      "O primeiro convite só está disponível para órgãos provisionados por este comando e ainda sem Administração constituída.",
    );
  }
  const {
    rows: [account],
  } = await tx.execute<{ active: boolean; linked: boolean }>(sql`
    select u.active, exists(select 1 from portal.memberships as m where m.user_id = u.id and m.org_id = ${org.id}) as linked
    from portal.users as u where u.email = ${options.email}
  `);
  if (account && (!account.active || account.linked)) {
    throw new ProvisioningError(
      "O e-mail indicado pertence a uma conta inativa ou já vinculada ao órgão.",
    );
  }
  const { rows: pending } = await tx.execute<{ id: string }>(sql`
    select id from portal.membership_invite where org_id = ${org.id}
      and accepted_at is null and revoked_at is null and 'admin_org' = any(roles)
  `);
  if (pending.length && !options.reenviar) {
    throw new ProvisioningError(
      "O órgão já tem convite em aberto. Use --reenviar para substituí-lo.",
    );
  }
  if (!pending.length && options.reenviar) {
    throw new ProvisioningError("Convite em aberto não encontrado para reenvio.");
  }
  if (pending.length) {
    await tx.execute(sql`
      update portal.membership_invite set revoked_at = clock_timestamp(), revoked_by_user_id = ${actor}
      where org_id = ${org.id} and accepted_at is null and revoked_at is null and 'admin_org' = any(roles)
    `);
    for (const prior of pending) {
      await appendAudit(
        tx,
        { orgId: org.id, userId: actor, ip: "127.0.0.1" },
        {
          objectId: prior.id,
          action: "org.bootstrap.revoke",
          before: null,
          after: null,
        },
      );
    }
  }
  const {
    rows: [issued],
  } = await tx.execute<{ id: string }>(sql`
    insert into portal.membership_invite (org_id, email, roles, token_hash, invited_by_user_id, expires_at)
    values (${org.id}, ${options.email}, array['admin_org'], ${tokenHash}, ${actor}, statement_timestamp() + interval '7 days')
    returning id
  `);
  if (!issued) throw new Error("Convite sem identificação.");
  await appendAudit(
    tx,
    { orgId: org.id, userId: actor, ip: "127.0.0.1" },
    {
      objectId: issued.id,
      action: "org.bootstrap.invite",
      before: null,
      after: null,
    },
  );
  return org.id;
}

async function inventory(tx: OrgTransaction, only: string | undefined) {
  const rows = (
    await tx.execute<{ id: string; slug: string; name: string }>(sql`
    select id, slug, name from portal.orgs where ${only ?? null}::text is null or slug = ${only ?? null}
    order by slug
  `)
  ).rows;
  if (only && !rows.length) throw new ProvisioningError("Órgão não encontrado.");
  const result = [];
  for (const org of rows) {
    await scope(tx, org.id);
    const config = await scopedConfig(tx, org.id);
    const {
      rows: [entry],
    } = await tx.execute<{ status: string }>(sql`
      select case
        when exists(
          select 1 from portal.memberships as m join portal.users as u on u.id = m.user_id
          where m.org_id = ${org.id} and u.active
            and coalesce(m.roles, array[m.role]) && array['admin', 'admin_org']
        ) then 'Administração ativa'
        when exists(
          select 1 from portal.membership_invite where org_id = ${org.id} and accepted_at is null
            and revoked_at is null and 'admin_org' = any(roles) and expires_at > statement_timestamp()
        ) then 'Convite pendente'
        when exists(
          select 1 from portal.membership_invite where org_id = ${org.id} and accepted_at is null
            and revoked_at is null and 'admin_org' = any(roles)
        ) then 'Convite expirado'
        else 'Aguardando Administração'
      end as status
    `);
    result.push({
      slug: org.slug,
      órgão: org.name,
      domínios: config.hosts.join(", "),
      módulos: config.modules.join(", "),
      situação: entry?.status,
    });
  }
  return result;
}

async function run() {
  const [command, ...args] = process.argv.slice(2);
  const { values } = parseArgs({
    args,
    options: {
      help: { type: "boolean", short: "h" },
      slug: { type: "string" },
      nome: { type: "string" },
      host: { type: "string", multiple: true },
      modulo: { type: "string", multiple: true },
      operador: { type: "string" },
      email: { type: "string" },
      reenviar: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  const input =
    command === "create-org"
      ? ({ kind: command, options: validated(createOptions, values) } as const)
      : command === "invite-admin"
        ? ({ kind: command, options: validated(inviteOptions, values) } as const)
        : command === "list-orgs"
          ? ({ kind: command, options: validated(listOptions, values) } as const)
          : undefined;
  if (!input) throw new ProvisioningError(usage);
  const operatorPassword = process.env.PORTAL_OPERATOR_PASSWORD;
  loadEnvFile(fileURLToPath(new URL("../../../infra/.env", import.meta.url)));
  const env = lerEnv({
    NODE_ENV: process.env.NODE_ENV,
    ADMIN_ORIGIN: process.env.ADMIN_ORIGIN,
    SIC_MAILPIT: process.env.SIC_MAILPIT ?? "1",
  });
  if (env.NODE_ENV === "production")
    throw new ProvisioningError("Os comandos estão disponíveis somente no ambiente local.");
  const dbPassword = process.env.PORTAL_OWNER_PASSWORD;
  if (!dbPassword || !operatorPassword) {
    throw new ProvisioningError(
      "Informe PORTAL_OPERATOR_PASSWORD e confira a configuração do banco local.",
    );
  }

  const url = new URL("postgresql://portal_owner@127.0.0.1:5432/portal");
  url.password = dbPassword;
  const client = new pg.Client({ connectionString: url.toString() });
  try {
    await client.connect();
    const {
      rows: [operator],
    } = await client.query<{ id: string; password_hash: string }>(
      "select u.id,u.password_hash from portal.users u where u.active and u.email=$1 and exists (select 1 from portal.memberships m where m.user_id=u.id and 'implantacao'=any(coalesce(m.roles,array[m.role])))",
      [input.options.operador],
    );
    if (!operator || !(await verify(operator.password_hash, operatorPassword))) {
      throw new ProvisioningError("Credencial de implantação inválida.");
    }
    const db = drizzle(client, { schema });
    if (input.kind === "create-org") {
      const result = await db.transaction((tx) => provision(tx, operator.id, input.options));
      console.log(input.options.slug + ": " + result.status + " (" + result.id + ").");
    } else if (input.kind === "list-orgs") {
      console.table(await db.transaction((tx) => inventory(tx, input.options.slug)));
    } else {
      const token = randomBytes(32).toString("base64url");
      const orgId = await db.transaction((tx) =>
        bootstrapInvite(tx, operator.id, input.options, digest(token)),
      );
      try {
        await deliverLocalInvite(env, { orgId, email: input.options.email, token });
      } catch {
        throw new ProvisioningError(
          "Convite registrado, mas o envio local falhou. Confira o Mailpit e execute de novo com --reenviar.",
        );
      }
      console.log(
        "Primeiro convite de Administração enviado ao Mailpit para " + input.options.email + ".",
      );
    }
  } finally {
    await client.end();
  }
}

try {
  await run();
} catch (error) {
  const message =
    error instanceof ProvisioningError
      ? error.message
      : "O comando falhou. Confira a configuração local e as migrações do banco.";
  console.error(message);
  process.exitCode = 1;
}
