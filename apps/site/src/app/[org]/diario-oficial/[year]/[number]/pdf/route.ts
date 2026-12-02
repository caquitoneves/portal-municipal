import { gazetteFetch } from "../../../gazette-api.ts";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ year: string; number: string }> },
) {
  const { year, number } = await params;
  if (!/^20\d{2}$/.test(year) || !/^[1-9]\d{0,8}$/.test(number))
    return new Response("Não encontrado.", { status: 404 });
  const response = await gazetteFetch("/edition/" + year + "/" + number + "/pdf");
  if (!response.ok) return new Response("PDF indisponível.", { status: response.status });
  return new Response(response.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="diario-' + year + "-" + number + '.pdf"',
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
