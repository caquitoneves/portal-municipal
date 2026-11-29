import { describe, expect, it } from "vitest";
import { encontrarLinksTransparencia } from "./menu-transparencia.ts";

const URL_BASE = "https://www.piata.ba.gov.br/";

describe("encontrarLinksTransparencia", () => {
  it("acha link pelo texto, mesmo com acento diferente do href", () => {
    const links = [
      { href: "/transparencia", texto: "Transparência" },
      { href: "/noticias", texto: "Notícias" },
    ];

    expect(encontrarLinksTransparencia(links, URL_BASE)).toEqual([
      "https://www.piata.ba.gov.br/transparencia",
    ]);
  });

  it("acha link pelo href quando o texto nao menciona transparencia", () => {
    const links = [{ href: "/portal-transparencia/receitas", texto: "Receitas" }];

    expect(encontrarLinksTransparencia(links, URL_BASE)).toEqual([
      "https://www.piata.ba.gov.br/portal-transparencia/receitas",
    ]);
  });

  it("remove duplicados apos resolver para URL absoluta", () => {
    const links = [
      { href: "/transparencia", texto: "Transparência" },
      { href: "https://www.piata.ba.gov.br/transparencia", texto: "Portal da Transparência" },
    ];

    expect(encontrarLinksTransparencia(links, URL_BASE)).toHaveLength(1);
  });

  it("retorna lista vazia quando nao ha link de transparencia", () => {
    const links = [{ href: "/noticias", texto: "Notícias" }];

    expect(encontrarLinksTransparencia(links, URL_BASE)).toEqual([]);
  });
});
