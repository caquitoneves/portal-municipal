import { describe, expect, it } from "vitest";
import type { Coletor, PaginaColetada } from "../rede/coletar.ts";
import type { CandidatoPaginaChave } from "./paginas-chave.ts";
import { candidatoEstaQuebrado, visitarCandidatos } from "./visitar-candidatos.ts";

const COLETADO_EM = "2026-11-29T00:00:00.000Z";

interface PaginaFalsa {
  statusHttp: number | null;
  html?: string;
  urlFinal?: string;
}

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
        conteudoEstavel: true,
        dominiosRequisicoes: [],
        coletadoEm: COLETADO_EM,
      };
    },
    async verificarStatusLinks(urls: string[]) {
      return urls.map((url) => ({
        url,
        tipo: "respondeu" as const,
        statusHttp: 200,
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

function candidato(url: string): CandidatoPaginaChave {
  return { url, texto: "Receitas", origemMatch: "texto", paginaOrigem: "https://x/" };
}

describe("candidatoEstaQuebrado", () => {
  it("HTTP 200 normal nao e quebrado", () => {
    expect(
      candidatoEstaQuebrado({
        url: "https://x/a",
        urlSolicitada: "https://x/a",
        statusHttp: 200,
        tempoRespostaMs: 0,
        html: "<title>Receitas</title>",
        conteudoEstavel: true,
        dominiosRequisicoes: [],
        coletadoEm: COLETADO_EM,
      }).quebrado,
    ).toBe(false);
  });

  it("HTTP 404 e quebrado", () => {
    expect(
      candidatoEstaQuebrado({
        url: "https://x/a",
        urlSolicitada: "https://x/a",
        statusHttp: 404,
        tempoRespostaMs: 0,
        html: "",
        conteudoEstavel: true,
        dominiosRequisicoes: [],
        coletadoEm: COLETADO_EM,
      }).quebrado,
    ).toBe(true);
  });

  it("404 suave (HTTP 200, SPA roteia para pagina de erro) e quebrado", () => {
    expect(
      candidatoEstaQuebrado({
        url: "https://x/erro/404",
        urlSolicitada: "https://x/receitas",
        statusHttp: 200,
        tempoRespostaMs: 0,
        html: "<title>Erro 404</title>",
        conteudoEstavel: true,
        dominiosRequisicoes: [],
        coletadoEm: COLETADO_EM,
      }).quebrado,
    ).toBe(true);
  });
});

describe("visitarCandidatos (teste de regressao: primeiro candidato invalido, segundo valido)", () => {
  it("inverter a ordem de um candidato 404 e um valido preserva a mesma conclusao", async () => {
    const coletor = coletorFalso({
      "https://x/receitas-velho": { statusHttp: 404 },
      "https://x/receitas-novo": { statusHttp: 200, html: "<title>Receitas</title>" },
    });

    const ordemA = [candidato("https://x/receitas-velho"), candidato("https://x/receitas-novo")];
    const ordemB = [candidato("https://x/receitas-novo"), candidato("https://x/receitas-velho")];

    const resultadoA = await visitarCandidatos(coletor, ordemA, { semCache: true });
    const resultadoB = await visitarCandidatos(coletor, ordemB, { semCache: true });

    expect(resultadoA.valido?.candidato.url).toBe("https://x/receitas-novo");
    expect(resultadoB.valido?.candidato.url).toBe("https://x/receitas-novo");
  });

  it("pula um 404 e usa o proximo candidato valido, nas duas ordens possiveis", async () => {
    const coletor = coletorFalso({
      "https://x/receitas-velho": { statusHttp: 404 },
      "https://x/receitas-novo": { statusHttp: 200, html: "<title>Receitas</title>" },
    });

    const ordemA = [candidato("https://x/receitas-velho"), candidato("https://x/receitas-novo")];
    const resultadoA = await visitarCandidatos(coletor, ordemA, { semCache: true });

    expect(resultadoA.valido?.candidato.url).toBe("https://x/receitas-novo");
    expect(resultadoA.quebrados).toHaveLength(1);
    expect(resultadoA.quebrados[0]?.candidato.url).toBe("https://x/receitas-velho");
  });

  it("acha o candidato valido direto quando ele e o primeiro, sem precisar olhar o segundo", async () => {
    const coletor = coletorFalso({
      "https://x/receitas-novo": { statusHttp: 200, html: "<title>Receitas</title>" },
      "https://x/receitas-velho": { statusHttp: 404 },
    });

    const resultado = await visitarCandidatos(
      coletor,
      [candidato("https://x/receitas-novo"), candidato("https://x/receitas-velho")],
      { semCache: true },
    );

    expect(resultado.valido?.candidato.url).toBe("https://x/receitas-novo");
    expect(resultado.quebrados).toHaveLength(0);
  });

  it("nao acha nenhum valido quando todos os candidatos estao quebrados", async () => {
    const coletor = coletorFalso({
      "https://x/a": { statusHttp: 404 },
      "https://x/b": { statusHttp: 500 },
    });

    const resultado = await visitarCandidatos(
      coletor,
      [candidato("https://x/a"), candidato("https://x/b")],
      { semCache: true },
    );

    expect(resultado.valido).toBeNull();
    expect(resultado.quebrados).toHaveLength(2);
  });

  it("retorna tudo vazio quando nao ha candidato", async () => {
    const resultado = await visitarCandidatos(coletorFalso({}), [], { semCache: true });
    expect(resultado).toEqual({ valido: null, quebrados: [] });
  });
});
