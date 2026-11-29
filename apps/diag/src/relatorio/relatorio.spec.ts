import { describe, expect, it } from "vitest";
import { montarAchados, montarComparacao, montarRelatorio, montarResumo } from "./relatorio.ts";
import type { ResultadoOficial } from "../pntp/resultado-oficial.ts";
import type { ResultadoComparaveis } from "../pntp/comparaveis.ts";
import type { Evidencia } from "../portal/evidencia.ts";

function resultadoBase(sobrescrever: Partial<ResultadoOficial> = {}): ResultadoOficial {
  return {
    ibge: "2924306",
    municipio: "Piatã",
    uf: "BA",
    indice2026: 90.59,
    nivel2026: "Elevado",
    essenciaisPercentual2026: 97.37,
    essenciaisPendentes: 1,
    faixaIndice: { nome: "Ouro", minimo: 85 },
    historico: [],
    tendencia: "sem_historico",
    siteOficial: "https://www.piata.ba.gov.br",
    ...sobrescrever,
  };
}

describe("montarResumo", () => {
  it("nao inventa lista de criterios quando ela nao e informada", () => {
    const texto = montarResumo(resultadoBase());

    expect(texto).toBe(
      "Índice 90.59%, acima da faixa do Ouro (85%); o selo não veio por 1 critério essencial pendente.",
    );
  });

  it("inclui a lista de criterios quando ela e informada (vira das verificacoes automaticas)", () => {
    const texto = montarResumo(resultadoBase(), ["11.6"]);

    expect(texto).toContain("(11.6)");
  });

  it("usa plural para mais de um essencial pendente", () => {
    const texto = montarResumo(
      resultadoBase({ essenciaisPendentes: 4, faixaIndice: null, indice2026: 83.16 }),
    );

    expect(texto).toContain("abaixo da faixa de Prata");
  });

  it("nao fala em selo faltando quando os essenciais estao 100% atendidos", () => {
    const texto = montarResumo(
      resultadoBase({ essenciaisPendentes: 0, nivel2026: "Ouro", indice2026: 91.16 }),
    );

    expect(texto).toBe("Índice 91.16%, selo Ouro com todos os essenciais atendidos.");
  });
});

describe("montarComparacao", () => {
  it("diz que os comparaveis nao estao disponiveis", () => {
    expect(montarComparacao({ disponivel: false })).toBe("Comparáveis não disponíveis.");
  });

  it("lista quem ganhou selo com indice menor", () => {
    const comparaveis: ResultadoComparaveis = {
      disponivel: true,
      territorio: "Chapada Diamantina",
      comparaveis: [],
      mediaIndice: 60,
      melhoresQueAlvo: [],
      seloComIndiceMenor: [
        {
          municipio: "Iramaia",
          ibge: "2914307",
          indice2026: 82.63,
          nivel2026: "Prata",
          temSelo: true,
        },
      ],
    };

    const texto = montarComparacao(comparaveis);

    expect(texto).toContain("Território de Identidade: Chapada Diamantina");
    expect(texto).toContain("Iramaia ganhou selo Prata com índice menor (82.63%)");
  });

  it("lista quem tem indice melhor (achado real: Ipiau e Itagiba vs Aiquara)", () => {
    const comparaveis: ResultadoComparaveis = {
      disponivel: true,
      territorio: "Médio Rio de Contas",
      comparaveis: [],
      mediaIndice: 70.76,
      melhoresQueAlvo: [
        {
          municipio: "Ipiaú",
          ibge: "2913903",
          indice2026: 89.67,
          nivel2026: "Ouro",
          temSelo: true,
        },
        {
          municipio: "Itagibá",
          ibge: "2915205",
          indice2026: 91.51,
          nivel2026: "Ouro",
          temSelo: true,
        },
      ],
      seloComIndiceMenor: [],
    };

    const texto = montarComparacao(comparaveis);

    expect(texto).toContain("Ipiaú: índice 89.67% (Ouro)");
    expect(texto).toContain("Itagibá: índice 91.51% (Ouro)");
  });

  it("omite a secao (retorna null) quando nao ha vizinho melhor no territorio", () => {
    const comparaveis: ResultadoComparaveis = {
      disponivel: true,
      territorio: "Chapada Diamantina",
      comparaveis: [],
      mediaIndice: 40,
      melhoresQueAlvo: [],
      seloComIndiceMenor: [],
    };

    expect(montarComparacao(comparaveis)).toBeNull();
  });
});

