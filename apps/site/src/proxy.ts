import { NextResponse, type NextRequest } from "next/server";
import { normalizeHost, resolveHost } from "./site-api.ts";

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const host = normalizeHost(request.headers.get("host"));
  if (!host) return missing();
  try {
    const org = await resolveHost(host);
    if (!org) return missing();
    const url = new URL(request.url);
    url.pathname = "/" + org.slug + (url.pathname === "/" ? "" : url.pathname);
    const headers = new Headers(request.headers);
    headers.set("x-portal-resolved-host", host);
    headers.set("x-portal-resolved-org", encodeURIComponent(JSON.stringify(org)));
    return NextResponse.rewrite(url, { request: { headers } });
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
  matcher: ["/((?!api(?:/|$)|_next(?:/|$)|favicon.ico).*)"],
};
