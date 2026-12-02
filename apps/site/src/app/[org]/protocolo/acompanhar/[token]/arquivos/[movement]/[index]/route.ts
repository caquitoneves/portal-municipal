import { attendanceTokenSchema, protocolIdSchema } from "@portal/contracts";
import { protocolFetch } from "../../../../../protocol-api.ts";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string; movement: string; index: string }> },
) {
  const { token, movement, index } = await params;
  if (
    !attendanceTokenSchema.safeParse(token).success ||
    !protocolIdSchema.safeParse(movement).success ||
    !/^[01]$/.test(index)
  ) {
    return new Response("Anexo não encontrado.", { status: 404 });
  }
  const response = await protocolFetch("/tracking/" + movement + "/" + index, { token });
  if (!response.ok) return new Response("Anexo indisponível.", { status: response.status });
  return new Response(response.body, {
    headers: {
      "Content-Type": response.headers.get("content-type") ?? "application/octet-stream",
      "Content-Disposition": response.headers.get("content-disposition") ?? "attachment",
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
