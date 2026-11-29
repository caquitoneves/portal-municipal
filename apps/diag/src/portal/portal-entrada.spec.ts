import { describe, expect, it } from "vitest";
import { candidatosEntradaPortal } from "./portal-entrada.ts";

describe("candidatosEntradaPortal", () => {
  it(
    "descarta fornecedores externos (ex.: Receitas na Fator Sistemas) e fica so com paginas " +
      "do mesmo orgao (achado real: Aiquara)",
    () => {
      const links = [
        "https://transparencia.fatorsistemas.com.br/dados/receita.php?id=pm_aiquara",
        "https://radardatransparencia.atricon.org.br/",
        "https://transparencia.aiquara.ba.gov.br/transparencia-operacional",
      ];

      const candidatos = candidatosEntradaPortal(
        links,
        "https://transparencia.aiquara.ba.gov.br/homepage",
      );

      expect(candidatos).toEqual([
        "https://transparencia.aiquara.ba.gov.br/transparencia-operacional",
      ]);
    },
  );

  it("identifica o subdominio de transparencia do mesmo municipio a partir do site principal", () => {
    const links = [
      "https://transparencia.piata.ba.gov.br/",
      "https://www.facebook.com/prefeiturapiata",
    ];

    const candidatos = candidatosEntradaPortal(links, "https://www.piata.ba.gov.br/");

    expect(candidatos).toEqual(["https://transparencia.piata.ba.gov.br/"]);
  });

  it("nunca retorna a propria URL atual como candidata", () => {
    const links = ["https://www.piata.ba.gov.br/"];
    expect(candidatosEntradaPortal(links, "https://www.piata.ba.gov.br/")).toEqual([]);
  });

  it("retorna lista vazia quando nenhum link e do mesmo orgao", () => {
    const links = ["https://transparencia.fatorsistemas.com.br/dados/receita.php"];
    expect(candidatosEntradaPortal(links, "https://www.piata.ba.gov.br/")).toEqual([]);
  });

  it("remove duplicados", () => {
    const links = [
      "https://transparencia.piata.ba.gov.br/",
      "https://transparencia.piata.ba.gov.br/",
    ];
    expect(candidatosEntradaPortal(links, "https://www.piata.ba.gov.br/")).toEqual([
      "https://transparencia.piata.ba.gov.br/",
    ]);
  });
});
