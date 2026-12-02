import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { visibleAppearance } from "../../../appearance.ts";
import { siteApiBase } from "../../../site-api.ts";

export const procurementPath = "/licitacoes-e-contratos";

export async function publicProcurementFetch(path = "", query?: URLSearchParams) {
  const host = (await headers()).get("x-portal-resolved-host");
  if (!host || !(await visibleAppearance(host)).modulos.includes("licitacoes-e-contratos"))
    notFound();
  const url = new URL("/api/public/pncp/" + encodeURIComponent(host) + path, siteApiBase);
  if (query) url.search = query.toString();
  return fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000) });
}
