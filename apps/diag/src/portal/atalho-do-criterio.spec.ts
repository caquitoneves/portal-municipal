import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Coletor, PaginaColetada } from "../rede/coletar.ts";
import { REPO_ROOT } from "../util/repo-root.ts";
import { ehAtalhoDoCriterio, ITEM_LINK_QUEBRADO_MENU, juntarAoMenu } from "./atalho-do-criterio.ts";
import { verificarInstrumentoVigente } from "./coletar-achados.ts";
import type { Evidencia } from "./evidencia.ts";
import { paginaConfirmaCategoria } from "./exercicio-vigente.ts";
import { extrairLinks } from "./html.ts";
import {
  classificarPaginasChave,
  padroesDaCategoria,
  resolverPaginasChave,
  type ChavePaginaChave,
} from "./paginas-chave.ts";
import { carregarPlataformas, dominiosFornecedores } from "./plataformas.ts";
import { capturarAchados } from "../relatorio/capturas.ts";
import { encontrarLinksTransparencia } from "./menu-transparencia.ts";
import { fonteAceita, verificarLinksMenu, verificarPaginasChave } from "./verificacoes.ts";
import { visitarCandidatos } from "./visitar-candidatos.ts";

/**
 * Correção de categoria do link quebrado (conferência do fundador, segundo
 * lote da Bahia, 30/11/2026), com as páginas reais da coleta
 * (`test/fixtures/lote-ba-2/`). Os 404 são os observados na coleta
 * (`evidencias.json` de cada cidade).
 */
const LOTE = join(import.meta.dirname, "../../test/fixtures/lote-ba-2");
const COLETADO_EM = "2026-11-30T12:00:00.000Z";
const DOMINIOS = dominiosFornecedores(
  carregarPlataformas(readFileSync(join(REPO_ROOT, "rules/plataformas.yaml"), "utf8")),
);

function paginaReal(caminho: string): PaginaColetada {
  return JSON.parse(readFileSync(join(LOTE, caminho + ".pagina.json"), "utf8")) as PaginaColetada;
}

function pagina404(url: string): PaginaColetada {
  return {
    url,
    urlSolicitada: url,
    statusHttp: 404,
    tempoRespostaMs: 0,
    html: "",
    conteudoEstavel: true,
    dominiosRequisicoes: [],
    coletadoEm: COLETADO_EM,
  };
}

/** Coletor de mentira: cada URL devolve a página salva (real ou o 404 observado). */
function coletorDe(paginas: PaginaColetada[], semResposta: string[] = []): Coletor {
  const porUrl = new Map(paginas.map((p) => [p.urlSolicitada, p]));
  const buscar = (url: string) => {
    const pagina = porUrl.get(url);
    if (!pagina) throw new Error("fixture ausente: " + url);
    return pagina;
  };
  return {
    verificarStatusLinks: async (urls: string[]) =>
      urls.map((url) =>
        semResposta.includes(url)
          ? { url, tipo: "falha_coleta", coletadoEm: COLETADO_EM }
          : {
              url,
              tipo: "respondeu",
              statusHttp: buscar(url).statusHttp,
              urlFinal: buscar(url).url,
              coletadoEm: COLETADO_EM,
            },
      ),
    visitarPagina: async (url: string) => buscar(url),
  } as unknown as Coletor;
}

function candidatosDaHome(home: PaginaColetada, chave: ChavePaginaChave) {
  const encontradas = classificarPaginasChave(extrairLinks(home.html), home.url);
  return resolverPaginasChave(encontradas).get(chave) ?? [];
}

const MENU_TRANSPARENCIA: Evidencia = {
  item: "menu_transparencia",
  resultado: "atende",
  url: "https://x/",
  coletadoEm: COLETADO_EM,
  trecho: "3 link(s) verificado(s), nenhum com erro.",
};

