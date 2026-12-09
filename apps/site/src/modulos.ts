import { modulosBarra } from "@portal/contracts";
import type { visibleAppearance } from "./appearance.ts";

type Visivel = Awaited<ReturnType<typeof visibleAppearance>>;

/**
 * Links dos módulos da barra do órgão. Link de módulo inativo não aparece
 * (§5.1): só entra o que tem endereço e módulo ativo.
 */
export function linksDosModulos({ appearance, modulos }: Pick<Visivel, "appearance" | "modulos">) {
  return modulosBarra.flatMap(({ modulo, rotulo }) => {
    if (modulos.includes("esic")) {
      if (modulo === "esic") return [{ modulo, href: "/acesso-a-informacao/e-sic", rotulo }];
      if (modulo === "acesso-informacao") return [{ modulo, href: "/acesso-a-informacao", rotulo }];
    }
    if (modulo === "licitacoes-e-contratos" && modulos.includes(modulo))
      return [{ modulo, href: "/licitacoes-e-contratos", rotulo }];
    if (modulo === "diario-oficial" && modulos.includes(modulo))
      return [{ modulo, href: "/diario-oficial", rotulo }];
    if (modulo === "protocolo" && modulos.includes(modulo))
      return [{ modulo, href: "/protocolo", rotulo }];
    if (modulo === "ouvidoria" && modulos.includes(modulo))
      return [{ modulo, href: "/ouvidoria", rotulo }];
    const href = appearance.links[modulo];
    return href && (/^https:\/\//i.test(href) || modulos.includes(modulo))
      ? [{ modulo, href, rotulo }]
      : [];
  });
}
