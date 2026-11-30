import { derivarDestaque, derivarTons, type Appearance } from "@portal/contracts";
import { cache, type CSSProperties } from "react";
import { publishedAppearance } from "./site-api.ts";

export const visibleAppearance = cache(async (host: string) => publishedAppearance(host));

export function appearanceStyle(appearance: Appearance): CSSProperties {
  const { tom1, tom2, tom3, tom4, tom5, medioClaro } = derivarTons(appearance.corPrincipal);
  return {
    "--portal-brand": tom2,
    "--tom1": tom1,
    "--tom2": tom2,
    "--tom3": tom3,
    "--tom4": tom4,
    "--tom5": tom5,
    "--fundo-capa": tom1,
    "--meio-capa": tom2,
    "--geometria": medioClaro,
    "--destaque": derivarDestaque(appearance.corDestaque).fundo,
    "--sobre-destaque": derivarDestaque(appearance.corDestaque).texto,
    "--raio": "0.4rem",
  } as CSSProperties;
}
