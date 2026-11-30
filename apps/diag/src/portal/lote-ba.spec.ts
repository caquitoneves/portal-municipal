import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Coletor, PaginaColetada } from "../rede/coletar.ts";
import { aguardarHtmlEstavel } from "../rede/coletar.ts";
import {
  coletarAchados,
  lerListagemPaginada,
  semConclusaoNegativaSeIncompleta,
  semEvidenciaForaDeHttp,
  verificarInstrumentoVigente,
} from "./coletar-achados.ts";
import type { Evidencia } from "./evidencia.ts";
import { contemExercicioVigente } from "./exercicio-vigente.ts";
import { REPO_ROOT } from "../util/repo-root.ts";
import { carregarPlataformas, dominiosFornecedores } from "./plataformas.ts";
import { verificarLinksMenu, verificarPaginasChave, verificarSite } from "./verificacoes.ts";
import type { LinkEncontrado } from "./html.ts";
import {
  classificarPaginasChave,
  padroesDaCategoria,
  resolverPaginasChave,
} from "./paginas-chave.ts";
import { tabelasIncompletas } from "./contagem-tabelas.ts";
import { extrairPeriodos, verificarAtualidade, verificarSerieHistorica } from "./rreo-rgf.ts";

/**
 * Erros reais do lote de 10 cidades da Bahia (30/11/2026), conferidos pelo
 * fundador no portal. Fixtures: páginas renderizadas pelo coletor nesse lote.
 */
const LOTE = join(import.meta.dirname, "../../test/fixtures/lote-ba");

function lerFixture(caminho: string): string {
  return readFileSync(join(LOTE, caminho), "utf8");
}

function pagina(url: string) {
  return { url, coletadoEm: "2026-11-30T03:24:13.703Z", conteudoEstavel: true };
}

// Hora local da coleta (Brasília): 30/11/2026, 00:24.
const NO_DIA_DO_PRAZO = new Date(2026, 10, 30, 0, 24);
const DIA_SEGUINTE = new Date(2026, 11, 1, 0, 1);

describe("correção 1: o 30º dia após o fim do período ainda está no prazo (LRF; Cartilha p. 148)", () => {
  it("Apuarema (#3): em 30/11 o 5º bimestre ainda não é exigível", () => {
    const evidencia = verificarAtualidade(
      extrairPeriodos(lerFixture("apuarema/rreo.html")),
      "bimestre",
      "rreo",
      pagina("https://transparencia.apuarema.ba.gov.br/rreo"),
      NO_DIA_DO_PRAZO,
    );

    expect(evidencia.resultado).not.toBe("nao_atende");
    expect(evidencia.trecho).toContain("4º bimestre de 2026");
  });

  it("Taperoá (#13): em 30/11 o 5º bimestre ainda não é exigível", () => {
    const evidencia = verificarAtualidade(
      extrairPeriodos(lerFixture("taperoa/rreo.html")),
      "bimestre",
      "rreo",
      pagina("https://transparencia.taperoa.ba.gov.br/rreo"),
      NO_DIA_DO_PRAZO,
    );

    expect(evidencia.resultado).not.toBe("nao_atende");
    expect(evidencia.trecho).toContain("4º bimestre de 2026");
  });

  it("Barra da Estiva (#7): continua não atende, sem citar o 5º bimestre", () => {
    const evidencia = verificarAtualidade(
      extrairPeriodos(lerFixture("barra-da-estiva/rreo.html")),
      "bimestre",
      "rreo",
      pagina("https://transparencia.barradaestiva.ba.gov.br/rreo"),
      NO_DIA_DO_PRAZO,
    );

    expect(evidencia.resultado).toBe("nao_atende");
    expect(evidencia.trecho).toContain("O 4º bimestre de 2026, exigível desde 30/09/2026");
    expect(evidencia.trecho).toContain("Bimestres exigíveis de 2026 ausentes: 3º e 4º.");
    expect(evidencia.trecho).not.toContain("5º");
  });

  it("no dia seguinte ao prazo, o 5º bimestre passa a ser exigível", () => {
    const evidencia = verificarAtualidade(
      extrairPeriodos(lerFixture("apuarema/rreo.html")),
      "bimestre",
      "rreo",
      pagina("https://transparencia.apuarema.ba.gov.br/rreo"),
      DIA_SEGUINTE,
    );

    expect(evidencia.resultado).toBe("nao_atende");
    expect(evidencia.trecho).toContain("O 5º bimestre de 2026, exigível desde 30/11/2026");
  });
});