describe("um link quebrado só acusa o critério se for o atalho dele", () => {
  it("Pintadas: 'Lei de Acesso à Informação' dá 404, mas o 'E-sic' da mesma home abre o e-SIC", async () => {
    const home = paginaReal("pintadas/homepage");
    const esic = paginaReal("pintadas/esic");
    const lai = "https://pintadas.ba.gov.br/wp/lei-de-acesso-a-informacao/";
    const candidatos = candidatosDaHome(home, "e_sic");
    expect(candidatos.map((c) => c.url)).toEqual(expect.arrayContaining([lai, esic.urlSolicitada]));

    const resultado = await visitarCandidatos(
      coletorDe([pagina404(lai), esic]),
      candidatos,
      { semCache: false },
      (p) => paginaConfirmaCategoria(p.html, padroesDaCategoria("e_sic")),
    );
    const evidencias = verificarPaginasChave(
      new Map([["e_sic", resultado]]),
      home.url,
      COLETADO_EM,
      DOMINIOS,
    );

    const esicEvidencia = evidencias.find((e) => e.item === "pagina:e_sic")!;
    // Transparência Oficial cadastrada (pmpintadas.transparenciaoficialba.com.br).
    expect(esicEvidencia).toMatchObject({ resultado: "atende", url: esic.url });
    expect(evidencias.some((e) => e.item === "atalho:e_sic")).toBe(false);

    const menu = juntarAoMenu([MENU_TRANSPARENCIA, ...evidencias]).find(
      (e) => e.item === "menu_transparencia",
    )!;
    expect(menu.resultado).toBe("parcial");
    expect(menu.atalhos?.map((a) => a.destino)).toEqual([lai]);
    expect(menu.trecho).toContain('"Lei de Acesso à Informação"');
  });

  it("Pintadas, rodada seguinte: o portal do e-SIC não respondeu à checagem; o e-SIC fica não verificado, não parcial", async () => {
    // Coleta real de 30/11/2026, 15:43: o link "E-sic" deu falha de coleta
    // (`.cache/links`), e a acusação pelo 404 da Lei de Acesso voltou.
    const home = paginaReal("pintadas/homepage");
    const esic = paginaReal("pintadas/esic").urlSolicitada;
    const lai = "https://pintadas.ba.gov.br/wp/lei-de-acesso-a-informacao/";
    const candidatos = candidatosDaHome(home, "e_sic");

    const resultado = await visitarCandidatos(
      coletorDe([pagina404(lai)], [esic]),
      candidatos,
      { semCache: false },
      (p) => paginaConfirmaCategoria(p.html, padroesDaCategoria("e_sic")),
    );
    const evidencias = verificarPaginasChave(
      new Map([["e_sic", resultado]]),
      home.url,
      COLETADO_EM,
      DOMINIOS,
    );

    expect(evidencias.find((e) => e.item === "pagina:e_sic")?.resultado).toBe("nao_verificado");
    expect(evidencias.find((e) => e.item === ITEM_LINK_QUEBRADO_MENU)?.url).toBe(lai);
  });

  it("Pintadas: 'LGPD' dá 404 e não há outro caminho; continua acusando a LGPD (achado conferido)", async () => {
    const home = paginaReal("pintadas/homepage");
    const lgpd = "https://pintadas.ba.gov.br/wp/lgpd/";
    const candidatos = candidatosDaHome(home, "lgpd");
    expect(candidatos.map((c) => c.url)).toEqual([lgpd]);

    const resultado = await visitarCandidatos(coletorDe([pagina404(lgpd)]), candidatos, {
      semCache: false,
    });
    const evidencias = verificarPaginasChave(
      new Map([["lgpd", resultado]]),
      home.url,
      COLETADO_EM,
      DOMINIOS,
    );
    expect(evidencias.find((e) => e.item === "pagina:lgpd")?.resultado).toBe("parcial");
    expect(evidencias.some((e) => e.item === ITEM_LINK_QUEBRADO_MENU)).toBe(false);
  });

  it.each(["ldo", "loa"] as const)(
    "Baianópolis: 'Escuta Pública' (página da escuta de 2023) dá 404 e não acusa a %s",
    async (instrumento) => {
      const home = paginaReal("baianopolis/homepage");
      const escuta = "https://baianopolis.ba.gov.br/escuta-publica-on-line-ldo-2023-loa-2023";
      const candidatos = candidatosDaHome(home, instrumento);
      expect(candidatos.map((c) => c.url)).toContain(escuta);

      const evidencias = await verificarInstrumentoVigente(
        coletorDe(candidatos.map((c) => pagina404(c.url))),
        instrumento,
        candidatos,
        { semCache: false },
        DOMINIOS,
      );
      expect(evidencias.some((e) => e.item === `pagina:${instrumento}`)).toBe(false);

      const menu = juntarAoMenu([MENU_TRANSPARENCIA, ...evidencias]).find(
        (e) => e.item === "menu_transparencia",
      )!;
      expect(menu.resultado).toBe("parcial");
      expect(menu.atalhos?.map((a) => a.destino)).toContain(escuta);
    },
  );

  it("Baianópolis: com a seção de LDO no ar, a 'Escuta Pública' quebrada não vira 'atalho:ldo'", async () => {
    const home = paginaReal("baianopolis/homepage");
    const escuta = "https://baianopolis.ba.gov.br/escuta-publica-on-line-ldo-2023-loa-2023";
    const secao = "https://portaldatransparencia.baianopolis.ba.gov.br/ldo/";
    const candidatos = [
      ...candidatosDaHome(home, "ldo"),
      { url: secao, texto: "LDO", origemMatch: "texto" as const, paginaOrigem: home.url },
    ];
    const paginaSecao: PaginaColetada = {
      ...pagina404(secao),
      statusHttp: 200,
      html: "<table><tr><td>LDO - Lei de Diretrizes Orçamentárias</td></tr></table>",
    };
    const resultado = await visitarCandidatos(
      coletorDe([...candidatosDaHome(home, "ldo").map((c) => pagina404(c.url)), paginaSecao]),
      candidatos,
      { semCache: false },
      (p) => paginaConfirmaCategoria(p.html, padroesDaCategoria("ldo")),
    );
    const evidencias = verificarPaginasChave(
      new Map([["ldo", resultado]]),
      home.url,
      COLETADO_EM,
      DOMINIOS,
    );
    expect(evidencias.find((e) => e.item === "pagina:ldo")?.resultado).toBe("atende");
    expect(evidencias.some((e) => e.item === "atalho:ldo")).toBe(false);
    expect(evidencias.find((e) => e.item === ITEM_LINK_QUEBRADO_MENU)?.url).toBe(escuta);
  });
});

