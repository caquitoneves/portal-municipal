import { describe, expect, it } from "vitest";
import { ITEM_LINK_QUEBRADO_MENU } from "./atalho-do-criterio.ts";
import {
  verificarLinksMenu,
  verificarPaginasChave,
  verificarPlataforma,
  verificarSite,
  type StatusLink,
} from "./verificacoes.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { REPO_ROOT } from "../util/repo-root.ts";
import {
  carregarPlataformas,
  dominiosFornecedores,
  identificarSinaisPlataforma,
  type SinalPlataforma,
} from "./plataformas.ts";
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

  it("nao_verificado: portal nao respondeu", () => {
    const resultado = verificarSite({
      url: "https://www.exemplo.ba.gov.br",
      statusHttp: null,
      tempoRespostaMs: 0,
      coletadoEm: COLETADO_EM,
    });

    expect(resultado.resultado).toBe("nao_verificado");
  });

  it("nao_verificado: HTTP 403, 429 e 502 deixam disponibilidade em aberto", () => {
    const resultado = verificarSite({
      url: "https://www.exemplo.ba.gov.br",
      statusHttp: 502,
      tempoRespostaMs: 100,
      coletadoEm: COLETADO_EM,
    });

    expect(resultado.resultado).toBe("nao_verificado");
    expect(resultado.trecho).toContain("HTTP 502");
  });

  it.each([403, 429])("não trata bloqueio HTTP %i como link quebrado", (statusHttp) => {
    expect(
      verificarSite({
        url: "https://www.exemplo.ba.gov.br",
        statusHttp,
        tempoRespostaMs: 100,
        coletadoEm: COLETADO_EM,
      }).resultado,
    ).toBe("nao_verificado");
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
    expect(resultado.trecho).toContain("Mais de um fornecedor");
  });
});

function statusOk(url: string, coletadoEm = COLETADO_EM): StatusLink {
  return { url, tipo: "respondeu", statusHttp: 200, urlFinal: url, coletadoEm };
}

function statusErro(url: string, statusHttp: number, coletadoEm = COLETADO_EM): StatusLink {
  return { url, tipo: "respondeu", statusHttp, urlFinal: url, coletadoEm };
}

function statusFalhaColeta(url: string, coletadoEm = COLETADO_EM): StatusLink {
  return { url, tipo: "falha_coleta", coletadoEm };
}

describe("verificarLinksMenu", () => {
  const link = (url: string, texto = "Transparência") => ({ url, texto });
  const comLinks = (statuses: StatusLink[]) =>
    statuses.map((status) => ({
      status,
      link: link(status.url, status.url.endsWith("/a") ? "Receitas" : "Despesas"),
    }));

  it("atende quando nenhum link do menu tem erro", () => {
    const links = comLinks([
      statusOk("https://www.piata.ba.gov.br/a"),
      statusOk("https://www.piata.ba.gov.br/b"),
    ]);

    expect(verificarLinksMenu(links, "https://www.piata.ba.gov.br", COLETADO_EM).resultado).toBe(
      "atende",
    );
  });

  it("parcial quando so parte dos links tem erro HTTP confirmado", () => {
    const links = comLinks([
      statusOk("https://www.piata.ba.gov.br/a"),
      statusErro("https://www.piata.ba.gov.br/b", 404),
    ]);

    expect(verificarLinksMenu(links, "https://www.piata.ba.gov.br", COLETADO_EM).resultado).toBe(
      "parcial",
    );
  });

  it("parcial quando ha atalhos 404, mesmo que os demais tenham outro erro", () => {
    const links = comLinks([
      statusErro("https://www.piata.ba.gov.br/a", 500),
      statusErro("https://www.piata.ba.gov.br/b", 404),
    ]);

    expect(verificarLinksMenu(links, "https://www.piata.ba.gov.br", COLETADO_EM).resultado).toBe(
      "parcial",
    );
  });

  it("nao_verificado (nao parcial/nao_atende) quando so ha falha de coleta, sem erro HTTP confirmado", () => {
    const links = comLinks([
      statusOk("https://www.piata.ba.gov.br/a"),
      statusFalhaColeta("https://www.piata.ba.gov.br/b"),
    ]);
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
    const links = comLinks([
      statusOk("https://www.piata.ba.gov.br/a", "2026-11-20T00:00:00.000Z"),
      statusOk("https://www.piata.ba.gov.br/b", "2026-11-29T00:00:00.000Z"),
    ]);

    const evidencia = verificarLinksMenu(links, "https://www.piata.ba.gov.br", COLETADO_EM);

    expect(evidencia.coletadoEm).toBe("2026-11-29T00:00:00.000Z");
  });

  it("consolida destino final repetido e preserva os dois atalhos no JSON", () => {
    const primeira: StatusLink = {
      url: "https://www.piata.ba.gov.br/a",
      urlFinal: "https://fornecedor/pagina",
      tipo: "respondeu",
      statusHttp: 404,
      coletadoEm: COLETADO_EM,
    };
    const segunda: StatusLink = {
      ...primeira,
      url: "https://www.piata.ba.gov.br/b",
    };
    const evidencia = verificarLinksMenu(
      [
        { status: primeira, link: { url: primeira.url, texto: "Receitas" } },
        { status: segunda, link: { url: segunda.url, texto: "Despesas" } },
      ],
      "https://www.piata.ba.gov.br/",
      COLETADO_EM,
    );
    expect(evidencia.trecho).toContain("1 destino(s)");
    expect(evidencia.atalhos?.map((atalho) => atalho.rotulo)).toEqual(["Receitas", "Despesas"]);
    expect(
      evidencia.atalhos?.every((atalho) => atalho.destinoFinal === "https://fornecedor/pagina"),
    ).toBe(true);
  });

  it("não consolida URLs diferentes quando urlFinal está vazio no cache", () => {
    const evidencia = verificarLinksMenu(
      [
        {
          link: { url: "https://www.piata.ba.gov.br/ok", texto: "Receitas" },
          status: {
            url: "https://www.piata.ba.gov.br/ok",
            urlFinal: "",
            tipo: "respondeu",
            statusHttp: 200,
            coletadoEm: COLETADO_EM,
          },
        },
        {
          link: { url: "https://www.piata.ba.gov.br/radar", texto: "Radar da Transparência" },
          status: {
            url: "https://www.piata.ba.gov.br/radar",
            urlFinal: "",
            tipo: "respondeu",
            statusHttp: 403,
            coletadoEm: COLETADO_EM,
          },
        },
      ],
      "https://www.piata.ba.gov.br/",
      COLETADO_EM,
    );
    expect(evidencia.resultado).toBe("nao_verificado");
    expect(evidencia.trecho).toContain("HTTP 403");
    expect(evidencia.trecho).not.toContain("atalho(s) quebrado(s)");
    expect(evidencia.atalhos).toHaveLength(1);
    expect(evidencia.atalhos?.[0]).toMatchObject({
      rotulo: "Radar da Transparência",
      destino: "https://www.piata.ba.gov.br/radar",
    });
  });
});