const PADROES_LDO = padroesDaCategoria("ldo");
const PADROES_LOA = padroesDaCategoria("loa");

describe("correção 2: coluna Período/Ano da linha do instrumento (Cartilha p. 150-151)", () => {
  it('Taperoá (#12): LDO 2026 na coluna PERÍODO e na descrição "Lei Orçamentária de 2026"', () => {
    const html = lerFixture("taperoa/ldo.html");

    expect(contemExercicioVigente("ldo", html, PADROES_LDO, 2026)).toBe(true);
  });

  it("Barra da Estiva (#4, #5): LDO e LOA 2026 continuam ausentes", () => {
    expect(
      contemExercicioVigente("ldo", lerFixture("barra-da-estiva/ldo.html"), PADROES_LDO, 2026),
    ).toBe(false);
    expect(
      contemExercicioVigente("loa", lerFixture("barra-da-estiva/loa.html"), PADROES_LOA, 2026),
    ).toBe(false);
  });
});

describe("correção 3: coleta que falhou não vira achado", () => {
  // Erro real (#8): a página inicial de Lagoa Real terminou em about:blank
  // (a própria página navegou para "https://https//..."), com HTTP 200, e o
  // relatório concluiu "sem HTTPS". O site abre em https://lagoareal.ba.gov.br/.
  const homepage = JSON.parse(lerFixture("lagoa-real/homepage.pagina.json")) as PaginaColetada;

  it("site sem endereço http(s) carregado é não verificado", () => {
    const evidencia = verificarSite(homepage);

    expect(evidencia.resultado).toBe("nao_verificado");
    expect(evidencia.trecho).toContain("about:blank");
  });

  it("a coleta inteira trata a página inicial como não carregada", async () => {
    const coletor = {
      visitarPagina: async () => homepage,
      async encerrar() {},
    } as unknown as Coletor;

    const coleta = await coletarAchados(
      "https://portaldatransparencia.lagoareal.ba.gov.br/",
      { semCache: false },
      async () => coletor,
    );

    expect(
      coleta.evidencias.filter((e) => e.resultado === "nao_atende" || e.resultado === "parcial"),
    ).toEqual([]);
  });

  it.each([
    ["https://theajack.github.io/disable-devtool/404.html", "nao_verificado"],
    ["https://lagoareal.ba.gov.br/", "atende"],
    ["https://transparencia.fatorsistemas.com.br/", "atende"],
  ])("Lagoa Real: classifica o destino final %s como %s", async (destino, resultado) => {
    // A captura real terminou em about:blank. Simula-se aqui a outra saída
    // registrada para o bloqueio e dois redirecionamentos válidos.
    const pagina = { ...homepage, url: destino, html: "" };
    const coletor = {
      visitarPagina: async () => pagina,
      verificarStatusLinks: async () => [],
      async encerrar() {},
    } as unknown as Coletor;

    const coleta = await coletarAchados(
      homepage.urlSolicitada,
      { semCache: false },
      async () => coletor,
    );

    expect(coleta.evidencias.find((e) => e.item === "site")).toMatchObject({
      resultado,
      url: destino,
    });
    if (resultado === "nao_verificado") {
      expect(coleta.evidencias.every((e) => e.resultado === "nao_verificado")).toBe(true);
    }
  });
});

const MACAJUBA = JSON.parse(lerFixture("macajuba/homepage.links.json")) as {
  url: string;
  links: LinkEncontrado[];
};

