import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CacheEmDisco } from "./cache.ts";

describe("CacheEmDisco", () => {
  let diretorio: string;
  let cache: CacheEmDisco;

  beforeEach(() => {
    diretorio = mkdtempSync(join(tmpdir(), "diag-cache-"));
    cache = new CacheEmDisco(diretorio);
  });

  afterEach(() => {
    rmSync(diretorio, { recursive: true, force: true });
  });

  it("retorna null quando nao ha entrada para a URL", () => {
    expect(cache.ler("https://www.piata.ba.gov.br")).toBeNull();
  });

  it("grava e le de volta os dados, a URL e a data da coleta", () => {
    cache.gravar("https://www.piata.ba.gov.br", { html: "<html></html>" }, "2026-11-29");

    const entrada = cache.ler<{ html: string }>("https://www.piata.ba.gov.br");

    expect(entrada?.url).toBe("https://www.piata.ba.gov.br");
    expect(entrada?.coletadoEm).toBe("2026-11-29");
    expect(entrada?.dados).toEqual({ html: "<html></html>" });
  });

  it("grava e lê bytes de um arquivo, separados do JSON da mesma URL", () => {
    const url = "https://x.ba.gov.br/rreo.pdf";
    expect(cache.lerBytes(url)).toBeNull();

    cache.gravar(url, { statusHttp: 200 }, "2026-11-29");
    cache.gravarBytes(url, new Uint8Array([0x25, 0x50, 0x44, 0x46]));

    expect([...cache.lerBytes(url)!]).toEqual([0x25, 0x50, 0x44, 0x46]);
    expect(cache.ler<{ statusHttp: number }>(url)?.dados.statusHttp).toBe(200);
  });

  it("usa chaves diferentes para URLs diferentes", () => {
    cache.gravar("https://a.gov.br", { v: 1 }, "2026-11-29");
    cache.gravar("https://b.gov.br", { v: 2 }, "2026-11-29");

    expect(cache.ler<{ v: number }>("https://a.gov.br")?.dados.v).toBe(1);
    expect(cache.ler<{ v: number }>("https://b.gov.br")?.dados.v).toBe(2);
  });

  it("sobrescreve uma entrada existente para a mesma URL", () => {
    cache.gravar("https://a.gov.br", { v: 1 }, "2026-11-29");
    cache.gravar("https://a.gov.br", { v: 2 }, "2026-11-30");

    const entrada = cache.ler<{ v: number }>("https://a.gov.br");
    expect(entrada?.dados.v).toBe(2);
    expect(entrada?.coletadoEm).toBe("2026-11-30");
  });
});
