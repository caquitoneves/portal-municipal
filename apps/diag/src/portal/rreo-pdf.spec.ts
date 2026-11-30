import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ArquivoBaixado, CapturaPorClique, Coletor } from "../rede/coletar.ts";
import { REPO_ROOT } from "../util/repo-root.ts";
import { carregarRegrasAnexosRreo } from "./anexos-rreo.ts";
import type { LeitorOcr, PaginaOcr } from "./ocr-pdf.ts";
import {
  escolherPeriodosParaAnexos,
  extrairDocumentosPorPeriodo,
  verificarAnexosDoPeriodo,
  type DocumentoDoPeriodo,
} from "./rreo-pdf.ts";

const PILOTOS = join(REPO_ROOT, "apps/diag/test/fixtures/pilotos");
const COLETADO_EM = "2026-11-29T21:46:01Z";
const URL_LISTAGEM_SOUTO =
  "https://www.soutosoares.ba.gov.br/transparencia/gestaofiscal.php?id=rreo";
const URL_PDF_1BIM_SOUTO =
  "https://www.soutosoares.ba.gov.br/transparencia/upload/79c42464f6454e2cccd4d262b2d853fa.pdf";

const htmlSouto = readFileSync(join(PILOTOS, "souto-soares/gestaofiscal-rreo.html"), "utf8");
const pdfSouto = new Uint8Array(readFileSync(join(PILOTOS, "souto-soares/rreo-1bim-2026.pdf")));
const regras = carregarRegrasAnexosRreo(
  readFileSync(join(REPO_ROOT, "rules/lrf/rreo-anexos.yaml"), "utf8"),
);

/** Coletor sem rede: só `baixarArquivo` importa aqui. */
function coletorComArquivos(
  arquivos: Record<string, Partial<ArquivoBaixado>>,
  capturavel: string | null = null,
): Coletor & { baixados: string[]; cliques: CapturaPorClique[] } {
  const baixados: string[] = [];
  const cliques: CapturaPorClique[] = [];
  return {
    baixados,
    cliques,
    async visitarPagina() {
      throw new Error("não usado");
    },
    async verificarStatusLinks() {
      return [];
    },
    async baixarArquivo(url: string): Promise<ArquivoBaixado> {
      baixados.push(url);
      const arquivo = arquivos[url];
      return {
        url,
        urlFinal: url,
        statusHttp: arquivo ? 200 : 404,
        contentType: "application/pdf",
        bytes: null,
        motivo: arquivo ? undefined : "retornou HTTP 404",
        coletadoEm: COLETADO_EM,
        ...arquivo,
      };
    },
    async capturarUrlAoClicar(_url: string, captura: CapturaPorClique) {
      cliques.push(captura);
      return capturavel
        ? { url: capturavel, coletadoEm: COLETADO_EM }
        : { url: null, motivo: "a linha não foi encontrada na listagem", coletadoEm: COLETADO_EM };
    },
    async capturarTela() {
      return { ok: false, motivo: "sem captura no teste" };
    },
    async encerrar() {},
  };
}

describe("extrairDocumentosPorPeriodo (listagem real de Souto Soares, IPM)", () => {
  const documentos = extrairDocumentosPorPeriodo(htmlSouto, URL_LISTAGEM_SOUTO);

  it('acha o PDF "Anexo" de cada bimestre, com URL absoluta', () => {
    const primeiro2026 = documentos.find((d) => d.ano === 2026 && d.periodo === 1);
    expect(primeiro2026?.pdfs).toEqual([URL_PDF_1BIM_SOUTO]);
  });

  it('ignora a linha "4º QUADRIMESTRE" na listagem de RREO (não é bimestre)', () => {
    expect(documentos.some((d) => d.ano === 2026 && d.periodo === 4)).toBe(false);
  });

  it("escolhe o bimestre mais recente e o 6º bimestre mais recente, juntando a republicação", () => {
    const alvos = escolherPeriodosParaAnexos(documentos);
    expect(alvos.map((a) => `${a.periodo}/${a.ano}`)).toEqual(["3/2026", "6/2025"]);
    expect(alvos[1]!.pdfs).toHaveLength(2);
  });

  it("reconhece links de PDF na query (Handler.ashx da SAI)", () => {
    const html =
      '<table><tr><td data-title="Período">1º Bimestre</td><td data-title="Ano">2026</td>' +
      '<td><a href="https://sai2.io.org.br/Handler.ashx?f=f&amp;query=abc.pdf">ver</a></td></tr></table>';
    expect(
      extrairDocumentosPorPeriodo(html, "https://transparencia.x.ba.gov.br/rreo")[0]?.pdfs,
    ).toEqual(["https://sai2.io.org.br/Handler.ashx?f=f&query=abc.pdf"]);
  });
});

