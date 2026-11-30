import type { LinkEncontrado } from "./html.ts";
import { resolverUrl } from "./html.ts";

export const CATEGORIAS_PAGINA_CHAVE = [
  // Renúncia de receita é o critério 16 (Cartilha PNTP 2026, p. 196), e
  // transferências/convênios são o 5.1 (p. 86), não o 3.1 (receitas com
  // previsão e realização, p. 65-66). Achados reais: Ibitiara (renúncia) e
  // Macajuba ("Transferências... convênios" em /receitas-transferencia).
  {
    chave: "receitas",
    padroes: [/receita/i],
    excluir: [/ren[uú]ncia/i, /transfer[êe]ncia/i, /conv[êe]nio/i],
  },
  { chave: "despesas", padroes: [/despesa/i] },
  {
    chave: "rreo",
    padroes: [/\brreo\b/i, /relat[oó]rio\s+resumido\s+da\s+execu[cç][aã]o\s+or[cç]ament[aá]ria/i],
  },
  { chave: "rgf", padroes: [/\brgf\b/i, /relat[oó]rio\s+de\s+gest[aã]o\s+fiscal/i] },
  { chave: "ldo", padroes: [/\bldo\b/i, /lei\s+de\s+diretrizes\s+or[cç]ament[aá]rias/i] },
  { chave: "loa", padroes: [/\bloa\b/i, /lei\s+or[cç]ament[aá]ria\s+anual/i] },
  { chave: "ppa", padroes: [/\bppa\b/i, /plano\s+plurianual/i] },
  { chave: "e_sic", padroes: [/e-?sic/i, /acesso\s+[aà]\s+informa[cç][aã]o/i] },
  { chave: "ouvidoria", padroes: [/ouvidoria/i] },
  { chave: "lgpd", padroes: [/\blgpd\b/i, /encarregado/i, /\bdpo\b/i] },
] as const;

/** Padrões que tiram um link da categoria mesmo quando ele bate em `padroes`. */
function excluidoDaCategoria(
  categoria: (typeof CATEGORIAS_PAGINA_CHAVE)[number],
  link: LinkEncontrado,
): boolean {
  const excluir: readonly RegExp[] = "excluir" in categoria ? categoria.excluir : [];
  return excluir.some((padrao) => padrao.test(link.texto) || padrao.test(link.href));
}

export type ChavePaginaChave = (typeof CATEGORIAS_PAGINA_CHAVE)[number]["chave"];

export function padroesDaCategoria(chave: ChavePaginaChave): readonly RegExp[] {
  return CATEGORIAS_PAGINA_CHAVE.find((categoria) => categoria.chave === chave)!.padroes;
}

/**
 * Dominios externos e conhecidos que nao tem nada a ver com transparencia
 * municipal, mas cujo nome colide com palavras-chave genericas (achado
 * real: um link para emissao de certidao em receita.fazenda.gov.br, da
 * Receita Federal, foi classificado como a pagina de "receitas" do
 * municipio por conter a palavra "receita" na URL).
 */
const DOMINIOS_EXCLUIDOS = ["fazenda.gov.br"];

export type OrigemMatch = "texto" | "href";

export interface PaginaChaveEncontrada {
  chave: ChavePaginaChave;
  href: string;
  texto: string;
  origemMatch: OrigemMatch;
  paginaOrigem: string;
}

/**
 * Classifica links em paginas-chave do PNTP (receitas, despesas, RREO, RGF,
 * LDO, LOA, PPA, e-SIC, ouvidoria, LGPD/encarregado) por heuristica de texto
 * do link e da URL. `paginaOrigem` e a URL absoluta da pagina de onde os
 * links vieram (homepage, portal da transparencia...), usada depois para
 * resolver hrefs relativos e para dar credito a fonte na evidencia. So diz
 * "existe" quando algum link bate com a categoria; nao verifica atualidade
 * aqui para a maioria das categorias (isso e tratado nos passos de
 * LDO/LOA/PPA e de RREO/RGF, que examinam o conteudo de cada pagina).
 */
export function classificarPaginasChave(
  links: LinkEncontrado[],
  paginaOrigem: string,
): PaginaChaveEncontrada[] {
  const encontradas: PaginaChaveEncontrada[] = [];

  for (const link of links) {
    if (DOMINIOS_EXCLUIDOS.some((dominio) => link.href.toLowerCase().includes(dominio))) {
      continue;
    }

    for (const categoria of CATEGORIAS_PAGINA_CHAVE) {
      if (excluidoDaCategoria(categoria, link)) continue;
      const bateuNoTexto = categoria.padroes.some((padrao) => padrao.test(link.texto));
      const bateuNoHref =
        !bateuNoTexto && categoria.padroes.some((padrao) => padrao.test(link.href));

      if (bateuNoTexto || bateuNoHref) {
        encontradas.push({
          chave: categoria.chave,
          href: link.href,
          texto: link.texto,
          origemMatch: bateuNoTexto ? "texto" : "href",
          paginaOrigem,
        });
      }
    }
  }

  return encontradas;
}

export interface CandidatoPaginaChave {
  url: string;
  texto: string;
  origemMatch: OrigemMatch;
  paginaOrigem: string;
}

const PESO_ORIGEM_MATCH: Record<OrigemMatch, number> = { texto: 0, href: 1 };

/**
 * Agrupa os links encontrados por categoria, resolvendo cada href contra a
 * pagina onde ele foi achado (nao uma URL base unica, ja que os candidatos
 * podem vir de paginas diferentes). Mantem TODOS os candidatos (nao so o
 * primeiro), ordenados com o texto explicito do link antes de uma sigla
 * achada so na URL -- a ordem em que os links aparecem no HTML nao decide
 * mais o resultado.
 */
export function resolverPaginasChave(
  paginas: PaginaChaveEncontrada[],
): Map<ChavePaginaChave, CandidatoPaginaChave[]> {
  const porCategoria = new Map<ChavePaginaChave, CandidatoPaginaChave[]>();
  const vistos = new Set<string>();

  for (const pagina of paginas) {
    const absoluta = resolverUrl(pagina.href, pagina.paginaOrigem);
    if (!absoluta) continue;

    const chaveDedup = `${pagina.chave}::${absoluta}`;
    if (vistos.has(chaveDedup)) continue;
    vistos.add(chaveDedup);

    const lista = porCategoria.get(pagina.chave) ?? [];
    lista.push({
      url: absoluta,
      texto: pagina.texto,
      origemMatch: pagina.origemMatch,
      paginaOrigem: pagina.paginaOrigem,
    });
    porCategoria.set(pagina.chave, lista);
  }

  for (const lista of porCategoria.values()) {
    lista.sort((a, b) => PESO_ORIGEM_MATCH[a.origemMatch] - PESO_ORIGEM_MATCH[b.origemMatch]);
  }

  return porCategoria;
}
