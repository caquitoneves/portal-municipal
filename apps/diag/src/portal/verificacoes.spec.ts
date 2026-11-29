import { describe, expect, it } from "vitest";
import {
  verificarLinksMenu,
  verificarPaginasChave,
  verificarPlataforma,
  verificarSite,
  type StatusLink,
} from "./verificacoes.ts";
import type { SinalPlataforma } from "./plataformas.ts";
import type { CandidatoPaginaChave, ChavePaginaChave } from "./paginas-chave.ts";
import type { PaginaColetada } from "../rede/coletar.ts";
import type { ResultadoVisitaCandidatos } from "./visitar-candidatos.ts";

const COLETADO_EM = "2026-11-29T12:00:00.000Z";

describe("verificarSite", () => {
  it("atende: HTTP 200 e HTTPS", () => {
    const resultado = verificarSite({
      url: "https://www.piata.ba.gov.br",
      statusHttp: 200,
      tempoRespostaMs: 350,
      coletadoEm: COLETADO_EM,
    });

    expect(resultado.resultado).toBe("atende");
  });

  it("parcial: abre, mas sem HTTPS", () => {
    const resultado = verificarSite({
      url: "http://www.exemplo.ba.gov.br",
      statusHttp: 200,
      tempoRespostaMs: 350,
      coletadoEm: COLETADO_EM,
    });

    expect(resultado.resultado).toBe("parcial");
  });

  it("nao_atende: portal nao respondeu", () => {
    const resultado = verificarSite({
      url: "https://www.exemplo.ba.gov.br",
      statusHttp: null,
      tempoRespostaMs: 0,
      coletadoEm: COLETADO_EM,
    });

    expect(resultado.resultado).toBe("nao_atende");
  });

  it("nao_atende: HTTP 404/500", () => {
    const resultado = verificarSite({
      url: "https://www.exemplo.ba.gov.br",
      statusHttp: 500,
      tempoRespostaMs: 100,
      coletadoEm: COLETADO_EM,
    });

    expect(resultado.resultado).toBe("nao_atende");
  });
});

describe("verificarPlataforma", () => {
  it("atende quando ha pelo menos um sinal", () => {
    const sinais: SinalPlataforma[] = [
      {
        chave: "sai",
        nome: "SAI",
        sinal: "sai2.io.org.br",
        origem: "dominio",
        pagina: "https://x",
      },
    ];

    const resultado = verificarPlataforma(sinais, "https://www.piata.ba.gov.br", COLETADO_EM);

    expect(resultado.resultado).toBe("atende");
    expect(resultado.trecho).toContain("SAI");
  });

  it("nao_verificado quando nenhum sinal bate (nunca chuta)", () => {
    const resultado = verificarPlataforma([], "https://www.piata.ba.gov.br", COLETADO_EM);

    expect(resultado.resultado).toBe("nao_verificado");
  });

  it("menciona os dois fornecedores quando mais de um aparece (achado real: Aiquara)", () => {
    const sinais: SinalPlataforma[] = [
      {
        chave: "sai",
        nome: "SAI",
        sinal: "sai2.io.org.br",
        origem: "dominio",
        pagina: "https://transparencia.aiquara.ba.gov.br/homepage",
      },
      {
        chave: "fator_sistemas",
        nome: "Fator Sistemas",
        sinal: "transparencia.fatorsistemas.com.br",
        origem: "dominio",
        pagina: "https://transparencia.aiquara.ba.gov.br/receita",
      },
    ];

    const resultado = verificarPlataforma(
      sinais,
      "https://transparencia.aiquara.ba.gov.br",
      COLETADO_EM,
    );

    expect(resultado.trecho).toContain("SAI");
    expect(resultado.trecho).toContain("Fator Sistemas");
    expect(resultado.trecho).toContain("mais de um fornecedor");
  });
});

function statusOk(url: string, coletadoEm = COLETADO_EM): StatusLink {
  return { url, tipo: "respondeu", statusHttp: 200, coletadoEm };
}

function statusErro(url: string, statusHttp: number, coletadoEm = COLETADO_EM): StatusLink {
  return { url, tipo: "respondeu", statusHttp, coletadoEm };
}

function statusFalhaColeta(url: string, coletadoEm = COLETADO_EM): StatusLink {
  return { url, tipo: "falha_coleta", coletadoEm };
}

describe("verificarLinksMenu", () => {
  it("atende quando nenhum link do menu tem erro", () => {
    const links = [statusOk("https://x/a"), statusOk("https://x/b")];

    expect(verificarLinksMenu(links, "https://www.piata.ba.gov.br", COLETADO_EM).resultado).toBe(
      "atende",
    );
  });

  it("parcial quando so parte dos links tem erro HTTP confirmado", () => {
    const links = [statusOk("https://x/a"), statusErro("https://x/b", 404)];

    expect(verificarLinksMenu(links, "https://www.piata.ba.gov.br", COLETADO_EM).resultado).toBe(
      "parcial",
    );
  });

  it("nao_atende quando todos os links tem erro HTTP confirmado", () => {
    const links = [statusErro("https://x/a", 500), statusErro("https://x/b", 404)];

    expect(verificarLinksMenu(links, "https://www.piata.ba.gov.br", COLETADO_EM).resultado).toBe(
      "nao_atende",
    );
  });

  it("nao_verificado (nao parcial/nao_atende) quando so ha falha de coleta, sem erro HTTP confirmado", () => {
    const links = [statusOk("https://x/a"), statusFalhaColeta("https://x/b")];
    const evidencia = verificarLinksMenu(links, "https://www.jitauna.ba.gov.br", COLETADO_EM);

    expect(evidencia.resultado).toBe("nao_verificado");
    expect(evidencia.trecho).toContain("sem resposta na coleta");
  });

  it("nao_verificado quando nenhum link de transparencia foi encontrado", () => {
    expect(verificarLinksMenu([], "https://www.piata.ba.gov.br", COLETADO_EM).resultado).toBe(
      "nao_verificado",
    );
  });

  it("usa a data mais recente entre os links verificados (preservada do cache por link)", () => {
    const links = [
      statusOk("https://x/a", "2026-11-20T00:00:00.000Z"),
      statusOk("https://x/b", "2026-11-29T00:00:00.000Z"),
    ];

    const evidencia = verificarLinksMenu(links, "https://www.piata.ba.gov.br", COLETADO_EM);

    expect(evidencia.coletadoEm).toBe("2026-11-29T00:00:00.000Z");
  });
});

