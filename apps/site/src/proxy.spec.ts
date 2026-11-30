import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { orgSlugFromHost, proxy } from "./proxy.ts";

describe("orgSlugFromHost", () => {
  it("lê o slug do subdomínio de localhost, com ou sem porta", () => {
    expect(orgSlugFromHost("demo.localhost:3000")).toBe("demo");
    expect(orgSlugFromHost("Teste-2.localhost")).toBe("teste-2");
  });

  it("não reconhece host sem órgão nem host de fora", () => {
    expect(orgSlugFromHost("localhost:3000")).toBeNull();
    expect(orgSlugFromHost("demo.exemplo.gov.br")).toBeNull();
    expect(orgSlugFromHost("a.b.localhost")).toBeNull();
    expect(orgSlugFromHost(null)).toBeNull();
  });
});

describe("proxy", () => {
  function requisicao(host: string, caminho: string): NextRequest {
    return new NextRequest(`http://${host}${caminho}`, { headers: { host } });
  }

  it("reescreve a home e as páginas do órgão para /[org]", () => {
    const home = proxy(requisicao("demo.localhost:3000", "/"));
    const noticias = proxy(requisicao("demo.localhost:3000", "/noticias"));

    expect(new URL(home.headers.get("x-middleware-rewrite")!).pathname).toBe("/demo");
    expect(new URL(noticias.headers.get("x-middleware-rewrite")!).pathname).toBe("/demo/noticias");
  });

  it("não reescreve host sem órgão", () => {
    const resposta = proxy(requisicao("localhost:3000", "/"));

    expect(resposta.headers.get("x-middleware-rewrite")).toBeNull();
  });
});
