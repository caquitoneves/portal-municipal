import { notFound } from "next/navigation";
import { visibleAppearance } from "../../../appearance.ts";

/** Módulo inativo: rota inexistente (404) e fora do menu (ARCHITECTURE §5.1). */
export async function exigirTransparencia(host: string) {
  const { modulos } = await visibleAppearance(host);
  if (!modulos.includes("transparencia")) notFound();
}
