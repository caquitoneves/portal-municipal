import { describe, expect, it } from "vitest";
import type { Coletor, PaginaColetada } from "../rede/coletar.ts";
import type { StatusLink } from "./verificacoes.ts";
import { coletarAchados, verificarInstrumentoVigente } from "./coletar-achados.ts";
import type { CandidatoPaginaChave } from "./paginas-chave.ts";

const COLETADO_EM = "2026-11-29T00:00:00.000Z";

interface PaginaFalsa {
  statusHttp: number | null;
  html?: string;
  urlFinal?: string;
  conteudoEstavel?: boolean;
}

/**
 * Coletor falso (sem Playwright, sem rede): devolve as paginas definidas em
 * `paginas`, chaveadas por URL. Usado so para testar a logica de
 * `verificarInstrumentoVigente` (qual candidato ganha, em que ordem), nao o
 * `rede/coletar.ts` de verdade (esse continua sem teste automatizado, por
 * depender de browser e rede real).
 */
function coletorFalso(paginas: Record<string, PaginaFalsa>): Coletor {
  return {
    async visitarPagina(url: string): Promise<PaginaColetada> {
      const pagina = paginas[url];
      return {
        url: pagina?.urlFinal ?? url,
        urlSolicitada: url,
        statusHttp: pagina?.statusHttp ?? null,
        tempoRespostaMs: 0,
        html: pagina?.html ?? "",
        conteudoEstavel: pagina?.conteudoEstavel ?? true,
        dominiosRequisicoes: [],
        coletadoEm: COLETADO_EM,
      };
    },
    async verificarStatusLinks(urls: string[]): Promise<StatusLink[]> {
      return urls.map((url) => ({
        url,
        tipo: "respondeu",
        statusHttp: paginas[url]?.statusHttp ?? 200,
        urlFinal: url,
        coletadoEm: COLETADO_EM,
      }));
    },
    async baixarArquivo(url: string) {
      return {
        url,
        urlFinal: url,
        statusHttp: null,
        contentType: null,
        bytes: null,
        motivo: "sem resposta na coleta",
        coletadoEm: COLETADO_EM,
      };
    },
    async capturarUrlAoClicar() {
      return { url: null, motivo: "sem captura no teste", coletadoEm: COLETADO_EM };
    },
    async capturarTela() {
      return { ok: false, motivo: "sem captura no teste" };
    },
    async encerrar() {},
  };
}

function candidato(
  url: string,
  sobrescrever: Partial<CandidatoPaginaChave> = {},
): CandidatoPaginaChave {
  return { url, texto: "LDO", origemMatch: "texto", paginaOrigem: "https://x/", ...sobrescrever };
}

const PADRAO_LDO_ATUAL =
  "<table><tr><td>LDO - Lei de Diretrizes Orçamentárias - 2026</td></tr></table>";

