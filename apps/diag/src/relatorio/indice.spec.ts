import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Evidencia } from "../portal/evidencia.ts";
import {
  contarSituacoes,
  gerarIndice,
  montarIndiceHtml,
  type ResumoDiagnostico,
} from "./indice.ts";

const FIXTURES = join(import.meta.dirname, "../../test/fixtures/pilotos/relatorios");

function resumo(sobrescrever: Partial<ResumoDiagnostico> = {}): ResumoDiagnostico {
  return {
    municipio: "Souto Soares",
    uf: "BA",
    ibge: "2930808",
    indice2026: 75.58,
    dataColeta: "2026-11-29",
    pasta: "souto-soares-2930808-2026-11-29",
    coletaConcluida: true,
    contagens: { atende: 10, nao_atende: 2, parcial: 1, nao_verificado: 4 },
    ...sobrescrever,
  };
}

describe("contarSituacoes (evidências reais de Souto Soares)", () => {
  it("conta uma vez por item, como nas seções do relatório, sem a plataforma", () => {
    const evidencias = JSON.parse(
      readFileSync(join(FIXTURES, "souto-soares/evidencias-coleta-2026-11-29.json"), "utf8"),
    ) as Evidencia[];

    const contagens = contarSituacoes(evidencias);

    // pagina:ouvidoria tem duas evidências não verificadas e conta uma vez.
    const itens = new Set(evidencias.filter((e) => e.item !== "plataforma").map((e) => e.item));
    expect(
      contagens.atende + contagens.nao_atende + contagens.parcial + contagens.nao_verificado,
    ).toBe(itens.size);
    expect(contagens.nao_atende).toBe(3);
  });
});

describe("montarIndiceHtml", () => {
  it("uma linha por diagnóstico, com índice, contagens por extenso e link", () => {
    const html = montarIndiceHtml([
      resumo(),
      resumo({
        municipio: "Piatã",
        ibge: "2924306",
        indice2026: 90.59,
        pasta: "piata-2924306-2026-11-29",
        contagens: { atende: 12, nao_atende: 0, parcial: 0, nao_verificado: 5 },
      }),
    ]);

    expect(html).toContain('<html lang="pt-BR">');
    expect(html).toContain('<a href="piata-2924306-2026-11-29/relatorio.html">Piatã/BA</a>');
    expect(html).toContain("90,59%");
    expect(html).toContain("<th>não atende</th>");
    expect(html).toContain("<th>não verificado</th>");
    // Ordem: cidade.
    expect(html.indexOf("Piatã/BA")).toBeLessThan(html.indexOf("Souto Soares/BA"));
  });

  it("marca a coleta não concluída e escapa HTML", () => {
    const html = montarIndiceHtml([resumo({ municipio: "<x>", coletaConcluida: false })]);

    expect(html).toContain("&lt;x&gt;/BA");
    expect(html).toContain("coleta não concluída");
  });
});

describe("gerarIndice", () => {
  let out: string;
  beforeEach(() => {
    out = mkdtempSync(join(tmpdir(), "diag-indice-"));
  });
  afterEach(() => rmSync(out, { recursive: true, force: true }));

  it("lê os resumo.json das pastas e grava out/index.html; pasta sem resumo é ignorada", () => {
    mkdirSync(join(out, "souto-soares-2930808-2026-11-29"));
    writeFileSync(
      join(out, "souto-soares-2930808-2026-11-29", "resumo.json"),
      JSON.stringify(resumo()),
    );
    mkdirSync(join(out, "pasta-antiga"));

    const caminho = gerarIndice(out);

    expect(caminho).toBe(join(out, "index.html"));
    const html = readFileSync(caminho, "utf8");
    expect(html).toContain("Souto Soares/BA");
    expect(html).toContain("1 diagnóstico");
  });
});
