import { describe, expect, it } from "vitest";
import {
  verificarLinksMenu,
  verificarPaginasChave,
  verificarPlataforma,
  verificarSite,
  type StatusLink,
} from "./verificacoes.ts";
import type { RegraPlataforma } from "./plataformas.ts";
import type { ChavePaginaChave } from "./paginas-chave.ts";

const COLETADO_EM = "2026-11-29";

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
  const regras: RegraPlataforma[] = [{ chave: "sai", nome: "SAI", sinais: ["sai2.io.org.br"] }];

  it("atende quando identifica a plataforma", () => {
    const resultado = verificarPlataforma(
      ["sai2.io.org.br"],
      "<html></html>",
      regras,
      "https://www.piata.ba.gov.br",
      COLETADO_EM,
    );

    expect(resultado.resultado).toBe("atende");
    expect(resultado.trecho).toBe("SAI");
  });

  it("nao_verificado quando nenhum sinal bate (nunca chuta)", () => {
    const resultado = verificarPlataforma(
      [],
      "<html></html>",
      regras,
      "https://www.piata.ba.gov.br",
      COLETADO_EM,
    );

    expect(resultado.resultado).toBe("nao_verificado");
  });
});

describe("verificarLinksMenu", () => {
  it("atende quando nenhum link do menu tem erro", () => {
    const links: StatusLink[] = [
      { url: "https://x/a", statusHttp: 200 },
      { url: "https://x/b", statusHttp: 200 },
    ];

    expect(verificarLinksMenu(links, "https://www.piata.ba.gov.br", COLETADO_EM).resultado).toBe(
      "atende",
    );
  });

  it("parcial quando so parte dos links tem erro", () => {
    const links: StatusLink[] = [
      { url: "https://x/a", statusHttp: 200 },
      { url: "https://x/b", statusHttp: 404 },
    ];

    expect(verificarLinksMenu(links, "https://www.piata.ba.gov.br", COLETADO_EM).resultado).toBe(
      "parcial",
    );
  });

  it("nao_atende quando todos os links tem erro", () => {
    const links: StatusLink[] = [
      { url: "https://x/a", statusHttp: 500 },
      { url: "https://x/b", statusHttp: null },
    ];

    expect(verificarLinksMenu(links, "https://www.piata.ba.gov.br", COLETADO_EM).resultado).toBe(
      "nao_atende",
    );
  });

  it("nao_verificado quando nenhum link de transparencia foi encontrado", () => {
    expect(verificarLinksMenu([], "https://www.piata.ba.gov.br", COLETADO_EM).resultado).toBe(
      "nao_verificado",
    );
  });
});

describe("verificarPaginasChave", () => {
  it("atende para categorias com link encontrado, nao_verificado para as demais", () => {
    const porCategoria = new Map<ChavePaginaChave, string[]>([
      ["receitas", ["https://www.piata.ba.gov.br/receitas"]],
    ]);

    const evidencias = verificarPaginasChave(
      porCategoria,
      "https://www.piata.ba.gov.br",
      COLETADO_EM,
    );

    const receitas = evidencias.find((e) => e.item === "pagina:receitas");
    const ldo = evidencias.find((e) => e.item === "pagina:ldo");

    expect(receitas?.resultado).toBe("atende");
    expect(ldo?.resultado).toBe("nao_verificado");
  });

  it("nunca marca nao_atende so por falta de link na pagina inicial", () => {
    const evidencias = verificarPaginasChave(new Map(), "https://www.piata.ba.gov.br", COLETADO_EM);

    expect(evidencias.every((e) => e.resultado !== "nao_atende")).toBe(true);
  });
});
