/* global process */
// Desenvolvimento da API sem dependência extra: o tsc recompila em modo watch
// (o Node 24 não executa os decorators do TypeScript) e o node --watch
// reinicia o servidor quando o dist/ muda.
import { spawn, spawnSync } from "node:child_process";

const tsc = ["exec", "tsc", "-p", "tsconfig.build.json"];
const opcoes = { stdio: "inherit", shell: process.platform === "win32" };

const inicial = spawnSync("pnpm", tsc, opcoes);
if (inicial.status !== 0) process.exit(inicial.status ?? 1);

const filhos = [
  spawn("pnpm", [...tsc, "--watch", "--preserveWatchOutput"], opcoes),
  spawn("node", ["--watch-path=dist", "--enable-source-maps", "dist/main.js"], opcoes),
];
const encerrar = () => filhos.forEach((filho) => filho.kill());
process.on("SIGINT", encerrar);
process.on("SIGTERM", encerrar);