describe("ehAtalhoDoCriterio", () => {
  const ldo = padroesDaCategoria("ldo");
  it.each([
    ["LDO", "https://x/ldo/", true],
    ["Lei de Diretrizes Orçamentárias", "https://x/lei-de-diretrizes-orcamentarias", true],
    ["Escuta Pública", "https://x/escuta-publica-on-line-ldo-2023-loa-2023", false],
    ["Escuta Pública LDO 2023", "https://x/escuta-publica-ldo", false],
    ["LDO", "https://x/?page_id=123", false],
    ["Audiência pública da LDO", "https://x/audiencia-publica-ldo", false],
    // Ibitiara (achado conferido): rótulo longo, tirado do mapa do site.
    [
      "Prefeitura de Ibitiara-BA - Portal da Transparência - Lei de Diretrizes Orçamentárias (LDO)",
      "https://www.ibitiara.ba.gov.br/acesso-a-informacao/lei-de-diretrizes-orcamentarias-ldo",
      true,
    ],
  ])("%s → %s: %s", (texto, url, esperado) => {
    expect(ehAtalhoDoCriterio({ texto, url }, ldo)).toBe(esperado);
  });

  it("e-SIC pelo endereço da Lei de Acesso à Informação (com acento no rótulo, sem no endereço)", () => {
    expect(
      ehAtalhoDoCriterio(
        {
          texto: "Lei de Acesso à Informação",
          url: "https://pintadas.ba.gov.br/wp/lei-de-acesso-a-informacao/",
        },
        padroesDaCategoria("e_sic"),
      ),
    ).toBe(true);
  });
});

