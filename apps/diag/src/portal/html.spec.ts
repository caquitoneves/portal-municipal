import { describe, expect, it } from "vitest";
import { extrairLinks, resolverUrl } from "./html.ts";

describe("extrairLinks", () => {
  it("extrai href e texto de links simples", () => {
    const html = '<nav><a href="/transparencia">Transparência</a></nav>';

    expect(extrairLinks(html)).toEqual([{ href: "/transparencia", texto: "Transparência" }]);
  });

  it("limpa tags internas e espacos do texto do link", () => {
    const html = '<a href="/receitas"><span>Receitas</span>  e <b>Despesas</b></a>';

    expect(extrairLinks(html)).toEqual([{ href: "/receitas", texto: "Receitas e Despesas" }]);
  });

  it("ignora ancoras sem href, com javascript: ou so com #", () => {
    const html = `
      <a>sem href</a>
      <a href="#">ancora vazia</a>
      <a href="javascript:void(0)">menu</a>
      <a href="/ouvidoria">Ouvidoria</a>
    `;

    expect(extrairLinks(html)).toEqual([{ href: "/ouvidoria", texto: "Ouvidoria" }]);
  });
});

describe("resolverUrl", () => {
  it("resolve um caminho relativo contra a URL base", () => {
    expect(resolverUrl("/transparencia/receitas", "https://www.piata.ba.gov.br/inicio")).toBe(
      "https://www.piata.ba.gov.br/transparencia/receitas",
    );
  });

  it("mantem uma URL absoluta como esta", () => {
    expect(resolverUrl("https://outro.gov.br/x", "https://www.piata.ba.gov.br")).toBe(
      "https://outro.gov.br/x",
    );
  });

  it("retorna null quando a URL base nao e absoluta", () => {
    expect(resolverUrl("/transparencia", "nao-e-uma-url-base")).toBeNull();
  });
});
