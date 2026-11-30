import { extrairLinks, resolverUrl } from "./html.ts";

/** Texto de link de paginação: "2", "Pág 2", "Página 2". */
const REGEX_TEXTO_PAGINA = /^(?:p[áa]g(?:ina)?\.?\s*)?\d{1,3}$/i;

/**
 * No máximo quantas páginas extras de uma listagem são lidas. Respeita os
 * portais (CLAUDE.md regra 8) e o tempo por cidade; listagens de RREO e RGF
 * com 3 anos de série cabem com folga.
 */
export const MAX_PAGINAS_EXTRAS = 10;

function decodificarEntidades(href: string): string {
  return href.replace(/&amp;/g, "&");
}

/**
 * Links para as outras páginas de uma listagem paginada por link comum (não
 * por clique em script, que a SAI usa e é tratado no coletor). Achados reais:
 * IPM (Souto Soares) com "Pág 2" em `gestaofiscal.php?inicio=1&final=9&id=rreo`;
 * Ibitiara com `.../relatorios-resumido-de-execucao-orcamentaria-rreop/2`.
 *
 * Só conta um link cujo texto (ou título) é um número de página e que fica no
 * mesmo site e no mesmo caminho da listagem (ou num caminho que começa por
 * ele). "Primeira", "Última" e setas são ignorados: as páginas numeradas já
 * cobrem a listagem. A página atual não entra.
 */
export function linksDePaginacao(html: string, urlListagem: string): string[] {
  let base: URL;
  try {
    base = new URL(urlListagem);
  } catch {
    return [];
  }

  const encontrados: string[] = [];
  for (const link of extrairLinks(html)) {
    const texto = link.texto.trim();
    const titulo = /^p[áa]gina\s+\d+$/i.test(texto) ? texto : "";
    if (!REGEX_TEXTO_PAGINA.test(texto) && !titulo) continue;

    const absoluta = resolverUrl(decodificarEntidades(link.href), urlListagem);
    if (!absoluta) continue;
    const destino = new URL(absoluta);

    const mesmoLugar =
      destino.origin === base.origin &&
      (destino.pathname === base.pathname || destino.pathname.startsWith(base.pathname));
    if (!mesmoLugar || destino.href === base.href) continue;
    if (!encontrados.includes(destino.href)) encontrados.push(destino.href);
  }

  return encontrados.slice(0, MAX_PAGINAS_EXTRAS);
}
