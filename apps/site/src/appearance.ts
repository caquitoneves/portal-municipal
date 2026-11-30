import { derivarDestaque, derivarTons, tabelaDuotone, type Appearance } from "@portal/contracts";
import { cache, type CSSProperties } from "react";
import { publishedAppearance } from "./site-api.ts";

export const visibleAppearance = cache(async (host: string) => publishedAppearance(host));

/** Variáveis CSS do órgão: os tons da cor oficial e a cor de destaque, com AA garantido. */
export function appearanceStyle(appearance: Appearance): CSSProperties {
  const { tom1, tom2, tom3, tom4, tom5, medioClaro } = derivarTons(appearance.corPrincipal);
  const destaque = derivarDestaque(appearance.corDestaque);
  return {
    "--tom1": tom1,
    "--tom2": tom2,
    "--tom3": tom3,
    "--tom4": tom4,
    "--tom5": tom5,
    "--medio": medioClaro,
    "--destaque": destaque.fundo,
    "--sobre-destaque": destaque.texto,
  } as CSSProperties;
}

/**
 * Tabelas dos filtros SVG de duotone. Capa: luzes no tom3, o mais claro que ainda
 * dá 4,5:1 com o texto branco. Fotos de notícia: luzes no tom médio-claro.
 */
export function filtrosDuotone(appearance: Appearance) {
  const { tom1, tom3, medioClaro } = derivarTons(appearance.corPrincipal);
  return { capa: tabelaDuotone(tom1, tom3), foto: tabelaDuotone(tom1, medioClaro) };
}
