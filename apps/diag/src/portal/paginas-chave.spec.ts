import { describe, expect, it } from "vitest";
import { classificarPaginasChave, resolverPaginasChave } from "./paginas-chave.ts";

describe("classificarPaginasChave", () => {
  it("classifica cada categoria de pagina-chave pelo texto do link", () => {
    const links = [
      { href: "/receitas", texto: "Receitas" },
      { href: "/despesas", texto: "Despesas" },
      { href: "/rreo", texto: "RREO" },
      { href: "/rgf", texto: "Relatório de Gestão Fiscal" },
      { href: "/ldo", texto: "LDO" },
      { href: "/loa", texto: "LOA" },
      { href: "/ppa", texto: "Plano Plurianual" },
      { href: "/esic", texto: "e-SIC" },
      { href: "/ouvidoria", texto: "Ouvidoria" },
      { href: "/lgpd", texto: "LGPD" },
      { href: "/noticias", texto: "Notícias" },
    ];

    const chaves = classificarPaginasChave(links).map((p) => p.chave);

    expect(chaves).toEqual([
      "receitas",
      "despesas",
      "rreo",
      "rgf",
      "ldo",
      "loa",
      "ppa",
      "e_sic",
      "ouvidoria",
      "lgpd",
    ]);
  });

  it("classifica pelo href quando o texto do link nao ajuda (ex.: 'Clique aqui')", () => {
    const chaves = classificarPaginasChave([
      { href: "/transparencia/gestaofiscal.php?id=ldo", texto: "Clique aqui" },
    ]).map((p) => p.chave);

    expect(chaves).toEqual(["ldo"]);
  });

  it("nao reproduz falso positivo de 'despesa' em 'receita e despesas' classificando so uma vez por categoria por link", () => {
    const encontradas = classificarPaginasChave([
      { href: "/execucao", texto: "Receitas e Despesas" },
    ]);

    expect(encontradas.map((p) => p.chave).sort()).toEqual(["despesas", "receitas"]);
  });

  it("nao classifica como 'receitas' um link para a Receita Federal (achado real: Ibitiara)", () => {
    const encontradas = classificarPaginasChave([
      {
        href: "https://solucoes.receita.fazenda.gov.br/Servicos/certidaointernet/PF/Emitir",
        texto: "Emitir certidão",
      },
    ]);

    expect(encontradas).toEqual([]);
  });
});

describe("resolverPaginasChave", () => {
  it("agrupa por categoria e resolve para URL absoluta, sem duplicar", () => {
    const encontradas = classificarPaginasChave([
      { href: "/receitas", texto: "Receitas" },
      { href: "/receitas", texto: "Receitas (de novo no rodapé)" },
    ]);

    const mapa = resolverPaginasChave(encontradas, "https://www.piata.ba.gov.br/");

    expect(mapa.get("receitas")).toEqual(["https://www.piata.ba.gov.br/receitas"]);
  });

  it("retorna mapa vazio quando nenhuma pagina-chave foi encontrada", () => {
    const mapa = resolverPaginasChave([], "https://www.piata.ba.gov.br/");
    expect(mapa.size).toBe(0);
  });
});
