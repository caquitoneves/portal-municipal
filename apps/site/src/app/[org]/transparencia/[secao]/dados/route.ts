import { transparencySectionSchema } from "@portal/contracts";
import type { NextRequest } from "next/server";
import { visibleAppearance } from "../../../../../appearance.ts";
import { transparencyExport } from "../../../../../site-api.ts";

type Context = { params: Promise<{ org: string; secao: string }> };

/** Download CSV ou JSON do recorte completo, com os filtros da página (spec D1, seção 4). */
export async function GET(request: NextRequest, { params }: Context) {
  const { secao } = await params;
  const host = request.headers.get("x-portal-resolved-host");
  const parsed = transparencySectionSchema.safeParse(secao);
  const formato = request.nextUrl.searchParams.get("formato");
  if (!host || !parsed.success) return new Response("Não encontrado.", { status: 404 });
  const { modulos } = await visibleAppearance(host);
  if (!modulos.includes("transparencia")) return new Response("Não encontrado.", { status: 404 });
  if (formato !== "csv" && formato !== "json")
    return new Response("Informe formato=csv ou formato=json.", { status: 400 });
  const resposta = await transparencyExport(host, parsed.data, request.nextUrl.searchParams);
  const headers = new Headers({
    "Content-Type": resposta.headers.get("content-type") ?? "application/octet-stream",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  const disposicao = resposta.headers.get("content-disposition");
  if (disposicao) headers.set("Content-Disposition", disposicao);
  return new Response(resposta.body, { status: resposta.status, headers });
}
