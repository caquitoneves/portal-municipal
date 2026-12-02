import { NextResponse, type NextRequest } from "next/server";
import { normalizeHost, resolveHost } from "./site-api.ts";

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const host = normalizeHost(request.headers.get("host"));
  if (!host) return missing();
  try {
    const org = await resolveHost(host);
    if (!org) return missing();
    const url = new URL(request.url);
    const isHome = url.pathname === "/";
    url.pathname = "/" + org.slug + (isHome ? "" : url.pathname);
    const headers = new Headers(request.headers);
    headers.set("x-portal-resolved-host", host);
    headers.set("x-portal-pathname", request.nextUrl.pathname);
    headers.set("x-portal-home", isHome ? "1" : "0");
    headers.set("x-portal-resolved-org", encodeURIComponent(JSON.stringify(org)));
    const sicForm =
      request.nextUrl.pathname === "/acesso-a-informacao/e-sic" ||
      request.nextUrl.pathname.startsWith("/acesso-a-informacao/e-sic/");
    const ouvidoriaForm =
      request.nextUrl.pathname === "/ouvidoria/manifestar" ||
      request.nextUrl.pathname.startsWith("/ouvidoria/acompanhar/");
    headers.set("x-portal-sic-private", sicForm ? "1" : "0");
    headers.set("x-portal-ombudsman-private", ouvidoriaForm ? "1" : "0");
    const protocolPrivate = request.nextUrl.pathname.startsWith("/protocolo/acompanhar/");
    headers.set("x-portal-protocol-private", protocolPrivate ? "1" : "0");
    const response = NextResponse.rewrite(url, { request: { headers } });
    if (sicForm || ouvidoriaForm || protocolPrivate) {
      response.headers.set("Referrer-Policy", "no-referrer");
      response.headers.set("Cache-Control", "private, no-store");
    }
    return response;
  } catch {
    return new NextResponse("Portal temporariamente indisponível.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
}

function missing() {
  return new NextResponse("Portal não encontrado.", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

export const config = {
  matcher: [
    "/((?!api(?:/|$)|_next(?:/|$)|fotos(?:/|$)|favicon\\.ico$|robots\\.txt$|sitemap\\.xml$).*)",
  ],
};
