import { describe, expect, it } from "vitest";
import { encontrarLinksAuxiliares, encontrarLinksTransparencia } from "./menu-transparencia.ts";

const URL_BASE = "https://www.piata.ba.gov.br/";

describe("encontrarLinksTransparencia", () => {
  it("acha link pelo texto, mesmo com acento diferente do href, preservando o rotulo", () => {
    const links = [
      { href: "/transparencia", texto: "Transparência" },
      { href: "/noticias", texto: "Notícias" },
    ];

    expect(encontrarLinksTransparencia(links, URL_BASE)).toEqual([
      { url: "https://www.piata.ba.gov.br/transparencia", texto: "Transparência" },
    ]);
  });

  it("acha link pelo href quando o texto nao menciona transparencia", () => {
    const links = [{ href: "/portal-transparencia/receitas", texto: "Receitas" }];

    expect(encontrarLinksTransparencia(links, URL_BASE)).toEqual([
      { url: "https://www.piata.ba.gov.br/portal-transparencia/receitas", texto: "Receitas" },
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

describe("encontrarLinksAuxiliares", () => {
  it(
    "acha o Mapa do Site e Leis Municipais pelo rotulo do link (achado real: " +
      "Ibitiara lista LDO/LOA/PPA em Leis Municipais)",
    () => {
      const links = [
        { href: "/mapa-do-site", texto: "Mapa do Site" },
        { href: "/portal-da-transparencia/publicacoes/leis-municipais", texto: "Leis Municipais" },
        { href: "/noticias", texto: "Notícias" },
      ];

      const auxiliares = encontrarLinksAuxiliares(links, URL_BASE);

      expect(auxiliares.map((a) => a.url)).toEqual([
        "https://www.piata.ba.gov.br/mapa-do-site",
        "https://www.piata.ba.gov.br/portal-da-transparencia/publicacoes/leis-municipais",
      ]);
    },
  );

  it("retorna lista vazia quando nao ha link de mapa do site nem leis municipais", () => {
    const links = [{ href: "/noticias", texto: "Notícias" }];
    expect(encontrarLinksAuxiliares(links, URL_BASE)).toEqual([]);
  });
});