describe("juntarAoMenu", () => {
  it("o mesmo destino quebrado entra uma vez só, e os itens provisórios saem", () => {
    const extra = (item: string): Evidencia => ({
      item,
      resultado: "parcial",
      url: "https://x/escuta",
      coletadoEm: COLETADO_EM,
      trecho: '"Escuta Pública" (origem https://x/, destino https://x/escuta: retornou HTTP 404)',
      atalhos: [
        {
          categoria: "menu_transparencia",
          rotulo: "Escuta Pública",
          origem: "https://x/",
          destino: "https://x/escuta",
        },
      ],
    });
    const saida = juntarAoMenu([
      MENU_TRANSPARENCIA,
      extra(ITEM_LINK_QUEBRADO_MENU),
      extra(ITEM_LINK_QUEBRADO_MENU),
    ]);
    expect(saida).toHaveLength(1);
    expect(saida[0]!.atalhos).toHaveLength(1);
    expect(saida[0]!.trecho).toContain("1 link(s) quebrado(s)");
  });
});

describe("Transparência Oficial: o subdomínio identifica o município (conferência do fundador, 30/11/2026)", () => {
  it.each([
    ["https://www.pmpintadas.transparenciaoficialba.com.br/pagina.php?ref=esic", true],
    ["http://pmpintadas.transparenciaoficialba.com.br/pagina?ref=home", true],
    ["https://www.pmoutracidade.transparenciaoficialba.com.br/pagina.php?ref=esic", false],
    ["https://transparenciaoficialba.com.br/", false],
  ])("%s → %s", (url, aceita) => {
    expect(fonteAceita(url, "https://pintadas.ba.gov.br/wp/", DOMINIOS)).toBe(aceita);
  });

  it("sem domínio .gov.br na origem, o subdomínio não pode ser conferido", () => {
    expect(
      fonteAceita(
        "https://www.pmpintadas.transparenciaoficialba.com.br/pagina.php?ref=esic",
        "https://www.exemplo.com.br/",
        DOMINIOS,
      ),
    ).toBe(false);
  });
});

describe("captura do achado do menu: o 404 confirmado, não o link sem resposta", () => {
  it("Pintadas: fotografa a 'Lei de Acesso à Informação' (404), não o 'Diário Oficial Anterior a 2017' (sem resposta)", async () => {
    // Erro real da rodada de 30/11/2026: o relatório saiu "sem captura (a
    // página não respondeu na captura)", porque tentou o link sem resposta.
    const home = paginaReal("pintadas/homepage");
    const lai = "https://pintadas.ba.gov.br/wp/lei-de-acesso-a-informacao/";
    const links = encontrarLinksTransparencia(extrairLinks(home.html), home.url);
    const diarioAntigo = links.find((l) => /Anterior a 2017/.test(l.texto))!;
    expect(diarioAntigo).toBeDefined();

    const menu = verificarLinksMenu(
      links.map((link) => ({
        link,
        status:
          link.url === diarioAntigo.url
            ? { url: link.url, tipo: "falha_coleta" as const, coletadoEm: COLETADO_EM }
            : {
                url: link.url,
                tipo: "respondeu" as const,
                statusHttp: 200,
                urlFinal: link.url,
                coletadoEm: COLETADO_EM,
              },
      })),
      home.url,
      COLETADO_EM,
      DOMINIOS,
    );
    const resultado = await visitarCandidatos(
      coletorDe([pagina404(lai)], [paginaReal("pintadas/esic").urlSolicitada]),
      candidatosDaHome(home, "e_sic"),
      { semCache: false },
    );
    const evidencias = juntarAoMenu([
      menu,
      ...verificarPaginasChave(new Map([["e_sic", resultado]]), home.url, COLETADO_EM, DOMINIOS),
    ]);

    const pedidas: string[] = [];
    await capturarAchados(evidencias, "C:/saida", async (url) => {
      pedidas.push(url);
      return { ok: true };
    });
    expect(pedidas).toEqual([lai]);
  });
});