describe("correção 4: transferências e convênios não são receitas (Cartilha p. 65 e 86)", () => {
  // Erro real (#9): o link "Transferências... convênios/acordos" (critério 5.1)
  // foi tratado como a página de receitas (3.1), e o 404 dele virou achado do 3.1.
  it("Macajuba: o link de transferências/convênios não é candidato a receitas", () => {
    const candidatos = resolverPaginasChave(classificarPaginasChave(MACAJUBA.links, MACAJUBA.url));
    const receitas = candidatos.get("receitas") ?? [];

    expect(receitas.some((c) => /transfer|conv[êe]nio/i.test(`${c.texto} ${c.url}`))).toBe(false);
    expect(receitas.some((c) => c.url === "https://macajuba.ba.gov.br/receitas")).toBe(true);
  });
});

const FORNECEDORES = dominiosFornecedores(
  carregarPlataformas(readFileSync(join(REPO_ROOT, "rules/plataformas.yaml"), "utf8")),
);

function paginaRespondeu(url: string, statusHttp: number): PaginaColetada {
  return {
    url,
    urlSolicitada: url,
    statusHttp,
    tempoRespostaMs: 0,
    html: "",
    conteudoEstavel: true,
    dominiosRequisicoes: [],
    coletadoEm: "2026-11-30T03:46:09.942Z",
  };
}

describe("correção 5: atalho quebrado só conta no domínio do município ou de fornecedor", () => {
  // Erro real (#10): em Macajuba, o link "Manual de Navegação" para um PDF de
  // site externo (acessoinformacao.com.br) virou achado do e-SIC.
  it("Macajuba: link externo quebrado não é achado do e-SIC", () => {
    const manual = MACAJUBA.links.find((l) => /ManualNavegacao/.test(l.href))!;
    const destino = "https://www.acessoinformacao.com.br/uploads/ManualNavegacao.pdf";
    const evidencias = verificarPaginasChave(
      new Map([
        [
          "e_sic",
          {
            valido: {
              candidato: {
                url: "https://macajuba.ba.gov.br/perguntas-frequentes/",
                texto: "Perguntas frequentes",
                origemMatch: "texto",
                paginaOrigem: MACAJUBA.url,
              },
              pagina: paginaRespondeu("https://macajuba.ba.gov.br/perguntas-frequentes/", 200),
              confirmado: true,
            },
            quebrados: [
              {
                candidato: {
                  url: destino,
                  texto: manual.texto,
                  origemMatch: "texto",
                  paginaOrigem: MACAJUBA.url,
                },
                pagina: paginaRespondeu(destino, 404),
                confirmado: true,
                motivo: "retornou HTTP 404",
              },
            ],
          },
        ],
      ]),
      MACAJUBA.url,
      "2026-11-30T03:46:09.942Z",
      FORNECEDORES,
    ).filter((e) => e.item.endsWith(":e_sic"));

    expect(evidencias).toEqual([
      expect.objectContaining({ item: "pagina:e_sic", resultado: "atende" }),
    ]);
  });

  // Conferido como certo pelo fundador (29/11/2026): o portal da Sudoeste
  // Informática é o portal de transparência da prefeitura nesse fornecedor.
  it("Souto Soares: o 404 do portal do fornecedor no menu continua achado", () => {
    const destino = "http://transparencia.sudoesteinformatica.com.br/portalPmSoutoSoares/";
    const evidencia = verificarLinksMenu(
      [
        {
          link: { url: destino, texto: "Patrimônio Municipal" },
          status: {
            url: destino,
            tipo: "respondeu",
            statusHttp: 404,
            urlFinal:
              "https://transparencia.sudoesteinformatica.com.br/webrun5/portalPmSoutoSoares/",
            coletadoEm: "2026-11-30T02:16:16.360Z",
          },
        },
      ],
      "https://www.soutosoares.ba.gov.br/",
      "2026-11-30T02:16:16.360Z",
      FORNECEDORES,
    );

    expect(evidencia.resultado).toBe("parcial");
  });

  it("menu: link externo quebrado (fora do município e dos fornecedores) não é achado", () => {
    const destino = "https://www.acessoinformacao.com.br/uploads/ManualNavegacao.pdf";
    const evidencia = verificarLinksMenu(
      [
        {
          link: { url: destino, texto: "Manual de Navegação" },
          status: {
            url: destino,
            tipo: "respondeu",
            statusHttp: 404,
            urlFinal: destino,
            coletadoEm: "2026-11-30T03:46:09.942Z",
          },
        },
      ],
      MACAJUBA.url,
      "2026-11-30T03:46:09.942Z",
      FORNECEDORES,
    );

    expect(evidencia.resultado).not.toBe("parcial");
    expect(evidencia.resultado).not.toBe("nao_atende");
  });
});