describe("verificarAnexosDoPeriodo (sem rede)", () => {
  const primeiroBimestre: DocumentoDoPeriodo = {
    periodo: 1,
    ano: 2026,
    trecho: "RREO 1º BIMESTRE - 2026",
    pdfs: [URL_PDF_1BIM_SOUTO],
  };

  it("baixa o PDF real e confere os anexos (lista rascunho: não vira atende)", async () => {
    const coletor = coletorComArquivos({ [URL_PDF_1BIM_SOUTO]: { bytes: pdfSouto } });
    const evidencia = await verificarAnexosDoPeriodo(
      coletor,
      primeiroBimestre,
      URL_LISTAGEM_SOUTO,
      regras,
      {
        semCache: false,
      },
    );
    expect(evidencia).toMatchObject({
      item: "rreo:anexos",
      resultado: "nao_verificado",
      url: URL_PDF_1BIM_SOUTO,
    });
    expect(evidencia.trecho).toContain("todos os anexos da lista de referência");
  }, 30_000);

  it("PDF de outro período ligado à linha errada fica não verificado", async () => {
    const coletor = coletorComArquivos({ "https://x/3bim.pdf": { bytes: pdfSouto } });
    const evidencia = await verificarAnexosDoPeriodo(
      coletor,
      { periodo: 3, ano: 2026, trecho: "RREO 3º BIMESTRE - 2026", pdfs: ["https://x/3bim.pdf"] },
      URL_LISTAGEM_SOUTO,
      regras,
      { semCache: false },
    );
    expect(evidencia.resultado).toBe("nao_verificado");
    expect(evidencia.trecho).toContain("declara outro período (1º bimestre de 2026)");
  }, 30_000);

  it("tenta o próximo link quando o primeiro falha", async () => {
    const coletor = coletorComArquivos({ [URL_PDF_1BIM_SOUTO]: { bytes: pdfSouto } });
    const evidencia = await verificarAnexosDoPeriodo(
      coletor,
      { ...primeiroBimestre, pdfs: ["https://x/quebrado.pdf", URL_PDF_1BIM_SOUTO] },
      URL_LISTAGEM_SOUTO,
      regras,
      { semCache: false },
    );
    expect(coletor.baixados).toEqual(["https://x/quebrado.pdf", URL_PDF_1BIM_SOUTO]);
    expect(evidencia.url).toBe(URL_PDF_1BIM_SOUTO);
  }, 30_000);

  it("HTML no lugar do PDF ou 404 viram não verificado com o motivo, nunca ausência", async () => {
    const coletor = coletorComArquivos({
      "https://x/a.pdf": { bytes: new TextEncoder().encode("<html>erro</html>") },
    });
    const evidencia = await verificarAnexosDoPeriodo(
      coletor,
      { ...primeiroBimestre, pdfs: ["https://x/a.pdf", "https://x/b.pdf"] },
      URL_LISTAGEM_SOUTO,
      regras,
      { semCache: false },
    );
    expect(evidencia.resultado).toBe("nao_verificado");
    expect(evidencia.trecho).toContain("https://x/a.pdf: a resposta não é um PDF");
    expect(evidencia.trecho).toContain("https://x/b.pdf: retornou HTTP 404");
  });

  it("linha sem link de PDF não baixa nada", async () => {
    const coletor = coletorComArquivos({});
    const evidencia = await verificarAnexosDoPeriodo(
      coletor,
      { ...primeiroBimestre, pdfs: [] },
      URL_LISTAGEM_SOUTO,
      regras,
      { semCache: false },
    );
    expect(coletor.baixados).toEqual([]);
    expect(evidencia.resultado).toBe("nao_verificado");
  });
});

