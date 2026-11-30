import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Coletor } from "../rede/coletar.ts";
import { lerListagemPaginada, semConclusaoNegativaSeIncompleta } from "./coletar-achados.ts";
import { linksDePaginacao } from "./paginacao.ts";
import { extrairPeriodos, verificarSerieHistorica } from "./rreo-rgf.ts";

const PILOTOS = join(import.meta.dirname, "../../test/fixtures/pilotos");
const URL_RREO_SOUTO = "https://www.soutosoares.ba.gov.br/transparencia/gestaofiscal.php?id=rreo";
const URL_PAG2_SOUTO =
  "https://www.soutosoares.ba.gov.br/transparencia/gestaofiscal.php?inicio=1&final=9&id=rreo";

function lerFixture(caminho: string): string {
  return readFileSync(join(PILOTOS, caminho), "utf8");
}

describe("linksDePaginacao", () => {
  it('Souto Soares (IPM): acha o link "Pág 2", sem repetir a página atual nem "Última"', () => {
    const html = lerFixture("souto-soares/gestaofiscal-rreo.html");

    expect(linksDePaginacao(html, URL_RREO_SOUTO)).toEqual([URL_PAG2_SOUTO]);
  });

  it("Ibitiara: paginador com caminho /rreop/2 e /rreop/3 (marcação real)", () => {
    const base =
      "https://www.ibitiara.ba.gov.br/portal-da-transparencia/publicacoes/relatorios-resumido-de-execucao-orcamentaria-rreo";
    const html =
      '<nav class="paginator"><a class="paginator_item" title="Primeira página" href="' +
      base +
      'p/1">&lt;&lt;</a><span class="paginator_item paginator_active">1</span>' +
      '<a class="paginator_item" title="Página 2" href="' +
      base +
      'p/2">2</a><a class="paginator_item" title="Página 3" href="' +
      base +
      'p/3">3</a><a class="paginator_item" title="Última página" href="' +
      base +
      'p/3">&gt;&gt;</a></nav>';

    expect(linksDePaginacao(html, base)).toEqual([`${base}p/2`, `${base}p/3`]);
  });

  it("link numérico para outro caminho do site não é paginação desta listagem", () => {
    const html = '<a href="https://www.soutosoares.ba.gov.br/noticias.php?pag=2">2</a>';

    expect(linksDePaginacao(html, URL_RREO_SOUTO)).toEqual([]);
  });
});

describe("série histórica com as duas páginas da listagem (fixtures reais de Souto Soares)", () => {
  const pagina = {
    url: URL_RREO_SOUTO,
    coletadoEm: "2026-11-29T19:59:43.277Z",
    conteudoEstavel: true,
  };

  // Erro real (29/11/2026): só a página 1 era lida, e 2023 aparecia com 2 de 6
  // bimestres. A página 2 tem o 1º, o 2º e o 3º de 2023. O 4º está escrito
  // "4º MIMESTRE -2023" na página 1 (erro de digitação, tratado no passo
  // 5.5). Série histórica do RREO: Cartilha PNTP 2026, p. 148.
  it("conta os bimestres de 2023 que estão na página 2", () => {
    const so1 = verificarSerieHistorica(
      extrairPeriodos(lerFixture("souto-soares/gestaofiscal-rreo.html")),
      "bimestre",
      "rreo",
      pagina,
      2026,
    );
    expect(so1.trecho).toContain("2023: 2/6");

    const periodos = [
      ...extrairPeriodos(lerFixture("souto-soares/gestaofiscal-rreo.html")),
      ...extrairPeriodos(lerFixture("souto-soares/gestaofiscal-rreo-pag2.html")),
    ];
    const comAs2 = verificarSerieHistorica(periodos, "bimestre", "rreo", pagina, 2026);
    expect(comAs2.trecho).toContain("2023: 5/6");
  });
});

describe("lerListagemPaginada (coletor falso com as páginas reais de Souto Soares)", () => {
  function paginaColetada(url: string, html: string, statusHttp: number | null = 200) {
    return {
      url,
      urlSolicitada: url,
      statusHttp,
      tempoRespostaMs: 0,
      html,
      conteudoEstavel: statusHttp !== null,
      dominiosRequisicoes: [],
      coletadoEm: "2026-11-29T19:59:43.277Z",
    };
  }
  const pagina1 = paginaColetada(URL_RREO_SOUTO, lerFixture("souto-soares/gestaofiscal-rreo.html"));

  it("junta os períodos da página 2", async () => {
    const visitadas: string[] = [];
    const coletor = {
      visitarPagina: async (url: string) => {
        visitadas.push(url);
        return paginaColetada(url, lerFixture("souto-soares/gestaofiscal-rreo-pag2.html"));
      },
    } as unknown as Coletor;

    const { periodos, motivoIncompleta } = await lerListagemPaginada(coletor, pagina1, {
      semCache: false,
    });

    expect(visitadas).toEqual([URL_PAG2_SOUTO]);
    expect(motivoIncompleta).toBeNull();
    expect(periodos.some((p) => p.ano === 2023 && p.periodo === 1 && p.tipo === "bimestre")).toBe(
      true,
    );
  });

  // Erro real (Ibitiara, 29/11/2026): o link "2" da listagem de RREO leva a
  // /erro/404 com HTTP 200 (404 suave). A página de erro era lida como página
  // vazia, e a série saía "parcial" (2023: 0/6, 2024: 4/6).
  it("página extra que cai num 404 suave não conta como lida", async () => {
    const coletor = {
      visitarPagina: async () =>
        paginaColetada(
          "https://www.ibitiara.ba.gov.br/erro/404",
          "<title>404 - Ooops. Conteúdo indisponível :/</title>",
        ),
    } as unknown as Coletor;

    const { motivoIncompleta } = await lerListagemPaginada(coletor, pagina1, { semCache: false });

    expect(motivoIncompleta).toContain("página de erro");
    expect(motivoIncompleta).toContain("https://www.ibitiara.ba.gov.br/erro/404");
  });

  it("se a página 2 não abre, a ausência deixa de estar provada", async () => {
    const coletor = {
      visitarPagina: async (url: string) => paginaColetada(url, "", null),
    } as unknown as Coletor;

    const { periodos, motivoIncompleta } = await lerListagemPaginada(coletor, pagina1, {
      semCache: false,
    });
    const serie = semConclusaoNegativaSeIncompleta(
      verificarSerieHistorica(periodos, "bimestre", "rreo", pagina1, 2026),
      motivoIncompleta,
    );

    expect(motivoIncompleta).toContain("sem resposta");
    expect(serie.resultado).toBe("nao_verificado");
    expect(serie.trecho).toContain("Conclusão não confirmada");
  });
});
