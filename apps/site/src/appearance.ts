import { aparenciaPadrao, derivarTons, temasProntos, type Appearance } from "@portal/contracts";
import { cache, type CSSProperties } from "react";
import { publishedAppearance } from "./site-api.ts";

export const visibleAppearance = cache(async (host: string, slug: string) => {
  const result = await publishedAppearance(host);
  if (result.configured || slug !== "demo") return result;
  const { corPrincipal, capa, cantos } = temasProntos.cidade;
  return {
    ...result,
    appearance: {
      ...aparenciaPadrao(),
      corPrincipal,
      capa,
      cantos,
      tema: "cidade",
    } satisfies Appearance,
  };
});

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
    "--raio": appearance.cantos === "retos" ? "0.25rem" : "0.85rem",
  } as CSSProperties;
}
