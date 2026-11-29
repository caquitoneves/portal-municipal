import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REPO_ROOT } from "../util/repo-root.ts";
import { capturaPdfDaLinhaSai } from "./sai.ts";

const htmlAiquara = readFileSync(
  join(REPO_ROOT, "apps/diag/test/fixtures/pilotos/aiquara/rreo.html"),
  "utf8",
);
const linhas = htmlAiquara.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? [];

describe("capturaPdfDaLinhaSai (listagem real de Aiquara, SAI)", () => {
  it("reconhece a linha com 'Visualizar arquivo' e usa o texto das células Período e Ano", () => {
    const linha = linhas.find((l) => /2º BIMESTRE/.test(l) && /data-title="Ano">2025/.test(l));
    const captura = capturaPdfDaLinhaSai(linha!);
    expect(captura?.celulas).toEqual({ Período: "2º BIMESTRE", Ano: "2025" });
    expect(captura?.textoBotao.test("Visualizar arquivo")).toBe(true);
    expect(captura?.requisicao.test("https://sai2.io.org.br/Handler.ashx?f=f&query=abc.pdf")).toBe(
      true,
    );
  });

  it("linha sem o botão (ex.: cabeçalho, outro fornecedor) não vira captura", () => {
    expect(capturaPdfDaLinhaSai("<tr><th>Período</th><th>Ano</th></tr>")).toBeNull();
    expect(
      capturaPdfDaLinhaSai(
        '<tr><td>RREO 1º BIMESTRE - 2026</td><td><a href="x.pdf">Anexo</a></td></tr>',
      ),
    ).toBeNull();
  });
});