function paginaMacajuba(nome: string, estavel?: boolean): PaginaColetada {
  const pagina = JSON.parse(lerFixture(`macajuba/${nome}.pagina.json`)) as PaginaColetada;
  return estavel === undefined ? pagina : { ...pagina, conteudoEstavel: estavel };
}

describe("correção 6: a evidência é a listagem examinada (Cartilha p. 149-150)", () => {
  // Erro real (#11): a seção de PPA de Macajuba tem a tabela, mas a mesma
  // página traz outra tabela vazia ("Nenhum registro encontrado"), e a espera
  // por estabilidade nunca concluía. A conclusão saiu de outra página.
  it("a página com uma tabela de dados e outra vazia é dada como carregada", async () => {
    const html = paginaMacajuba("ppa-documentos").html;

    const conteudo = await aguardarHtmlEstavel(
      async () => html,
      async () => {},
      200,
    );

    expect(conteudo.estavel).toBe(true);
  });

  function coletorCom(paginas: PaginaColetada[]): Coletor {
    return {
      verificarStatusLinks: async (urls: string[]) =>
        urls.map((url) => ({
          url,
          tipo: "respondeu",
          statusHttp: 200,
          urlFinal: url,
          coletadoEm: "2026-11-30T03:45:00Z",
        })),
      visitarPagina: async (url: string) =>
        paginas.find((p) => p.urlSolicitada === url || p.url === url)!,
    } as unknown as Coletor;
  }

  const CANDIDATOS = [
    "https://macajuba.ba.gov.br/documentos/?tipo=relatorio-da-responsabilidade-fiscal",
    "https://macajuba.ba.gov.br/audiencia-publica-ppa/",
    "https://macajuba.ba.gov.br/documentos?tipo=plano-plurianual",
  ].map((url) => ({
    url,
    texto: "PPA",
    origemMatch: "texto" as const,
    paginaOrigem: MACAJUBA.url,
  }));

  it("com a seção de PPA lida, a evidência aponta a seção de PPA", async () => {
    const evidencias = await verificarInstrumentoVigente(
      coletorCom([
        paginaMacajuba("relatorios-fiscais", true),
        paginaMacajuba("audiencia-publica-ppa"),
        paginaMacajuba("ppa-documentos", true),
      ]),
      "ppa",
      CANDIDATOS,
      { semCache: false },
    );
    const ppa = evidencias.find((e) => e.item === "ppa:exercicio_vigente")!;

    expect(ppa.resultado).toBe("nao_atende");
    expect(ppa.url).toBe("https://macajuba.ba.gov.br/documentos/?tipo=plano-plurianual");
  });

  it("se uma listagem pertinente não carregou, a ausência não está provada", async () => {
    const evidencias = await verificarInstrumentoVigente(
      coletorCom([
        paginaMacajuba("relatorios-fiscais", true),
        paginaMacajuba("audiencia-publica-ppa"),
        paginaMacajuba("ppa-documentos", false),
      ]),
      "ppa",
      CANDIDATOS,
      { semCache: false },
    );

    expect(evidencias.find((e) => e.item === "ppa:exercicio_vigente")!.resultado).toBe(
      "nao_verificado",
    );
  });
});

