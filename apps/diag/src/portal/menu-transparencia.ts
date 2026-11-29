import type { LinkEncontrado } from "./html.ts";
import { resolverUrl } from "./html.ts";

const COMBINACAO_INICIO = String.fromCharCode(0x0300);
const COMBINACAO_FIM = String.fromCharCode(0x036f);
const MARCAS_DIACRITICAS = new RegExp(`[${COMBINACAO_INICIO}-${COMBINACAO_FIM}]`, "g");

function normalizar(texto: string): string {
  return texto.toLowerCase().normalize("NFD").replace(MARCAS_DIACRITICAS, "");
}

/**
 * Links do menu de transparencia: href ou texto do link contem
 * "transparencia" (sem acento). Resolve para URL absoluta e remove
 * duplicados.
 */
export function encontrarLinksTransparencia(links: LinkEncontrado[], urlBase: string): string[] {
  const vistos = new Set<string>();
  const resultado: string[] = [];

  for (const link of links) {
    const bateu =
      normalizar(link.href).includes("transparencia") ||
      normalizar(link.texto).includes("transparencia");
    if (!bateu) continue;

    const absoluta = resolverUrl(link.href, urlBase);
    if (!absoluta || vistos.has(absoluta)) continue;

    vistos.add(absoluta);
    resultado.push(absoluta);
  }

  return resultado;
}