function candidatoFalso(
  url: string,
  paginaOrigem = "https://www.piata.ba.gov.br",
  texto = "Receitas",
): CandidatoPaginaChave {
  return { url, texto, origemMatch: "texto", paginaOrigem };
}

function paginaFalsa(url: string, statusHttp: number, coletadoEm = COLETADO_EM): PaginaColetada {
  return {
    url,
    urlSolicitada: url,
    statusHttp,
    tempoRespostaMs: 0,
    html: "",
    conteudoEstavel: true,
    dominiosRequisicoes: [],
    coletadoEm,
  };
}

function resultadoValido(url: string): ResultadoVisitaCandidatos {
  return {
    valido: { candidato: candidatoFalso(url), pagina: paginaFalsa(url, 200), confirmado: true },
    quebrados: [],
  };
}

function resultadoQuebrado(
  url: string,
  motivo: string,
  texto = "Receitas",
): ResultadoVisitaCandidatos {
  return {
    valido: null,
    quebrados: [
      {
        candidato: candidatoFalso(url, undefined, texto),
        pagina: paginaFalsa(url, 404),
        confirmado: true,
        motivo,
      },
    ],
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

  it("parcial: atalho quebrado nao reprova a categoria", () => {
    const porCategoria = new Map<ChavePaginaChave, ResultadoVisitaCandidatos>([
      [
        "ldo",
        resultadoQuebrado("https://www.soutosoares.ba.gov.br/ldo", "retornou HTTP 404", "LDO"),
      ],
    ]);

    const evidencias = verificarPaginasChave(
      porCategoria,
      "https://www.soutosoares.ba.gov.br",
      COLETADO_EM,
    );

    const ldo = evidencias.filter((e) => e.item === "pagina:ldo");
    expect(ldo.some((e) => e.resultado === "parcial")).toBe(true);
    expect(ldo[0]?.trecho).toContain("link quebrado em");
  });

  // Regra do fundador (conferência do segundo lote, 30/11/2026): se o
  // critério tem outro caminho que funciona na mesma página, o link quebrado
  // não acusa o critério; vira "link quebrado no menu".
  it.each([
    ["na mesma página: vira link quebrado no menu", "https://www.piata.ba.gov.br", false],
    ["em outra página (mapa do site): continua item atalho:", "https://x/mapa-do-site", true],
  ])("um 404 de Receitas com a página confirmada por outro link %s", (_, origemQuebrado, acusa) => {
    const porCategoria = new Map<ChavePaginaChave, ResultadoVisitaCandidatos>([
      [
        "receitas",
        {
          valido: {
            candidato: candidatoFalso("https://x/receitas-novo"),
            pagina: paginaFalsa("https://x/receitas-novo", 200),
            confirmado: true,
          },
          quebrados: [
            {
              candidato: candidatoFalso("https://x/receitas-velho", origemQuebrado),
              pagina: paginaFalsa("https://x/receitas-velho", 404),
              confirmado: true,
              motivo: "retornou HTTP 404",
            },
          ],
        },
      ],
    ]);

    const evidencias = verificarPaginasChave(porCategoria, "https://x/", COLETADO_EM);
    const pagina = evidencias.filter((e) => e.item === "pagina:receitas");
    const atalho = evidencias.filter((e) => e.item === "atalho:receitas");
    const menu = evidencias.filter((e) => e.item === ITEM_LINK_QUEBRADO_MENU);

    // Cada item em uma única seção do relatório: a página é "atende" e o
    // atalho quebrado é outro item, não um "parcial" da mesma página.
    expect(pagina).toEqual([
      expect.objectContaining({ resultado: "atende", url: "https://x/receitas-novo" }),
    ]);
    expect(atalho).toHaveLength(acusa ? 1 : 0);
    expect(menu).toHaveLength(acusa ? 0 : 1);
    expect([...atalho, ...menu][0]).toMatchObject({
      resultado: "parcial",
      url: "https://x/receitas-velho",
    });
  });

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
              confirmado: false,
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

describe("verificarPaginasChave: fonte aceita e item único (casos reais de Souto Soares)", () => {
  const PORTAL = "https://www.soutosoares.ba.gov.br/";
  const fornecedores = dominiosFornecedores(
    carregarPlataformas(readFileSync(join(REPO_ROOT, "rules/plataformas.yaml"), "utf8")),
  );

  function soPara(chave: ChavePaginaChave, resultado: ResultadoVisitaCandidatos) {
    return verificarPaginasChave(
      new Map([[chave, resultado]]),
      PORTAL,
      COLETADO_EM,
      fornecedores,
    ).filter((e) => e.item === `pagina:${chave}` || e.item === `atalho:${chave}`);
  }

  // Erro real (29/11/2026): o link "Acesso à Informação" da home aponta para
  // a página genérica do governo federal e virou "atende" para o e-SIC. O
  // link tem de levar às informações do próprio órgão (Cartilha PNTP 2026,
  // p. 50, item g).
  it("página fora do domínio do município e de fornecedor reconhecido não é prova", () => {
    const evidencias = soPara(
      "e_sic",
      resultadoValido("https://www.gov.br/acessoainformacao/pt-br"),
    );

    expect(evidencias).toEqual([
      expect.objectContaining({ item: "pagina:e_sic", resultado: "nao_verificado" }),
    ]);
    expect(evidencias[0]!.trecho).toContain("www.gov.br");
  });

  it("página de fornecedor reconhecido (rules/plataformas.yaml) é aceita", () => {
    const evidencias = soPara(
      "receitas",
      resultadoValido("https://transparencia.fatorsistemas.com.br/?id=pm_soutosoares"),
    );

    expect(evidencias).toEqual([
      expect.objectContaining({ item: "pagina:receitas", resultado: "atende" }),
    ]);
  });

  it("subdomínio do município é aceito", () => {
    const evidencias = soPara(
      "rreo",
      resultadoValido("https://transparencia.soutosoares.ba.gov.br/rreo"),
    );

    expect(evidencias[0]?.resultado).toBe("atende");
  });

  // Erro real: pagina:ouvidoria apareceu duas vezes no relatório ("falha de
  // coleta em ..." e "Nenhum dos 1 candidato(s) pôde ser confirmado").
  it("uma categoria sem página confirmada gera uma única evidência", () => {
    const evidencias = soPara("ouvidoria", {
      valido: null,
      quebrados: [
        {
          candidato: candidatoFalso("http://www.sgouve.com.br/", PORTAL),
          pagina: paginaFalsa("http://www.sgouve.com.br/", 0),
          confirmado: false,
          motivo: "sem resposta na coleta",
        },
      ],
    });

    expect(evidencias.filter((e) => e.item === "pagina:ouvidoria")).toHaveLength(1);
    expect(evidencias[0]).toMatchObject({ resultado: "nao_verificado" });
    expect(evidencias[0]!.trecho).toContain("sem resposta na coleta");
  });
});

describe("verificarPlataforma: fornecedores com papel (sinais reais de Souto Soares)", () => {
  it("lista cada fornecedor uma vez, com o papel do rules/plataformas.yaml", () => {
    const regras = carregarPlataformas(
      readFileSync(join(REPO_ROOT, "rules/plataformas.yaml"), "utf8"),
    );
    const html =
      '<a href="https://transparencia.fatorsistemas.com.br/?id=pm_soutosoares">Transparência</a>' +
      '<a href="https://www.ipmbrasil.org.br/visualizar-publicacoes?cod=4122">SIC</a>' +
      '<a href="http://www.sgouve.com.br/">Ouvidoria</a>';
    const sinais = [
      ...identificarSinaisPlataforma([], html, regras, "https://www.soutosoares.ba.gov.br/"),
      ...identificarSinaisPlataforma([], html, regras, "https://www.soutosoares.ba.gov.br/x"),
    ];

    const evidencia = verificarPlataforma(
      sinais,
      "https://www.soutosoares.ba.gov.br/",
      COLETADO_EM,
    );

    expect(evidencia.fornecedores).toEqual([
      { nome: "Fator Sistemas", papel: "transparência" },
      { nome: "IPM", papel: "e-SIC" },
      { nome: "SGOuve", papel: "ouvidoria" },
    ]);
  });
});
