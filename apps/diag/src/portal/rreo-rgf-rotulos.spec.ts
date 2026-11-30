import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  extrairPeriodos,
  tipoDoRgf,
  verificarAtualidade,
  verificarSerieHistorica,
} from "./rreo-rgf.ts";

const PILOTOS = join(import.meta.dirname, "../../test/fixtures/pilotos");
const HOJE = new Date(2026, 10, 29);

function lerFixture(caminho: string): string {
  return readFileSync(join(PILOTOS, caminho), "utf8");
}

function pagina(url: string) {
  return { url, coletadoEm: "2026-11-29T20:00:00Z", conteudoEstavel: true };
}

// Série histórica e atualidade do RGF e do RREO: Cartilha PNTP 2026, p. 147-148.

describe("período por extenso e erro de digitação (RGF real de Souto Soares)", () => {
  // Erro real (29/11/2026): "SEGUNDO QUADRIMESTRE - 2025", "PRIMEIRO
  // QUADRIMESTRE - 2025" e "3º QUADIMESTRE - 2023" não eram lidos, e a série
  // do RGF saía "parcial" (2023: 2/3, 2025: 1/3).
  it("lê os quadrimestres por extenso e com a letra faltando", () => {
    const periodos = extrairPeriodos(lerFixture("souto-soares/gestaofiscal-rgf.html"));
    const de = (ano: number) =>
      periodos
        .filter((p) => p.tipo === "quadrimestre" && p.ano === ano)
        .map((p) => p.periodo)
        .sort();

    expect(de(2025)).toEqual([1, 2, 3, 3]);
    expect(de(2023)).toEqual([1, 2, 3]);
  });

  it("a série do RGF fica completa", () => {
    const periodos = extrairPeriodos(lerFixture("souto-soares/gestaofiscal-rgf.html"));
    const serie = verificarSerieHistorica(
      periodos,
      tipoDoRgf(periodos),
      "rgf",
      pagina("https://www.soutosoares.ba.gov.br/transparencia/gestaofiscal.php?id=rgf"),
      2026,
    );

    expect(serie).toMatchObject({ resultado: "atende" });
    expect(serie.trecho).toContain("2023: 3/3, 2024: 3/3, 2025: 3/3");
  });
});

describe("rótulo ambíguo (RREO real de Souto Soares, páginas 1 e 2)", () => {
  // "RREO - 4º MIMESTRE -2023": a uma letra de "BIMESTRE" e de "SEMESTRE".
  // Não adivinhamos; mas a ausência do 4º bimestre de 2023 deixa de estar
  // provada, e a série não pode ser "parcial" por causa dele.
  it("não conclui série incompleta quando um rótulo ambíguo pode completar o ano", () => {
    const periodos = [
      ...extrairPeriodos(lerFixture("souto-soares/gestaofiscal-rreo.html")),
      ...extrairPeriodos(lerFixture("souto-soares/gestaofiscal-rreo-pag2.html")),
    ];
    const serie = verificarSerieHistorica(
      periodos,
      "bimestre",
      "rreo",
      pagina("https://www.soutosoares.ba.gov.br/transparencia/gestaofiscal.php?id=rreo"),
      2026,
    );

    expect(serie.resultado).toBe("nao_verificado");
    expect(serie.trecho).toContain("4º MIMESTRE -2023");
  });
});

describe("listagem em cartões (fixtures reais de Ibitiara)", () => {
  // Erro real (29/11/2026): a listagem de Ibitiara não usa tabela, e RREO e
  // RGF saíam "Nenhum período identificado" (não verificado), embora estivessem
  // publicados.
  it("lê os cartões do RREO com a data de publicação", () => {
    const periodos = extrairPeriodos(lerFixture("ibitiara/rreo-cartoes.html"));

    expect(periodos).toHaveLength(15);
    expect(periodos[0]).toMatchObject({
      tipo: "bimestre",
      periodo: 5,
      ano: 2026,
      publicadoEm: "2026-11-19",
    });
  });

  it("o 4º bimestre de 2026 foi publicado dentro do prazo", () => {
    const evidencia = verificarAtualidade(
      extrairPeriodos(lerFixture("ibitiara/rreo-cartoes.html")),
      "bimestre",
      "rreo",
      pagina(
        "https://www.ibitiara.ba.gov.br/portal-da-transparencia/publicacoes/relatorios-resumido-de-execucao-orcamentaria-rreo",
      ),
      HOJE,
    );

    expect(evidencia).toMatchObject({ resultado: "atende" });
    expect(evidencia.trecho).toContain("16/09/2026");
  });

  it("lê os cartões do RGF, inclusive a republicação", () => {
    const periodos = extrairPeriodos(lerFixture("ibitiara/rgf-cartoes.html"));

    expect(periodos).toHaveLength(15);
    expect(periodos[0]).toMatchObject({ tipo: "quadrimestre", periodo: 2, ano: 2026 });
  });
});