function candidatoFalso(
  url: string,
  paginaOrigem = "https://www.piata.ba.gov.br",
): CandidatoPaginaChave {
  return { url, texto: "Receitas", origemMatch: "texto", paginaOrigem };
}

function paginaFalsa(url: string, statusHttp: number, coletadoEm = COLETADO_EM): PaginaColetada {
  return {
    url,
    urlSolicitada: url,
    statusHttp,
    tempoRespostaMs: 0,
    html: "",
    dominiosRequisicoes: [],
    coletadoEm,
  };
}

function resultadoValido(url: string): ResultadoVisitaCandidatos {
  return {
    valido: { candidato: candidatoFalso(url), pagina: paginaFalsa(url, 200) },
    quebrados: [],
  };
}

function resultadoQuebrado(url: string, motivo: string): ResultadoVisitaCandidatos {
  return {
    valido: null,
    quebrados: [{ candidato: candidatoFalso(url), pagina: paginaFalsa(url, 404), motivo }],
  };
}

describe("verificarPaginasChave", () => {
  it("atende so quando um candidato foi encontrado E confirmado (nao so por existir um link)", () => {
    const porCategoria = new Map<ChavePaginaChave, ResultadoVisitaCandidatos>([
      ["receitas", resultadoValido("https://www.piata.ba.gov.br/receitas")],
    ]);

    const evidencias = verificarPaginasChave(
      porCategoria,
      "https://www.piata.ba.gov.br",
      COLETADO_EM,
    );

    expect(evidencias.find((e) => e.item === "pagina:receitas")?.resultado).toBe("atende");
  });

  it("nao_atende (achado de navegacao) quando o unico candidato retornou erro HTTP confirmado", () => {
    const porCategoria = new Map<ChavePaginaChave, ResultadoVisitaCandidatos>([
      ["ldo", resultadoQuebrado("https://www.soutosoares.ba.gov.br/ldo", "retornou HTTP 404")],
    ]);

    const evidencias = verificarPaginasChave(
      porCategoria,
      "https://www.soutosoares.ba.gov.br",
      COLETADO_EM,
    );

    const ldo = evidencias.filter((e) => e.item === "pagina:ldo");
    expect(ldo.some((e) => e.resultado === "nao_atende")).toBe(true);
  });

  it(
    "teste de regressao: um 404 num candidato continua como achado de navegacao mesmo " +
      "quando outro candidato da mesma categoria confirma a pagina",
    () => {
      const porCategoria = new Map<ChavePaginaChave, ResultadoVisitaCandidatos>([
        [
          "receitas",
          {
            valido: {
              candidato: candidatoFalso("https://x/receitas-novo"),
              pagina: paginaFalsa("https://x/receitas-novo", 200),
            },
            quebrados: [
              {
                candidato: candidatoFalso("https://x/receitas-velho"),
                pagina: paginaFalsa("https://x/receitas-velho", 404),
                motivo: "retornou HTTP 404",
              },
            ],
          },
        ],
      ]);

      const evidencias = verificarPaginasChave(porCategoria, "https://x/", COLETADO_EM).filter(
        (e) => e.item === "pagina:receitas",
      );

      expect(
        evidencias.some((e) => e.resultado === "atende" && e.url === "https://x/receitas-novo"),
      ).toBe(true);
      expect(
        evidencias.some(
          (e) => e.resultado === "nao_atende" && e.url === "https://x/receitas-velho",
        ),
      ).toBe(true);
    },
  );

  it("nao_verificado quando a categoria nao tem candidato, e tambem quando todos falharam na coleta", () => {
    const porCategoria = new Map<ChavePaginaChave, ResultadoVisitaCandidatos>([
      [
        "rreo",
        {
          valido: null,
          quebrados: [
            {
              candidato: candidatoFalso("https://x/rreo"),
              pagina: paginaFalsa("https://x/rreo", 0),
              motivo: "a pagina nao respondeu",
            },
          ],
        },
      ],
    ]);

    const evidencias = verificarPaginasChave(
      porCategoria,
      "https://www.piata.ba.gov.br",
      COLETADO_EM,
    );

    expect(
      evidencias.find((e) => e.item === "pagina:rreo" && e.resultado === "nao_verificado"),
    ).toBeTruthy();
    expect(evidencias.find((e) => e.item === "pagina:ldo")?.resultado).toBe("nao_verificado");
  });

  it("nunca marca nao_atende so por falta de candidato na pagina inicial", () => {
    const evidencias = verificarPaginasChave(new Map(), "https://www.piata.ba.gov.br", COLETADO_EM);

    expect(evidencias.every((e) => e.resultado !== "nao_atende")).toBe(true);
  });
});
