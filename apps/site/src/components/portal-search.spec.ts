import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PortalSearch } from "./portal-search.tsx";

describe("busca do portal", () => {
  it("pede o serviço no campo e liga o texto de ajuda ao campo", () => {
    const html = renderToStaticMarkup(createElement(PortalSearch, { dica: "busca-dica" }));
    expect(html).toContain('placeholder="Digite o serviço desejado"');
    expect(html).toContain('aria-describedby="busca-dica"');
    expect(html).toMatch(/<label class="sr-only" for="busca">/);
  });

  it("sem texto de ajuda, não aponta para um id inexistente", () => {
    expect(renderToStaticMarkup(createElement(PortalSearch))).not.toContain("aria-describedby");
  });
});
