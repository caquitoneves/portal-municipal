import { pncpDocument, pncpFilterSchema, pncpProcessIdSchema } from "@portal/contracts";
import type { NextRequest } from "next/server";
import { publicProcurementFetch } from "../pncp-api.ts";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ download: string[] }> },
) {
  const [folder, id, kind, ...rest] = (await params).download;
  let resource: string;
  let query: URLSearchParams | undefined;
  if (folder === "dados" && (id === "csv" || id === "json") && kind === undefined) {
    query = new URLSearchParams(request.nextUrl.searchParams);
    if (!pncpFilterSchema.safeParse(Object.fromEntries(query)).success)
      return new Response("Filtros inválidos.", { status: 400 });
    resource = "/export/" + id;
  } else if (
    folder === "arquivos" &&
    pncpProcessIdSchema.safeParse(id).success &&
    pncpDocument.safeParse(kind).success &&
    !rest.length
  ) {
    resource = "/" + id + "/" + kind;
  } else return new Response("Recurso não encontrado.", { status: 404 });
  const response = await publicProcurementFetch(resource, query);
  if (!response.ok) return new Response("Arquivo indisponível.", { status: response.status });
  return new Response(response.body, {
    headers: {
      "Content-Type": response.headers.get("content-type") ?? "application/octet-stream",
      "Content-Disposition": response.headers.get("content-disposition") ?? "attachment",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
