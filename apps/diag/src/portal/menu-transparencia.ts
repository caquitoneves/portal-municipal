import type { LinkEncontrado } from "./html.ts";
import { resolverUrl } from "./html.ts";

const COMBINACAO_INICIO = String.fromCharCode(0x0300);
const COMBINACAO_FIM = String.fromCharCode(0x036f);
const MARCAS_DIACRITICAS = new RegExp(`[${COMBINACAO_INICIO}-${COMBINACAO_FIM}]`, "g");

function normalizar(texto: string): string {
  return texto.toLowerCase().normalize("NFD").replace(MARCAS_DIACRITICAS, "");
}

export interface LinkTransparencia {
  url: string;
  /** Rotulo do link (texto da ancora), para identificar o atalho no relatorio. */
  texto: string;
}

/**
 * Links do menu de transparencia: href ou texto do link contem
 * "transparencia" (sem acento). Resolve para URL absoluta e remove
 * duplicados. Preserva o texto do link (rotulo do atalho, ex.: "Patrimonio
 * Municipal") para identificar qual atalho falhou no relatorio -- nao so
 * a URL.
 */
export function encontrarLinksTransparencia(
  links: LinkEncontrado[],
  urlBase: string,
): LinkTransparencia[] {
  const vistos = new Set<string>();
  const resultado: LinkTransparencia[] = [];

  for (const link of links) {
    const bateu =
      normalizar(link.href).includes("transparencia") ||
      normalizar(link.texto).includes("transparencia");
    if (!bateu) continue;

    const absoluta = resolverUrl(link.href, urlBase);
    if (!absoluta || vistos.has(absoluta)) continue;

    vistos.add(absoluta);
    resultado.push({ url: absoluta, texto: link.texto.trim() || absoluta });
  }

  return resultado;
}

const PADRAO_MAPA_DO_SITE = /mapa\s+do\s+site/i;
const PADRAO_LEIS_MUNICIPAIS = /leis?\s+municipais/i;

/**
 * Links para paginas "indice" conhecidas (Mapa do Site, Leis Municipais).
 * Usado so como fallback limitado quando os atalhos diretos de LDO/LOA/PPA
 * falham -- achado real: em Ibitiara, os atalhos diretos levam a
 * `/erro/404`, mas a pagina de Leis Municipais lista os 3 instrumentos.
 */
export function encontrarLinksAuxiliares(
  links: LinkEncontrado[],
  urlBase: string,
): LinkTransparencia[] {
  const vistos = new Set<string>();
  const resultado: LinkTransparencia[] = [];

  for (const link of links) {
    const bateu = PADRAO_MAPA_DO_SITE.test(link.texto) || PADRAO_LEIS_MUNICIPAIS.test(link.texto);
    if (!bateu) continue;

    const absoluta = resolverUrl(link.href, urlBase);
    if (!absoluta || vistos.has(absoluta)) continue;

    vistos.add(absoluta);
    resultado.push({ url: absoluta, texto: link.texto.trim() || absoluta });
  }

  return resultado;
}
