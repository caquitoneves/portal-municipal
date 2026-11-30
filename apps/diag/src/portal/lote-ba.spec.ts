import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Coletor, PaginaColetada } from "../rede/coletar.ts";
import { coletarAchados } from "./coletar-achados.ts";
import { contemExercicioVigente } from "./exercicio-vigente.ts";
import { verificarSite } from "./verificacoes.ts";
import type { LinkEncontrado } from "./html.ts";
import {
  classificarPaginasChave,
  padroesDaCategoria,
  resolverPaginasChave,
} from "./paginas-chave.ts";
import { extrairPeriodos, verificarAtualidade } from "./rreo-rgf.ts";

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
