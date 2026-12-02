/* global process */
// Desenvolvimento da API sem dependência extra: o tsc recompila em modo watch
// (o Node 24 não executa os decorators do TypeScript) e o node --watch
// reinicia o servidor quando o dist/ muda.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { URL } from "node:url";
import { parseEnv } from "node:util";

const tsc = ["exec", "tsc", "-p", "tsconfig.build.json"];
const opcoes = { stdio: "inherit", shell: process.platform === "win32" };

const inicial = spawnSync("pnpm", tsc, opcoes);
if (inicial.status !== 0) process.exit(inicial.status ?? 1);

const envApi = { SIC_MAILPIT: "1", GAZETTE_DEMO: "1", PNCP_DEMO: "1", ...process.env };
const composeEnv = new URL("../../../infra/.env", import.meta.url);
if (existsSync(composeEnv)) {
  const { PORTAL_APP_PASSWORD, SITE_REVALIDATION_TOKEN } = parseEnv(
    readFileSync(composeEnv, "utf8"),
  );
  if (!envApi.DATABASE_URL && PORTAL_APP_PASSWORD) {
    const url = new URL("postgresql://portal_app@127.0.0.1:5432/portal");
    url.password = PORTAL_APP_PASSWORD;
    envApi.DATABASE_URL = url.href;
  }
  envApi.SITE_REVALIDATION_TOKEN ||= SITE_REVALIDATION_TOKEN;
}
if (envApi.SITE_REVALIDATION_TOKEN) {
  envApi.SITE_REVALIDATION_ORIGIN ||= "http://127.0.0.1:3000";
}

const filhos = [
  spawn("pnpm", [...tsc, "--watch", "--preserveWatchOutput"], opcoes),
  spawn("node", ["--watch-path=dist", "--enable-source-maps", "dist/main.js"], {
    ...opcoes,
    env: envApi,
  }),
];
const encerrar = () => filhos.forEach((filho) => filho.kill());
process.on("SIGINT", encerrar);
process.on("SIGTERM", encerrar);
