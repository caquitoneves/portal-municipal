import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Coletor, PaginaColetada } from "../rede/coletar.ts";
import { montarAchados } from "../relatorio/relatorio.ts";
import { coletarAchados, verificarInstrumentoVigente } from "./coletar-achados.ts";
import type { Evidencia } from "./evidencia.ts";
import type { InstrumentoComExercicio } from "./exercicio-vigente.ts";

/**
 * Correções dos erros do segundo lote da Bahia (30/11/2026), com as páginas
 * reais salvas da coleta (`test/fixtures/lote-ba-2/`).
 */
const LOTE = join(import.meta.dirname, "../../test/fixtures/lote-ba-2");

function paginaReal(caminho: string): PaginaColetada {
  return JSON.parse(readFileSync(join(LOTE, caminho + ".pagina.json"), "utf8")) as PaginaColetada;
}

/** Coletor de mentira: cada URL devolve a página real salva. */
function coletorDe(paginas: PaginaColetada[]): Coletor {
  const porUrl = new Map(paginas.map((p) => [p.urlSolicitada, p]));
  return {
    verificarStatusLinks: async (urls: string[]) =>
      urls.map((url) => ({
        url,
        tipo: "respondeu",
        statusHttp: 200,
        urlFinal: url,
        coletadoEm: "2026-11-30T12:00:00.000Z",
      })),
    visitarPagina: async (url: string) => {
      const pagina = porUrl.get(url);
      if (!pagina) throw new Error("fixture ausente: " + url);
      return pagina;
    },
  } as unknown as Coletor;
}

async function exercicioVigente(
  instrumento: InstrumentoComExercicio,
  origem: string,
  pagina: PaginaColetada,
): Promise<Evidencia> {
  const evidencias = await verificarInstrumentoVigente(
    coletorDe([pagina]),
    instrumento,
    [
      {
        url: pagina.urlSolicitada,
        texto: instrumento.toUpperCase(),
        origemMatch: "texto",
        paginaOrigem: origem,
      },
    ],
    { semCache: false },
  );
  return evidencias.find((e) => e.item === `${instrumento}:exercicio_vigente`)!;
}

describe("correção 1: notícia, tag ou formulário não é a listagem do instrumento (Cartilha p. 149-150)", () => {
  // Erro real: "atende" porque a página citava o instrumento e tinha "2026"
  // em qualquer lugar (data da notícia, rodapé). Nenhuma delas é a listagem
  // da LDO ou da LOA publicadas.
  it.each([
    [
      "Aramari, LDO (formulário do Google)",
      "ldo",
      "https://www.aramari.ba.gov.br/site",
      "aramari/ldo-formulario-google",
    ],
    [
      "Brejões, LDO (notícia da audiência)",
      "ldo",
      "https://www.brejoes.ba.gov.br/",
      "brejoes/noticia-audiencia-ppa-ldo-loa",
    ],
    [
      "Brejões, LOA (notícia da audiência)",
      "loa",
      "https://www.brejoes.ba.gov.br/",
      "brejoes/noticia-audiencia-ppa-ldo-loa",
    ],
    [
      "Nordestina, LDO (notícia da LDO 2027)",
      "ldo",
      "https://www.nordestina.ba.gov.br/",
      "nordestina/noticia-ldo-2027",
    ],
    [
      "Nordestina, LOA (notícia da LOA 2027)",
      "loa",
      "https://www.nordestina.ba.gov.br/",
      "nordestina/noticia-loa-2027",
    ],
    [
      "Almadina, LOA (página de tag)",
      "loa",
      "https://www.almadina.ba.gov.br/",
      "almadina/tag-loa-ploa",
    ],
  ] as const)("%s não vira atende", async (_nome, instrumento, origem, fixture) => {
    const evidencia = await exercicioVigente(instrumento, origem, paginaReal(fixture));

    expect(evidencia.resultado).toBe("nao_verificado");
  });

  // As listagens reais das seções continuam valendo.
  it.each([
    ["Aramari, LOA (seção de LOA)", "loa", "https://www.aramari.ba.gov.br/site", "aramari/loa"],
    ["Almadina, LDO (seção de LDO)", "ldo", "https://www.almadina.ba.gov.br/", "almadina/ldo"],
  ] as const)("%s continua atende", async (_nome, instrumento, origem, fixture) => {
    const evidencia = await exercicioVigente(instrumento, origem, paginaReal(fixture));

    expect(evidencia).toMatchObject({ resultado: "atende", url: paginaReal(fixture).url });
  });
});

describe("correção 2: o mesmo link quebrado sai uma vez só nos achados principais", () => {
  // Erro real (Baianópolis): o link "Receitas" quebrado saiu no achado do menu
  // e de novo como achado próprio; o link "Escuta Pública" gerou LDO e LOA.
  const evidencias = JSON.parse(
    readFileSync(join(LOTE, "baianopolis/evidencias.json"), "utf8"),
  ) as Evidencia[];

  it("cada destino quebrado aparece em um único achado", () => {
    const achados = montarAchados(evidencias)!;
    const linhas = achados.split("\n");

    const comReceitas = linhas.filter((l) => l.includes("receitas-geral/"));
    const comEscuta = linhas.filter((l) => l.includes("escuta-publica-on-line-ldo-2023-loa-2023"));
    expect(comReceitas).toHaveLength(1);
    expect(comEscuta).toHaveLength(1);
  });
});

describe("correção 3: página inicial que não carregou é coleta não concluída", () => {
  // Erro real (Guajeru): a navegação estourou os 30 s com a página chegando
  // (504 KB, sem código HTTP). O relatório disse "o portal não respondeu" e o
  // lote contou a cidade como concluída, com as 19 verificações em aberto.
  const homepage = paginaReal("guajeru/homepage");

  it("informa o motivo, e o texto não diz que o portal não respondeu", async () => {
    const coletor = { ...coletorDe([homepage]), async encerrar() {} } as unknown as Coletor;

    const coleta = await coletarAchados(
      homepage.urlSolicitada,
      { semCache: false },
      async () => coletor,
    );

    expect(coleta.motivoColetaIncompleta).toMatch(/página inicial não terminou de carregar/);
    const site = coleta.evidencias.find((e) => e.item === "site")!;
    expect(site.resultado).toBe("nao_verificado");
    expect(site.trecho).not.toMatch(/não respondeu/);
    expect(site.trecho).toMatch(/não terminou de carregar/);
  });

  it("sem nenhum conteúdo, continua dizendo que o portal não respondeu", async () => {
    const vazia = { ...homepage, html: "" };
    const coletor = { ...coletorDe([vazia]), async encerrar() {} } as unknown as Coletor;

    const coleta = await coletarAchados(
      vazia.urlSolicitada,
      { semCache: false },
      async () => coletor,
    );

    expect(coleta.motivoColetaIncompleta).toMatch(/portal não respondeu/);
    expect(coleta.evidencias.find((e) => e.item === "site")!.trecho).toMatch(/não respondeu/);
  });
});