describe("verificarInstrumentoVigente (teste de regressao: ordem dos candidatos nao pode mudar a conclusao)", () => {
  it("acha o exercicio vigente no primeiro candidato, sem precisar do segundo", () => {
    const coletor = coletorFalso({
      "https://x/ldo-novo": { statusHttp: 200, html: PADRAO_LDO_ATUAL },
      "https://x/ldo-velho-404": { statusHttp: 404 },
    });

    const candidatos = [candidato("https://x/ldo-novo"), candidato("https://x/ldo-velho-404")];

    return verificarInstrumentoVigente(coletor, "ldo", candidatos, { semCache: true }).then(
      (evidencias) => {
        expect(evidencias[0]).toMatchObject({ item: "ldo:exercicio_vigente", resultado: "atende" });
      },
    );
  });

  it(
    "produz a MESMA conclusao (documento localizado) trocando a ordem: primeiro o link quebrado, " +
      "depois o vigente -- a ordem de descoberta no HTML nao decide mais o resultado",
    async () => {
      const coletor = coletorFalso({
        "https://x/ldo-novo": { statusHttp: 200, html: PADRAO_LDO_ATUAL },
        "https://x/ldo-velho-404": { statusHttp: 404 },
      });

      const ordemA = [candidato("https://x/ldo-velho-404"), candidato("https://x/ldo-novo")];
      const ordemB = [candidato("https://x/ldo-novo"), candidato("https://x/ldo-velho-404")];

      const resultadoA = await verificarInstrumentoVigente(coletor, "ldo", ordemA, {
        semCache: true,
      });
      const resultadoB = await verificarInstrumentoVigente(coletor, "ldo", ordemB, {
        semCache: true,
      });

      const principalA = resultadoA.find((e) => e.item === "ldo:exercicio_vigente");
      const principalB = resultadoB.find((e) => e.item === "ldo:exercicio_vigente");

      expect(principalA?.resultado).toBe("atende");
      expect(principalB?.resultado).toBe("atende");
      expect(principalA?.url).toBe(principalB?.url);

      // na ordem A, o quebrado vem antes do vigente, entao e visitado e
      // registrado como achado separado. Na ordem B, o vigente ja resolve
      // tudo no primeiro candidato -- o quebrado nem chega a ser visitado,
      // o que e correto (nao ha por que reportar um link que nao precisou
      // ser checado). O que importa, e nao muda, e a conclusao principal.
      expect(
        resultadoA.some((e) => e.url === "https://x/ldo-velho-404" && e.resultado === "parcial"),
      ).toBe(true);
    },
  );

  it("nao_atende quando todos os candidatos foram lidos mas nenhum mostra o exercicio vigente", async () => {
    const coletor = coletorFalso({
      "https://x/ldo-antigo": {
        statusHttp: 200,
        html: "<table><tr><td>LDO - 2024</td></tr></table>",
        conteudoEstavel: true,
      },
    });

    const evidencias = await verificarInstrumentoVigente(
      coletor,
      "ldo",
      [candidato("https://x/ldo-antigo")],
      { semCache: true },
    );

    expect(
      evidencias.find(
        (e) => e.item === "ldo:exercicio_vigente" && e.trecho.includes("não localizado"),
      ),
    ).toMatchObject({
      item: "ldo:exercicio_vigente",
      resultado: "nao_atende",
    });
  });

  it("nao_verificado quando nenhum candidato pode ser lido (todos quebrados ou falha de coleta)", async () => {
    const coletor = coletorFalso({
      "https://x/ldo-404": { statusHttp: 404 },
    });

    const evidencias = await verificarInstrumentoVigente(
      coletor,
      "ldo",
      [candidato("https://x/ldo-404")],
      { semCache: true },
    );

    expect(evidencias[0]).toMatchObject({
      item: "ldo:exercicio_vigente",
      resultado: "nao_verificado",
    });
  });

  it("retorna lista vazia quando nao ha candidato nenhum", async () => {
    const coletor = coletorFalso({});
    const evidencias = await verificarInstrumentoVigente(coletor, "ldo", [], { semCache: true });
    expect(evidencias).toEqual([]);
  });

  it(
    "teste de regressao (achado real: Ibitiara/SAI) -- um 404 suave (HTTP 200, mas a SPA " +
      "roteia para /erro/404) conta como link quebrado, nao como 'documento nao encontrado'",
    async () => {
      const coletor = coletorFalso({
        "https://x/ldo": {
          statusHttp: 200,
          urlFinal: "https://x/erro/404",
          html: "<title>Erro 404</title>",
        },
      });

      const evidencias = await verificarInstrumentoVigente(
        coletor,
        "ldo",
        [candidato("https://x/ldo")],
        { semCache: true },
      );

      // nao_verificado (link quebrado, nenhum candidato de fato lido) --
      // nunca nao_atende, que afirmaria ter conferido o conteudo e achado
      // o documento ausente quando na verdade so vimos uma pagina de erro.
      expect(evidencias[0]).toMatchObject({
        item: "ldo:exercicio_vigente",
        resultado: "nao_verificado",
      });
      expect(
        evidencias.some((e) => e.url === "https://x/ldo" && e.trecho.includes("erro 404")),
      ).toBe(true);
      const atalho = evidencias.find((e) => e.item === "pagina:ldo");
      expect(atalho).toMatchObject({ resultado: "parcial" });
      expect(atalho?.trecho).toContain("link quebrado em https://x/");
      expect(atalho?.atalhos?.[0]).toMatchObject({
        categoria: "ldo",
        rotulo: "LDO",
        origem: "https://x/",
        destino: "https://x/ldo",
        destinoFinal: "https://x/erro/404",
      });
    },
  );
});

describe("coletarAchados sem homepage disponível", () => {
  it("não conclui ausência de links quando a página inicial não respondeu", async () => {
    const coleta = await coletarAchados(
      "https://www.exemplo.ba.gov.br/",
      { semCache: false },
      async () => coletorFalso({}),
    );

    expect(coleta.evidencias.find((e) => e.item === "site")?.resultado).toBe("nao_verificado");
    expect(
      coleta.evidencias
        .filter((e) => e.item.startsWith("pagina:"))
        .every(
          (e) => e.resultado === "nao_verificado" && e.trecho.includes("portal não respondeu"),
        ),
    ).toBe(true);
    expect(coleta.motivoColetaIncompleta).toBe("O portal não respondeu");
    expect(coleta.evidencias.some((e) => e.trecho.includes("Nenhum link foi encontrado"))).toBe(
      false,
    );
  });
});

describe("coletarAchados com tempo máximo por cidade", () => {
  // Pedido do fundador (29/11/2026): no máximo 10 minutos por cidade; se
  // estourar, a cidade fica "não verificada" em vez de travar o lote. Achado
  // real: a primeira coleta de Piatã (com OCR de dois RREOs) passou de 10 min.
  it("ao estourar o tempo, fecha o navegador e falha com o motivo", async () => {
    let encerrado = false;
    let liberar: (() => void) | null = null;
    const coletorPresso = {
      // Página que nunca termina de carregar, até o navegador ser fechado.
      visitarPagina: () =>
        new Promise<PaginaColetada>((_, rejeitar) => {
          liberar = () => rejeitar(new Error("Target page, context or browser has been closed"));
        }),
      encerrar: async () => {
        encerrado = true;
        liberar?.();
      },
    } as unknown as Coletor;

    await expect(
      coletarAchados(
        "https://www.exemplo.ba.gov.br/",
        { semCache: false, sinal: AbortSignal.timeout(50), limiteDescricao: "10 minutos" },
        async () => coletorPresso,
      ),
    ).rejects.toThrow("tempo máximo de 10 minutos por cidade esgotado");
    expect(encerrado).toBe(true);
  }, 5_000);
});
