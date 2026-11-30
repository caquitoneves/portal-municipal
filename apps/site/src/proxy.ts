import { NextResponse, type NextRequest } from "next/server";

/**
 * Host → órgão (ARCHITECTURE §5.3). No M2a, os órgãos de demonstração ficam
 * em subdomínios de `localhost` (`demo.localhost:3000`); no passo 2.5 a
 * resolução passa a consultar `resolve_org_by_host` no banco, para os
 * domínios reais.
 */
const REGEX_HOST_LOCAL = /^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.localhost(?::\d+)?$/;

/** Slug do órgão a partir do host, ou null se o host não for de um órgão. */
export function orgSlugFromHost(host: string | null): string | null {
  const m = REGEX_HOST_LOCAL.exec((host ?? "").toLowerCase());
  return m?.[1] ?? null;
}

/** Reescreve `demo.localhost:3000/noticias` para `/demo/noticias`. */
export function proxy(request: NextRequest): NextResponse {
  const slug = orgSlugFromHost(request.headers.get("host"));
  if (!slug) {
    return NextResponse.next();
  }
  const url = request.nextUrl.clone();
  url.pathname = `/${slug}${url.pathname === "/" ? "" : url.pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Rotas internas do Next e a API do próprio site não passam pelo proxy.
  matcher: ["/((?!api/|_next/|favicon.ico).*)"],
};