describe("listagem SAI (Aiquara): PDF só pelo botão Visualizar arquivo", () => {
  const URL_LISTAGEM_AIQUARA = "https://transparencia.aiquara.ba.gov.br/rreo";
  const htmlAiquara = readFileSync(join(PILOTOS, "aiquara/rreo.html"), "utf8");
  const documentos = extrairDocumentosPorPeriodo(htmlAiquara, URL_LISTAGEM_AIQUARA);
  const URL_SAI = "https://sai2.io.org.br/Handler.ashx?f=f&query=guid-teste.pdf";

  it("as linhas não têm href de PDF, mas carregam como capturar pelo clique", () => {
    expect(documentos.length).toBeGreaterThan(0);
    expect(documentos.every((d) => d.pdfs.length === 0 && d.captura)).toBe(true);
  });

  it("captura a URL pelo clique e baixa o PDF capturado", async () => {
    const alvo = escolherPeriodosParaAnexos(documentos)[0]!;
    const coletor = coletorComArquivos(
      { [URL_SAI]: { bytes: new TextEncoder().encode("<html>não é pdf</html>") } },
      URL_SAI,
    );
    const evidencia = await verificarAnexosDoPeriodo(coletor, alvo, URL_LISTAGEM_AIQUARA, regras, {
      semCache: false,
    });
    expect(coletor.cliques[0]?.celulas).toEqual({
      Período: `${alvo.periodo}º BIMESTRE`,
      Ano: String(alvo.ano),
    });
    expect(coletor.baixados).toEqual([URL_SAI]);
    expect(evidencia.resultado).toBe("nao_verificado");
    expect(evidencia.trecho).toContain("a resposta não é um PDF");
  });

  it("clique sem captura fica não verificado, com o motivo, sem baixar nada", async () => {
    const alvo = escolherPeriodosParaAnexos(documentos)[0]!;
    const coletor = coletorComArquivos({});
    const evidencia = await verificarAnexosDoPeriodo(coletor, alvo, URL_LISTAGEM_AIQUARA, regras, {
      semCache: false,
    });
    expect(coletor.baixados).toEqual([]);
    expect(evidencia).toMatchObject({ resultado: "nao_verificado", url: URL_LISTAGEM_AIQUARA });
    expect(evidencia.trecho).toContain("a linha não foi encontrada na listagem");
  });
});

describe("verificarAnexosDoPeriodo com OCR (PDF real de Piatã, 6º bim. 2025)", () => {
  const URL_PDF_PIATA =
    "https://sai2.io.org.br/Handler.ashx?f=f&query=f49782ab-06f4-4147-b7c9-2755e581f8d2.pdf";
  const pdfPiata = new Uint8Array(readFileSync(join(PILOTOS, "piata/rreo-6bim-2025.pdf")));
  const ocrPiata = (
    JSON.parse(readFileSync(join(PILOTOS, "piata/rreo-6bim-2025.ocr.json"), "utf8")) as {
      paginas: PaginaOcr[];
    }
  ).paginas;
  const sextoBimestre: DocumentoDoPeriodo = {
    periodo: 6,
    ano: 2025,
    trecho: "6º BIMESTRE 2025",
    pdfs: [URL_PDF_PIATA],
  };

  function leitorDaFixture(): LeitorOcr & { pedidas: number[] } {
    const pedidas: number[] = [];
    return {
      pedidas,
      async lerPaginas(_bytes, paginas) {
        pedidas.push(...paginas);
        return paginas.map((n) => ocrPiata.find((p) => p.pagina === n)!);
      },
      async encerrar() {},
    };
  }

  it("passa as páginas ilegíveis pelo OCR e confere os anexos no texto lido", async () => {
    const leitor = leitorDaFixture();
    const evidencia = await verificarAnexosDoPeriodo(
      coletorComArquivos({ [URL_PDF_PIATA]: { bytes: pdfPiata } }),
      sextoBimestre,
      "https://transparencia.piata.ba.gov.br/rreo",
      regras,
      { semCache: false },
      leitor,
    );
    expect(leitor.pedidas).toHaveLength(34);
    expect(leitor.pedidas).not.toContain(5);
    expect(evidencia).toMatchObject({ resultado: "nao_verificado", url: URL_PDF_PIATA });
    expect(evidencia.trecho).toContain("todos os anexos da lista de referência");
  }, 60_000);

  it("falha do OCR não derruba a verificação: fica não verificado, com o motivo", async () => {
    const quebrado: LeitorOcr = {
      async lerPaginas() {
        throw new Error("modelo indisponível");
      },
      async encerrar() {},
    };
    const evidencia = await verificarAnexosDoPeriodo(
      coletorComArquivos({ [URL_PDF_PIATA]: { bytes: pdfPiata } }),
      sextoBimestre,
      "https://transparencia.piata.ba.gov.br/rreo",
      regras,
      { semCache: false },
      quebrado,
    );
    expect(evidencia.resultado).toBe("nao_verificado");
    expect(evidencia.trecho).toContain("O OCR das páginas sem texto falhou (modelo indisponível)");
  }, 60_000);
});
