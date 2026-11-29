import type { LinkEncontrado } from "./html.ts";
import { resolverUrl } from "./html.ts";

export const CATEGORIAS_PAGINA_CHAVE = [
  { chave: "receitas", padroes: [/receita/i] },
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

export type ChavePaginaChave = (typeof CATEGORIAS_PAGINA_CHAVE)[number]["chave"];

/**
 * Dominios externos e conhecidos que nao tem nada a ver com transparencia
 * municipal, mas cujo nome colide com palavras-chave genericas (achado
 * real: um link para emissao de certidao em receita.fazenda.gov.br, da
 * Receita Federal, foi classificado como a pagina de "receitas" do
 * municipio por conter a palavra "receita" na URL).
 */
const DOMINIOS_EXCLUIDOS = ["fazenda.gov.br"];

export interface PaginaChaveEncontrada {
  chave: ChavePaginaChave;
  href: string;
  texto: string;
}

/**
 * Classifica links em paginas-chave do PNTP (receitas, despesas, RREO, RGF,
 * LDO, LOA, PPA, e-SIC, ouvidoria, LGPD/encarregado) por heuristica de texto
 * do link e da URL. So diz "existe" quando algum link bate com a categoria;
 * nao verifica atualidade aqui (isso e tratado nos passos de LDO/LOA/PPA e
 * de RREO/RGF, que examinam o conteudo de cada pagina).
 */
export function classificarPaginasChave(links: LinkEncontrado[]): PaginaChaveEncontrada[] {
  const encontradas: PaginaChaveEncontrada[] = [];

  for (const link of links) {
    if (DOMINIOS_EXCLUIDOS.some((dominio) => link.href.toLowerCase().includes(dominio))) {
      continue;
    }

    const alvo = `${link.texto} ${link.href}`;
    for (const categoria of CATEGORIAS_PAGINA_CHAVE) {
      if (categoria.padroes.some((padrao) => padrao.test(alvo))) {
        encontradas.push({ chave: categoria.chave, href: link.href, texto: link.texto });
      }
    }
  }

  return encontradas;
}

export function resolverPaginasChave(
  paginas: PaginaChaveEncontrada[],
  urlBase: string,
): Map<ChavePaginaChave, string[]> {
  const porCategoria = new Map<ChavePaginaChave, string[]>();

  for (const pagina of paginas) {
    const absoluta = resolverUrl(pagina.href, urlBase);
    if (!absoluta) continue;

    const lista = porCategoria.get(pagina.chave) ?? [];
    if (!lista.includes(absoluta)) {
      lista.push(absoluta);
    }
    porCategoria.set(pagina.chave, lista);
  }

  return porCategoria;
}