function evidencia(sobrescrever: Partial<Evidencia>): Evidencia {
  return {
    item: "site",
    resultado: "atende",
    url: "https://www.piata.ba.gov.br",
    coletadoEm: "2026-11-29T12:00:00.000Z",
    trecho: "",
    ...sobrescrever,
  };
}

describe("montarAchados", () => {
  it("omite a secao (retorna null) quando tudo atende", () => {
    expect(montarAchados([evidencia({ resultado: "atende" })])).toBeNull();
  });

  it("prioriza nao_atende, depois parcial, depois nao_verificado", () => {
    const texto = montarAchados([
      evidencia({ item: "c", resultado: "nao_verificado", trecho: "c" }),
      evidencia({ item: "a", resultado: "nao_atende", trecho: "a" }),
      evidencia({ item: "b", resultado: "parcial", trecho: "b" }),
    ]);

    const posicaoA = texto!.indexOf("**a**");
    const posicaoB = texto!.indexOf("**b**");
    const posicaoC = texto!.indexOf("**c**");

    expect(posicaoA).toBeGreaterThanOrEqual(0);
    expect(posicaoA).toBeLessThan(posicaoB);
    expect(posicaoB).toBeLessThan(posicaoC);
  });

  it("limita a 3 achados e inclui a evidencia (url e data)", () => {
    const texto = montarAchados([
      evidencia({ item: "pagina:ldo", resultado: "nao_verificado" }),
      evidencia({ item: "pagina:loa", resultado: "nao_verificado" }),
      evidencia({ item: "pagina:ppa", resultado: "nao_verificado" }),
      evidencia({ item: "pagina:rreo", resultado: "nao_verificado" }),
    ]);

    const linhas = texto!.split("\n");
    expect(linhas).toHaveLength(3);
    expect(texto).toContain(
      "evidência: https://www.piata.ba.gov.br, coletado em 2026-11-29T12:00:00.000Z",
    );
  });
});

describe("montarRelatorio", () => {
  it("monta o relatorio com resumo, comparacao e rodape fixo", () => {
    const texto = montarRelatorio(resultadoBase(), { disponivel: false }, "2026-11-29");

    expect(texto).toContain("# Diagnóstico — Piatã/BA");
    expect(texto).toContain("## Resumo");
    expect(texto).toContain("## Comparação com o território");
    expect(texto).toContain("Comparáveis não disponíveis.");
    expect(texto).toContain("Conferência automática em 2026-11-29.");
    expect(texto).toContain("Nota estimada, sem promessa de nota ou selo.");
  });

  it("omite o titulo da comparacao quando nao ha vizinho melhor", () => {
    const texto = montarRelatorio(
      resultadoBase(),
      {
        disponivel: true,
        territorio: "Chapada Diamantina",
        comparaveis: [],
        mediaIndice: 40,
        melhoresQueAlvo: [],
        seloComIndiceMenor: [],
      },
      "2026-11-29",
    );

    expect(texto).not.toContain("## Comparação com o território");
  });

  it("inclui a secao de achados quando ha evidencias pendentes", () => {
    const texto = montarRelatorio(resultadoBase(), { disponivel: false }, "2026-11-29", undefined, [
      evidencia({ item: "pagina:ldo", resultado: "nao_verificado", trecho: "sem link no menu" }),
    ]);

    expect(texto).toContain("## Até 3 achados principais");
    expect(texto).toContain("pagina:ldo");
  });

  it("omite a secao de achados quando nao ha evidencias ou tudo atende", () => {
    const semEvidencias = montarRelatorio(resultadoBase(), { disponivel: false }, "2026-11-29");
    const tudoAtende = montarRelatorio(
      resultadoBase(),
      { disponivel: false },
      "2026-11-29",
      undefined,
      [evidencia({ resultado: "atende" })],
    );

    expect(semEvidencias).not.toContain("## Até 3 achados principais");
    expect(tudoAtende).not.toContain("## Até 3 achados principais");
  });
});
