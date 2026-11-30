import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { REPO_ROOT } from "./util/repo-root.ts";

/**
 * `pnpm diag:ver`: serve a pasta `out/` em localhost, só para leitura, para o
 * fundador abrir os diagnósticos no navegador (passo 6.5). Sem framework:
 * `node:http`. Só GET e HEAD, só arquivos dentro de `out/`, só em 127.0.0.1.
 */

const TIPOS: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".pdf": "application/pdf",
  ".css": "text/css; charset=utf-8",
};

export function criarServidor(raiz: string): Server {
  const raizAbsoluta = resolve(raiz);

  return createServer((req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");

    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" }).end("Somente leitura.");
      return;
    }

    let caminho: string;
    try {
      caminho = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
    } catch {
      res.writeHead(400).end("Endereço inválido.");
      return;
    }
    if (caminho.endsWith("/")) caminho += "index.html";

    const arquivo = resolve(join(raizAbsoluta, caminho));
    if (arquivo !== raizAbsoluta && !arquivo.startsWith(raizAbsoluta + sep)) {
      res.writeHead(403).end("Fora da pasta de diagnósticos.");
      return;
    }
    if (!existsSync(arquivo) || !statSync(arquivo).isFile()) {
      res.writeHead(404).end("Não encontrado.");
      return;
    }

    res.writeHead(200, {
      "Content-Type": TIPOS[extname(arquivo).toLowerCase()] ?? "application/octet-stream",
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    createReadStream(arquivo).pipe(res);
  });
}

const argsSchema = z.object({
  porta: z.coerce.number().int().min(1).max(65535),
});

function main(): void {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((a) => a !== "--"),
    options: { porta: { type: "string", default: "4173" } },
  });
  const { porta } = argsSchema.parse(values);
  const raiz = join(REPO_ROOT, "out");
  if (!existsSync(raiz)) {
    console.error("A pasta out/ ainda não existe: rode um diagnóstico antes.");
    process.exitCode = 1;
    return;
  }
  criarServidor(raiz).listen(porta, "127.0.0.1", () => {
    console.log(`Diagnósticos em http://127.0.0.1:${porta}/ (só leitura; Ctrl+C para sair)`);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
