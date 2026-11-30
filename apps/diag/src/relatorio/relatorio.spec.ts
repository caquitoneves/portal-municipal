import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  montarAchados,
  montarAvisoColeta,
  montarConferidoOk,
  montarComparacao,
  montarNaoVerificados,
  montarRelatorio,
  montarResumo,
} from "./relatorio.ts";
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
  // O total de 38 conta itens de verificação dos 12 critérios essenciais do
  // Executivo, não critérios (Cartilha PNTP 2026, p. 39-40). O CSV não diz
  // quais itens ficaram pendentes, então o resumo não lista nenhum.
  it("conta itens de verificação essenciais (de 38), sem adivinhar quais", () => {
    const texto = montarResumo(resultadoBase());

    expect(texto).toBe(
      "Índice 90,59%, acima da faixa do Ouro (85,00%); o selo não veio por 1 item de verificação essencial pendente (de 38). Quais itens: consulte o Radar da Transparência (o CSV oficial não informa).",
    );
  });

  it("usa plural para itens de verificação essenciais pendentes", () => {
    const texto = montarResumo(resultadoBase({ essenciaisPendentes: 2 }));

    expect(texto).toContain(
      "o selo não veio por 2 itens de verificação essenciais pendentes (de 38).",
    );
    expect(texto).not.toMatch(/critérios? essenciai?s? pendentes?/);
  });

  it("fala em itens abaixo da faixa de Prata", () => {
    const texto = montarResumo(
      resultadoBase({ essenciaisPendentes: 4, faixaIndice: null, indice2026: 83.16 }),
    );

    expect(texto).toContain("abaixo da faixa de Prata");
  });

  it("nao fala em selo faltando quando os essenciais estao 100% atendidos", () => {
    const texto = montarResumo(
      resultadoBase({ essenciaisPendentes: 0, nivel2026: "Ouro", indice2026: 91.16 }),
    );

    expect(texto).toContain("Índice 91,16%, nível Ouro");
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
    expect(texto).toContain("Iramaia ganhou selo Prata com índice menor (82,63%)");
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

    expect(texto).toContain("Ipiaú: índice 89,67% (Ouro)");
    expect(texto).toContain("Itagibá: índice 91,51% (Ouro)");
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

  it("nao trata nao_verificado como achado (incerteza nao e problema confirmado)", () => {
    expect(montarAchados([evidencia({ resultado: "nao_verificado" })])).toBeNull();
  });

  it("prioriza nao_atende antes de parcial", () => {
    const texto = montarAchados([
      evidencia({ item: "b", resultado: "parcial", trecho: "b" }),
      evidencia({ item: "a", resultado: "nao_atende", trecho: "a" }),
    ]);

    expect(texto!.indexOf("**a**")).toBeLessThan(texto!.indexOf("**b**"));
  });

  it("limita a 3 achados confirmados e inclui a evidencia (url e data)", () => {
    const texto = montarAchados([
      evidencia({ item: "pagina:ldo", resultado: "nao_atende" }),
      evidencia({ item: "pagina:loa", resultado: "nao_atende" }),
      evidencia({ item: "pagina:ppa", resultado: "parcial" }),
      evidencia({ item: "pagina:rreo", resultado: "parcial" }),
    ]);

    const linhas = texto!.split("\n");
    expect(linhas).toHaveLength(3);
    expect(texto).toContain(
      "evidência: https://www.piata.ba.gov.br, coletado em 29/11/2026, 09:00",
    );
  });

  it("mostra no máximo um achado por categoria", () => {
    const texto = montarAchados([
      evidencia({ item: "pagina:ldo", resultado: "parcial", trecho: "atalho quebrado" }),
      evidencia({ item: "ldo:exercicio_vigente", resultado: "nao_atende", trecho: "ano ausente" }),
      evidencia({ item: "pagina:rreo", resultado: "parcial", trecho: "atalho quebrado" }),
    ]);
    expect(texto?.match(/\*\*.*ldo.*\*\*/gi)).toHaveLength(1);
  });
});

