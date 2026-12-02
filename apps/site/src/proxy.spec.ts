import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy.ts";
import { normalizeHost, portalOrigin } from "./site-api.ts";

const profile = {
  orgId: "745ae72f-4430-481d-bd65-beb960e49841",
  slug: "demo-a",
  name: "Prefeitura de Demonstração",
  theme: {},
};
function request(host: string, path: string, extraHeaders: Record<string, string> = {}) {
  return new NextRequest("http://localhost:3000" + path, { headers: { host, ...extraHeaders } });
}

afterEach(() => vi.unstubAllGlobals());

describe("proxy", () => {
  it("valida o host e remove a porta antes de consultar a API", () => {
    expect(normalizeHost("DEMO.Localhost.:3000")).toBe("demo.localhost");
    expect(normalizeHost("portal.exemplo.gov.br")).toBe("portal.exemplo.gov.br");
    expect(normalizeHost("portal.exemplo.gov.br/caminho")).toBeNull();
    expect(normalizeHost("org.localhost, outro.localhost")).toBeNull();
    expect(normalizeHost(null)).toBeNull();
  });

  it("usa HTTPS no domínio municipal e preserva a porta na demonstração local", () => {
    expect(portalOrigin("municipio.gov.br", "municipio.gov.br:3000")).toBe(
      "https://municipio.gov.br",
    );
    expect(portalOrigin("demo.localhost", "demo.localhost:3069")).toBe(
      "http://demo.localhost:3069",
    );
  });

  it("reescreve pelo órgão retornado pela API e substitui cabeçalhos internos enviados pelo cliente", async () => {
    const fetcher = vi.fn(async () => Response.json(profile));
    vi.stubGlobal("fetch", fetcher);
    const response = await proxy(
      request("portal.exemplo.gov.br:3000", "/noticias?q=1", {
        "x-portal-resolved-host": "outro.localhost",
        "x-portal-resolved-org": "forjado",
        "x-portal-pathname": "/forjado",
      }),
    );
    expect(fetcher.mock.calls).toHaveLength(1);
    expect(String((fetcher.mock.calls[0] as unknown[])[0])).toContain(
      "/api/public/orgs/by-host/portal.exemplo.gov.br",
    );
    const rewritten = new URL(response.headers.get("x-middleware-rewrite")!);
    expect(rewritten.pathname + rewritten.search).toBe("/demo-a/noticias?q=1");
    expect(response.headers.get("x-middleware-request-x-portal-resolved-host")).toBe(
      "portal.exemplo.gov.br",
    );
    expect(response.headers.get("x-middleware-request-x-portal-pathname")).toBe("/noticias");
    const encoded = response.headers.get("x-middleware-request-x-portal-resolved-org")!;
    expect(JSON.parse(decodeURIComponent(encoded))).toEqual(profile);
  });

  it("protege o formulário e o acompanhamento do e-SIC contra cache e referenciadores", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(profile)),
    );
    const privatePage = await proxy(
      request("demo.localhost", "/acesso-a-informacao/e-sic/acompanhar/privado"),
    );
    expect(privatePage.headers.get("cache-control")).toBe("private, no-store");
    expect(privatePage.headers.get("referrer-policy")).toBe("no-referrer");
    expect(privatePage.headers.get("x-middleware-request-x-portal-sic-private")).toBe("1");
    const institutional = await proxy(
      request("demo.localhost", "/acesso-a-informacao", {
        "x-portal-sic-private": "1",
      }),
    );
    expect(institutional.headers.get("x-middleware-request-x-portal-sic-private")).toBe("0");
  });

  it("devolve 404 para órgão desconhecido e 503 se a API estiver indisponível", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(null, { status: 404 }))
        .mockRejectedValueOnce(new Error("offline")),
    );
    expect((await proxy(request("desconhecido.localhost", "/"))).status).toBe(404);
    expect((await proxy(request("demo.localhost", "/"))).status).toBe(503);
  });
});
