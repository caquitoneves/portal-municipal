import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarServidor } from "./ver.ts";

/** Requisição crua (sem normalizar o caminho, ao contrário do fetch). */
function pedir(
  porta: number,
  metodo: string,
  caminho: string,
): Promise<{ status: number; tipo: string; corpo: string }> {
  return new Promise((ok, falha) => {
    const req = request(
      { host: "127.0.0.1", port: porta, method: metodo, path: caminho },
      (res) => {
        let corpo = "";
        res.setEncoding("utf8");
        res.on("data", (pedaco) => (corpo += pedaco));
        res.on("end", () =>
          ok({
            status: res.statusCode ?? 0,
            tipo: String(res.headers["content-type"] ?? ""),
            corpo,
          }),
        );
      },
    );
    req.on("error", falha);
    req.end();
  });
}

describe("pnpm diag:ver: servidor só de leitura da pasta out/", () => {
  let base: string;
  let servidor: Server;
  let porta: number;

  beforeAll(async () => {
    base = mkdtempSync(join(tmpdir(), "diag-ver-"));
    const out = join(base, "out");
    mkdirSync(join(out, "piata-2924306-2026-11-29", "capturas"), { recursive: true });
    writeFileSync(join(out, "index.html"), "<h1>Diagnósticos</h1>");
    writeFileSync(join(out, "piata-2924306-2026-11-29", "relatorio.html"), "<h1>Piatã</h1>");
    writeFileSync(join(out, "piata-2924306-2026-11-29", "capturas", "01-x.png"), "PNG");
    writeFileSync(join(base, "segredo.txt"), "fora da pasta out");

    servidor = criarServidor(out);
    await new Promise<void>((ok) => servidor.listen(0, "127.0.0.1", ok));
    porta = (servidor.address() as AddressInfo).port;
  });

  afterAll(async () => {
    await new Promise((ok) => servidor.close(ok));
    rmSync(base, { recursive: true, force: true });
  });

  it("/ entrega o índice dos diagnósticos", async () => {
    const resposta = await pedir(porta, "GET", "/");
    expect(resposta.status).toBe(200);
    expect(resposta.tipo).toContain("text/html");
    expect(resposta.corpo).toContain("Diagnósticos");
  });

  it("entrega o relatório e a captura com o tipo certo", async () => {
    const relatorio = await pedir(porta, "GET", "/piata-2924306-2026-11-29/relatorio.html");
    expect(relatorio.corpo).toContain("Piatã");
    const captura = await pedir(porta, "GET", "/piata-2924306-2026-11-29/capturas/01-x.png");
    expect(captura.tipo).toBe("image/png");
  });

  it("não sai da pasta out/, nem com .. codificado", async () => {
    for (const caminho of ["/../segredo.txt", "/%2e%2e/segredo.txt", "/..%2fsegredo.txt"]) {
      const resposta = await pedir(porta, "GET", caminho);
      expect(resposta.status).toBeGreaterThanOrEqual(400);
      expect(resposta.corpo).not.toContain("fora da pasta out");
    }
  });

  it("só leitura: recusa POST, PUT e DELETE", async () => {
    for (const metodo of ["POST", "PUT", "DELETE"]) {
      expect((await pedir(porta, metodo, "/index.html")).status).toBe(405);
    }
  });

  it("arquivo inexistente é 404", async () => {
    expect((await pedir(porta, "GET", "/nada.html")).status).toBe(404);
  });
});