describe("montarNaoVerificados", () => {
  it("retorna null quando nao ha itens nao verificados", () => {
    expect(montarNaoVerificados([evidencia({ resultado: "atende" })])).toBeNull();
  });

  it("lista os itens nao verificados, separados dos achados confirmados", () => {
    const texto = montarNaoVerificados([
      evidencia({ item: "pagina:lgpd", resultado: "nao_verificado", trecho: "sem link no menu" }),
      evidencia({ item: "pagina:rgf", resultado: "nao_atende" }),
    ]);

    expect(texto).toContain("15.1 — Encarregado de dados (LGPD)");
    expect(texto).not.toContain("11.5 — RGF");
  });

  it("consolida itens com a mesma causa e origem sem perder os identificadores", () => {
    const texto = montarNaoVerificados([
      evidencia({
        item: "pagina:receitas",
        resultado: "nao_verificado",
        trecho: "homepage sem resposta",
      }),
      evidencia({
        item: "pagina:despesas",
        resultado: "nao_verificado",
        trecho: "homepage sem resposta",
      }),
    ]);
    expect(texto).toContain("3.1 — Receitas: página da seção; 4.1 — Despesas: página da seção");
    expect(texto?.match(/evidência:/g)).toHaveLength(1);
  });
});

describe("montarRelatorio", () => {
  it("monta o relatorio com resumo, comparacao e rodape fixo", () => {
    const texto = montarRelatorio(resultadoBase(), { disponivel: false }, "2026-11-29");

    expect(texto).toContain("# Diagnóstico — Piatã/BA");
    expect(texto).toContain("## Resumo");
    expect(texto).toContain("## Comparação com o território");
    expect(texto).toContain("Comparáveis não disponíveis.");
    expect(texto).toContain("Conferência automática em 29/11/2026.");
    expect(texto).toContain("Nota estimada, sem promessa de nota ou selo.");
    expect(texto).toContain(
      "Quais itens: consulte o Radar da Transparência (o CSV oficial não informa)",
    );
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

  it("inclui a secao de achados quando ha problema confirmado", () => {
    const texto = montarRelatorio(resultadoBase(), { disponivel: false }, "2026-11-29", [
      evidencia({ item: "pagina:ldo", resultado: "nao_atende", trecho: "HTTP 404" }),
    ]);

    expect(texto).toContain("## Até 3 achados principais");
    expect(texto).toContain("11.9 — LDO: página da seção** (não atende)");
  });

  it("fornecedores numa linha; HTTPS e tempo de resposta no que foi conferido e está ok", () => {
    const texto = montarRelatorio(resultadoBase(), { disponivel: false }, "2026-11-29", [
      evidencia({
        item: "plataforma",
        resultado: "atende",
        trecho: "SAI detectado",
        fornecedores: [{ nome: "SAI", papel: "transparência" }],
      }),
      evidencia({ item: "site", resultado: "atende", trecho: "HTTPS, HTTP 200 em 350ms" }),
    ]);
    expect(texto).toContain("Fornecedores: SAI (transparência).");
    expect(texto).toContain("## O que foi conferido e está ok");
    expect(texto).toContain("**1.1 — Sítio oficial no ar** (atende): HTTPS, HTTP 200 em 350ms");
  });

  it("inclui a secao de nao verificados, separada dos achados, quando so ha incerteza", () => {
    const texto = montarRelatorio(resultadoBase(), { disponivel: false }, "2026-11-29", [
      evidencia({ item: "pagina:lgpd", resultado: "nao_verificado", trecho: "sem link no menu" }),
    ]);

    expect(texto).not.toContain("## Até 3 achados principais");
    expect(texto).toContain("## Itens não verificados automaticamente");
    expect(texto).toContain("15.1 — Encarregado de dados (LGPD): página** (não verificado)");
  });

  it("omite a secao de achados quando nao ha evidencias ou tudo atende", () => {
    const semEvidencias = montarRelatorio(resultadoBase(), { disponivel: false }, "2026-11-29");
    const tudoAtende = montarRelatorio(resultadoBase(), { disponivel: false }, "2026-11-29", [
      evidencia({ resultado: "atende" }),
    ]);

    expect(semEvidencias).not.toContain("## Até 3 achados principais");
    expect(tudoAtende).not.toContain("## Até 3 achados principais");
  });

  it(
    "diz explicitamente que a coleta nao foi concluida, em vez de um relatorio vazio " +
      "parecer 'tudo certo' (achado real: excecao em coletarAchados dava evidencias=[])",
    () => {
      const texto = montarRelatorio(
        resultadoBase(),
        { disponivel: false },
        "2026-11-29",
        [],
        "timeout ao navegar para https://www.exemplo.ba.gov.br",
      );

      expect(texto).toContain("## Coleta do portal não concluída");
      expect(texto).toContain("timeout ao navegar");
    },
  );

  it("nao mostra o aviso de coleta nao concluida quando a coleta correu bem (mesmo com evidencias=[])", () => {
    const texto = montarRelatorio(resultadoBase(), { disponivel: false }, "2026-11-29", [], null);

    expect(texto).not.toContain("## Coleta do portal não concluída");
  });
});

describe("montarAvisoColeta", () => {
  it("retorna null quando a coleta nao falhou", () => {
    expect(montarAvisoColeta(null)).toBeNull();
  });

  it("inclui o motivo da falha quando a coleta nao foi concluida", () => {
    expect(montarAvisoColeta("timeout ao navegar")).toContain("timeout ao navegar");
  });
});

describe("cada item em uma única seção e uma única linha (evidências reais de Souto Soares)", () => {
  const evidencias = JSON.parse(
    readFileSync(
      join(
        import.meta.dirname,
        "../../test/fixtures/pilotos/relatorios/souto-soares/evidencias-coleta-2026-11-29.json",
      ),
      "utf8",
    ),
  ) as Evidencia[];

  function linhasPorItem(relatorio: string): Map<string, string[]> {
    const porItem = new Map<string, string[]>();
    let secao = "";
    for (const linha of relatorio.split("\n")) {
      if (linha.startsWith("## ")) secao = linha.slice(3);
      const m = /^- \*\*([^*]+)\*\*/.exec(linha);
      if (!m) continue;
      for (const item of m[1]!.split("; ")) {
        porItem.set(item, [...(porItem.get(item) ?? []), secao]);
      }
    }
    return porItem;
  }

  it("pagina:ouvidoria (duas evidências não verificadas) sai numa linha só", () => {
    const relatorio = montarRelatorio(
      resultadoBase(),
      { disponivel: false },
      "2026-11-29",
      evidencias,
    );

    for (const [item, secoes] of linhasPorItem(relatorio)) {
      expect({ item, secoes }).toEqual({ item, secoes: [secoes[0]] });
    }
    expect(linhasPorItem(relatorio).get("14.2 — Ouvidoria: canal eletrônico")).toEqual([
      "Itens não verificados automaticamente",
    ]);
  });

  // Caso real (Ibitiara): página do e-SIC confirmada e, além dela, outro link
  // da mesma categoria que não respondeu na coleta. Uma incerteza não desfaz
  // uma prova: o item fica em "ok".
  it("um item com um ok e uma falha de coleta fica em ok", () => {
    const relatorio = montarRelatorio(resultadoBase(), { disponivel: false }, "2026-11-29", [
      {
        item: "pagina:e_sic",
        resultado: "atende",
        url: "https://www.ibitiara.ba.gov.br/portal-da-transparencia/e-sic",
        coletadoEm: "2026-11-29T20:01:50.821Z",
        trecho: "link encontrado e confirmado (HTTP 200)",
      },
      {
        item: "pagina:e_sic",
        resultado: "nao_verificado",
        url: "https://www.ibitiara.ba.gov.br/portal-da-transparencia/conheca-a-lei",
        coletadoEm: "2026-11-29T20:58:40.856Z",
        trecho: "falha de coleta: sem resposta na coleta",
      },
    ]);

    expect(linhasPorItem(relatorio).get("12.3 — e-SIC: página")).toEqual([
      "O que foi conferido e está ok",
    ]);
  });

  it("um item com um problema confirmado e um ok fica só na seção do problema", () => {
    const relatorio = montarRelatorio(resultadoBase(), { disponivel: false }, "2026-11-29", [
      {
        item: "rreo:anexos",
        resultado: "atende",
        url: "https://x/a.pdf",
        coletadoEm: "2026-11-29T10:00:00Z",
        trecho: "6º bimestre de 2025 completo",
      },
      {
        item: "rreo:anexos",
        resultado: "parcial",
        url: "https://x/b.pdf",
        coletadoEm: "2026-11-29T10:00:00Z",
        trecho: "3º bimestre de 2026 sem o anexo 3",
      },
    ]);

    expect(linhasPorItem(relatorio).get("11.6 — RREO: anexos")).toEqual([
      "Até 3 achados principais",
    ]);
  });
});

describe("linguagem para o controlador (evidências reais de Souto Soares)", () => {
  const evidencias = JSON.parse(
    readFileSync(
      join(
        import.meta.dirname,
        "../../test/fixtures/pilotos/relatorios/souto-soares/evidencias-coleta-2026-11-29.json",
      ),
      "utf8",
    ),
  ) as Evidencia[];
  const relatorio = montarRelatorio(
    resultadoBase(),
    { disponivel: false },
    "2026-11-29",
    evidencias,
  );

  it("nome legível com o critério do PNTP e situação por extenso", () => {
    expect(relatorio).toContain("- **11.9 — LDO do exercício vigente** (não atende):");
  });

  it("nenhum código interno nem situação abreviada no texto", () => {
    expect(relatorio).not.toMatch(/\*\*[a-z_]+:[a-z_]+/);
    expect(relatorio).not.toMatch(/nao_atende|nao_verificado/);
  });

  it("datas no horário de Brasília", () => {
    expect(relatorio).toContain("coletado em 29/11/2026, 22:03");
    expect(relatorio).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
    expect(relatorio).toContain("Conferência automática em 29/11/2026.");
  });

  it("fornecedores numa linha, e plataforma fora das seções de itens", () => {
    expect(relatorio).toContain(
      "Fornecedores: Fator Sistemas (transparência), IPM (e-SIC), SGOuve (ouvidoria).",
    );
    expect(relatorio).not.toContain("**Fornecedores do portal**");
  });
});

describe("capturas citadas nos achados (passo 6.4)", () => {
  it("cita o arquivo da captura ou diz por que não há", () => {
    const texto = montarAchados([
      evidencia({
        item: "ldo:exercicio_vigente",
        resultado: "nao_atende",
        trecho: "exercício 2026 não localizado",
        captura: "capturas/01-ldo-do-exercicio-vigente.png",
      }),
      evidencia({
        item: "rreo:anexos",
        resultado: "parcial",
        trecho: "anexo 3 não encontrado",
        semCaptura: "arquivo PDF: o documento está no link da evidência",
      }),
    ]);

    expect(texto).toContain(
      "coletado em 29/11/2026, 09:00; captura: capturas/01-ldo-do-exercicio-vigente.png.",
    );
    expect(texto).toContain(
      "coletado em 29/11/2026, 09:00; sem captura (arquivo PDF: o documento está no link da evidência).",
    );
  });
});

describe("página da seção não é o critério atendido (evidências reais de Souto Soares)", () => {
  // Pedido do fundador (29/11/2026): "4.1 — Despesas (atende)" contradiz o
  // Radar, que reprovou o 4.1 de Souto Soares na série histórica. A página foi
  // encontrada; atualidade e série histórica não foram conferidas.
  const evidencias = JSON.parse(
    readFileSync(
      join(
        import.meta.dirname,
        "../../test/fixtures/pilotos/relatorios/souto-soares/evidencias-coleta-2026-11-29.json",
      ),
      "utf8",
    ),
  ) as Evidencia[];
  const ok = montarConferidoOk(evidencias);

  it("3.1 e 4.1: página encontrada, com atualidade e série histórica não conferidas", () => {
    expect(ok).toContain(
      "**4.1 — Despesas: página da seção** (página encontrada; atualidade e série histórica não conferidas):",
    );
    expect(ok).toContain(
      "**3.1 — Receitas: página da seção** (página encontrada; atualidade e série histórica não conferidas):",
    );
    expect(ok).not.toMatch(/Despesas: página da seção\*\* \(atende\)/);
  });

  it("11.5 e 11.6: página encontrada, sem o aviso quando atualidade e série estão no relatório", () => {
    expect(ok).toContain("**11.5 — RGF: página da seção** (página encontrada):");
    expect(ok).toContain("**11.6 — RREO: página da seção** (página encontrada):");
  });
});
