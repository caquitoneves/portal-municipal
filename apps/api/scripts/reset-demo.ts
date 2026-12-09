// Devolve o banco LOCAL ao estado inicial do roteiro de demonstração:
// apaga o banco `portal` do Compose, recria, migra e roda o seed.
// Sem `--confirmar`, só mostra o que seria apagado. Recusa se houver outra
// conexão aberta (pare o `pnpm dev` antes). As senhas das contas fictícias
// continuam as mesmas: o seed reaproveita os arquivos de apps/api/.local/.
import { spawnSync } from "node:child_process";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { z } from "zod";

loadEnvFile(fileURLToPath(new URL("../../../infra/.env", import.meta.url)));
const env = z.object({ POSTGRES_PASSWORD: z.string().min(16) }).parse(process.env);
const confirmado = z.array(z.string()).parse(process.argv.slice(2)).includes("--confirmar");

function adminUrl(database: string) {
  // Só o Postgres local do Compose: o host não vem de variável de ambiente.
  const url = new URL("postgresql://127.0.0.1:5432/");
  url.pathname = "/" + database;
  url.username = "portal_admin";
  url.password = env.POSTGRES_PASSWORD;
  return url.href;
}

async function resumo() {
  const client = new pg.Client({ connectionString: adminUrl("portal") });
  await client.connect();
  try {
    const orgs = await client.query<{ slug: string; name: string }>(
      "select slug, name from portal.orgs order by name",
    );
    const outras = await client.query<{ total: string }>(
      "select count(*) as total from pg_stat_activity where datname = 'portal' and pid <> pg_backend_pid()",
    );
    return { orgs: orgs.rows, conexoes: Number(outras.rows[0]?.total ?? 0) };
  } finally {
    await client.end();
  }
}

function rodar(script: string) {
  const resultado = spawnSync(process.execPath, [script], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    stdio: "inherit",
  });
  if (resultado.status !== 0) throw new Error("Falhou: " + script);
}

const { orgs, conexoes } = await resumo();
console.log("Banco local `portal` em 127.0.0.1:5432. Órgãos que serão apagados:");
for (const org of orgs) console.log("  - " + org.name + " (" + org.slug + ")");

if (!confirmado) {
  console.log(
    "\nNada foi apagado. Para recriar o banco da demonstração, pare o `pnpm dev` e rode:\n" +
      "  pnpm demo:reset --confirmar",
  );
  process.exit(0);
}
if (conexoes > 0) {
  console.error(
    "\n" + conexoes + " conexão(ões) abertas no banco. Pare o `pnpm dev` e tente de novo.",
  );
  process.exit(1);
}

const servidor = new pg.Client({ connectionString: adminUrl("postgres") });
await servidor.connect();
try {
  await servidor.query("drop database portal");
  await servidor.query("create database portal owner portal_admin");
} finally {
  await servidor.end();
}
console.log("\nBanco recriado. Aplicando migrações e seed…");
rodar("scripts/db-prepare.ts");
rodar("scripts/seed-demo.ts");

// Caixa do Mailpit limpa, para a demonstração começar sem avisos antigos.
try {
  await fetch("http://127.0.0.1:8025/api/v1/messages", { method: "DELETE" });
  console.log("Mailpit esvaziado.");
} catch {
  console.log("Mailpit fora do ar: caixa de e-mails não foi esvaziada.");
}
console.log("\nDemonstração no estado inicial. Suba de novo com `pnpm dev`.");
