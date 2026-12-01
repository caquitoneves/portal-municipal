import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appearanceStyle } from "../appearance.ts";
import { aparenciaPadrao } from "@portal/contracts";
import { Acessibilidade } from "./acessibilidade.tsx";
import { Interna } from "./interna.tsx";

/**
 * Critério 13 (Acessibilidade) da Cartilha PNTP 2026, pp. 175–180. Nenhum dos
 * itens exige barra de acessibilidade visível no topo (conferido em 30/11/2026):
 * 13.1 pede o símbolo em destaque; 13.2, o caminho de páginas; 13.3, alto
 * contraste; 13.4, redimensionamento de texto; 13.5 (recomendado), mapa do site.
 */
describe("PNTP 2026, critério 13 (Cartilha pp. 175–180)", () => {
  const painel = renderToStaticMarkup(createElement(Acessibilidade));

  it("13.3 (p. 178): alto contraste vence as cores da prefeitura postas em estilo inline", () => {
    // As cores do órgão vão no style do .portal; só !important no próprio .portal as sobrescreve.
    const css = readFileSync(new URL("../app/portal.css", import.meta.url), "utf8");
    const bloco = /:root\[data-contraste="alto"\] \.portal \{([^}]*)\}/.exec(css)?.[1] ?? "";
    for (const variavel of Object.keys(appearanceStyle(aparenciaPadrao())))
      expect(bloco, variavel).toMatch(new RegExp(variavel + ":[^;]*!important"));
  });

  it("atalho 3 foca o campo local quando ele está disponível", () => {
    expect(painel).toContain(`getElementById("busca")`);
    expect(painel).toContain(`querySelector('[accesskey="3"]')`);
    expect(painel).toContain(`atalho.addEventListener("click"`);
    expect(painel).toContain(`busca.focus()`);
    expect(painel).not.toContain(`atalho.setAttribute("href"`);
  });

  it("13.1 (p. 176): símbolo de acessibilidade num botão sempre visível, com nome acessível", () => {
    expect(painel).toMatch(/<button[^>]*class="botao-acessibilidade"/);
    expect(painel).toContain('<span class="sr-only">Acessibilidade</span>');
    expect(painel).toMatch(/<svg[^>]*aria-hidden="true"/);
  });

  it("13.2 (p. 177): página interna mostra o caminho percorrido", () => {
    const html = renderToStaticMarkup(
      createElement(Interna, {
        titulo: "Matrículas 2027",
        trilha: [{ href: "/noticias", rotulo: "Notícias" }],
        children: createElement("p", null, "Texto"),
      }),
    );
    expect(html).toContain('aria-label="Caminho da página"');
    expect(html).toMatch(/<a href="\/">Início<\/a>.*<a href="\/noticias">Notícias<\/a>/s);
    expect(html).toContain('<span aria-current="page">Matrículas 2027</span>');
  });

  it("13.3 (p. 178): opção de alto contraste", () => {
    expect(painel).toMatch(/data-contraste="true" aria-pressed="false"[^>]*>.*Alto contraste/s);
  });

  it("13.4 (p. 179): aumentar, diminuir e restaurar o tamanho do texto", () => {
    for (const rotulo of ["Diminuir texto", "Tamanho padrão do texto", "Aumentar texto"])
      expect(painel).toContain(`aria-label="${rotulo}"`);
  });

  it("Libras: o painel tem o botão Abrir VLibras, que aciona o widget oficial", () => {
    expect(painel).toMatch(/data-vlibras="true".*Abrir VLibras/s);
    expect(painel).toContain("VLibrasWidget");
  });

  it("Libras: depois de abrir, o foco vai para o primeiro controle da janela do VLibras", () => {
    // O widget fica num shadow DOM aberto; o primeiro controle é o botão "Menu de opções".
    expect(painel).toContain('noVLibras("#header-menu-button")');
    expect(painel).toMatch(/t\.click\(\);focarJanela\(\)/);
  });
});