describe("correção B: about:blank nunca vale como listagem nem como evidência", () => {
  // Erro real (2ª rodada, #7): a LOA de Lagoa Real saiu "não atende" com a
  // evidência about:blank. A candidata era a página inicial do portal, que
  // termina em about:blank depois de mostrar a lista de instrumentos.
  it("a página que termina em about:blank não é listagem da LOA", async () => {
    const homepage = JSON.parse(lerFixture("lagoa-real/homepage.pagina.json")) as PaginaColetada;
    const coletor = {
      verificarStatusLinks: async (urls: string[]) =>
        urls.map((url) => ({
          url,
          tipo: "respondeu",
          statusHttp: 200,
          urlFinal: url,
          coletadoEm: homepage.coletadoEm,
        })),
      visitarPagina: async () => homepage,
    } as unknown as Coletor;

    const evidencias = await verificarInstrumentoVigente(
      coletor,
      "loa",
      [
        {
          url: "https://portaldatransparencia.lagoareal.ba.gov.br/",
          texto: "LOA",
          origemMatch: "texto",
          paginaOrigem: "https://portaldatransparencia.lagoareal.ba.gov.br/",
        },
      ],
      { semCache: false },
    );

    expect(
      evidencias.every((e) => /^https?:\/\//.test(e.url) || e.resultado === "nao_verificado"),
    ).toBe(true);
    expect(evidencias.find((e) => e.item === "loa:exercicio_vigente")?.resultado).toBe(
      "nao_verificado",
    );
  });

  it("nenhuma evidência fora de http(s) sai com conclusão (evidências reais de Lagoa Real)", () => {
    const evidencias = JSON.parse(
      lerFixture("lagoa-real/evidencias-2a-rodada.json"),
    ) as Evidencia[];

    const guardadas = semEvidenciaForaDeHttp(evidencias);

    for (const e of guardadas.filter((x) => !/^https?:\/\//.test(x.url))) {
      expect(e.resultado).toBe("nao_verificado");
    }
    expect(guardadas.find((e) => e.item === "loa:exercicio_vigente")?.resultado).toBe(
      "nao_verificado",
    );
  });
});

describe("correção A: tabela paginada por botão só conclui com todos os registros", () => {
  // Erro real (2ª rodada, #11 e #13): a listagem de Macajuba mostrava 15 de
  // 106 registros (DataTables, paginação por botão), e a série histórica saiu
  // "parcial" com 2024 em 0/6; 2024 tem 6/6 nas páginas seguintes.
  const relatorios = paginaMacajuba("relatorios-fiscais", true);

  it("detecta a tabela incompleta e ignora a tabela vazia (0 de 0)", () => {
    expect(tabelasIncompletas(relatorios.html)).toEqual(["15 de 106 registros"]);
    expect(tabelasIncompletas(paginaMacajuba("audiencia-publica-ppa").html)).toEqual([]);
  });

  it("série histórica com a tabela incompleta fica não verificado", async () => {
    const coletor = { visitarPagina: async () => relatorios } as unknown as Coletor;

    const { periodos, motivoIncompleta } = await lerListagemPaginada(coletor, relatorios, {
      semCache: false,
    });
    const serie = semConclusaoNegativaSeIncompleta(
      verificarSerieHistorica(periodos, "bimestre", "rreo", relatorios, 2026),
      motivoIncompleta,
    );

    expect(motivoIncompleta).toContain("15 de 106 registros");
    expect(serie.resultado).toBe("nao_verificado");
  });

  it("exercício vigente com a tabela incompleta fica não verificado", async () => {
    const coletor = {
      verificarStatusLinks: async (urls: string[]) =>
        urls.map((url) => ({
          url,
          tipo: "respondeu",
          statusHttp: 200,
          urlFinal: url,
          coletadoEm: "x",
        })),
      visitarPagina: async () => relatorios,
    } as unknown as Coletor;

    const evidencias = await verificarInstrumentoVigente(
      coletor,
      "ldo",
      [{ url: relatorios.url, texto: "LDO", origemMatch: "texto", paginaOrigem: MACAJUBA.url }],
      { semCache: false },
    );
    const ldo = evidencias.find((e) => e.item === "ldo:exercicio_vigente")!;

    expect(["atende", "nao_verificado"]).toContain(ldo.resultado);
  });
});
