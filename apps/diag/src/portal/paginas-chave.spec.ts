import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { extrairLinks } from "./html.ts";
import { classificarPaginasChave, resolverPaginasChave } from "./paginas-chave.ts";

const ORIGEM = "https://www.piata.ba.gov.br/";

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

    const chaves = classificarPaginasChave(links, ORIGEM).map((p) => p.chave);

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

  it("classifica pelo href quando o texto do link nao ajuda (ex.: 'Clique aqui'), marcando a origem do match", () => {
    const encontradas = classificarPaginasChave(
      [{ href: "/transparencia/gestaofiscal.php?id=ldo", texto: "Clique aqui" }],
      ORIGEM,
    );

    expect(encontradas).toEqual([expect.objectContaining({ chave: "ldo", origemMatch: "href" })]);
  });

  it("marca origemMatch 'texto' quando o texto explicito do link ja identifica a categoria", () => {
    const encontradas = classificarPaginasChave(
      [{ href: "/pagina?id=42", texto: "Lei de Diretrizes Orçamentárias" }],
      ORIGEM,
    );

    expect(encontradas).toEqual([expect.objectContaining({ chave: "ldo", origemMatch: "texto" })]);
  });

  it("nao reproduz falso positivo de 'despesa' em 'receita e despesas' classificando so uma vez por categoria por link", () => {
    const encontradas = classificarPaginasChave(
      [{ href: "/execucao", texto: "Receitas e Despesas" }],
      ORIGEM,
    );

    expect(encontradas.map((p) => p.chave).sort()).toEqual(["despesas", "receitas"]);
  });

  it("nao classifica como 'receitas' um link para a Receita Federal (achado real: Ibitiara)", () => {
    const encontradas = classificarPaginasChave(
      [
        {
          href: "https://solucoes.receita.fazenda.gov.br/Servicos/certidaointernet/PF/Emitir",
          texto: "Emitir certidão",
        },
      ],
      ORIGEM,
    );

    expect(encontradas).toEqual([]);
  });
});

describe("resolverPaginasChave", () => {
  it("agrupa por categoria e resolve para URL absoluta, sem duplicar", () => {
    const encontradas = classificarPaginasChave(
      [
        { href: "/receitas", texto: "Receitas" },
        { href: "/receitas", texto: "Receitas (de novo no rodapé)" },
      ],
      ORIGEM,
    );

    const mapa = resolverPaginasChave(encontradas);

    expect(mapa.get("receitas")?.map((c) => c.url)).toEqual([
      "https://www.piata.ba.gov.br/receitas",
    ]);
  });

  it("retorna mapa vazio quando nenhuma pagina-chave foi encontrada", () => {
    const mapa = resolverPaginasChave([]);
    expect(mapa.size).toBe(0);
  });

  it("poe candidatos com match no texto antes dos que so bateram no href, independente da ordem de descoberta", () => {
    const encontradas = classificarPaginasChave(
      [
        { href: "/gestaofiscal.php?id=ldo", texto: "Clique aqui" },
        { href: "/documentos/ldo-2026.html", texto: "Lei de Diretrizes Orçamentárias" },
      ],
      ORIGEM,
    );

    const candidatos = resolverPaginasChave(encontradas).get("ldo");

    expect(candidatos?.map((c) => c.origemMatch)).toEqual(["texto", "href"]);
    expect(candidatos?.[0]?.url).toBe("https://www.piata.ba.gov.br/documentos/ldo-2026.html");
  });

  it("resolve cada candidato contra a pagina onde ele foi encontrado, nao uma URL base unica", () => {
    const encontradas = [
      ...classificarPaginasChave(
        [{ href: "/ldo-home", texto: "LDO" }],
        "https://www.piata.ba.gov.br/",
      ),
      ...classificarPaginasChave(
        [{ href: "/ldo-portal", texto: "LDO" }],
        "https://transparencia.piata.ba.gov.br/",
      ),
    ];

    const candidatos = resolverPaginasChave(encontradas).get("ldo");

    expect(candidatos?.map((c) => c.url).sort()).toEqual([
      "https://transparencia.piata.ba.gov.br/ldo-portal",
      "https://www.piata.ba.gov.br/ldo-home",
    ]);
  });
});

describe("categoria certa (fixture real de Ibitiara)", () => {
  // Erro real (29/11/2026): "Renúncia de Receitas" foi aceita como a página
  // de receitas do município. Renúncia é o critério 16 da Cartilha PNTP
  // 2026 (p. 196); receitas com previsão e realização é o 3.1 (p. 65-66).
  it("renúncia de receita não é candidata a receitas", () => {
    const html = readFileSync(
      join(import.meta.dirname, "../../test/fixtures/pilotos/ibitiara/mapa-do-site.html"),
      "utf8",
    );
    const candidatos = resolverPaginasChave(
      classificarPaginasChave(extrairLinks(html), "https://www.ibitiara.ba.gov.br/"),
    );

    const receitas = candidatos.get("receitas") ?? [];
    expect(receitas.some((c) => /ren[uú]ncia/i.test(`${c.texto} ${c.url}`))).toBe(false);
  });
});
