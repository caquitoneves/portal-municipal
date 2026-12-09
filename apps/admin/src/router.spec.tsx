import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import config, { API_DEV } from "../vite.config.ts";
import { sessionKey } from "./lib/api.ts";
import { criarQueryClient, criarRouter } from "./router.tsx";

describe("painel", () => {
  it("a rota / mostra a tela inicial", async () => {
    const router = criarRouter(createMemoryHistory({ initialEntries: ["/"] }));
    await router.load();

    const client = criarQueryClient();
    client.setQueryData(sessionKey, null);
    const html = renderToString(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    expect(html).toContain("Portal Municipal");
    expect(html).toContain("Painel administrativo");
    expect(html).toContain("Acesse o painel");
    expect(html).toMatch(/autocomplete="username"/i);
    expect(html).toMatch(/autocomplete="current-password"/i);
    expect(html).toContain('aria-label="Mostrar senha"');
    expect(html).toContain('aria-controls="login-password"');
    expect(html).toContain('href="/ajuda/acesso"');
  });

  it("exibe os artigos versionados na central de ajuda", async () => {
    const index = criarRouter(createMemoryHistory({ initialEntries: ["/ajuda"] }));
    await index.load();
    const client = criarQueryClient();
    client.setQueryData(sessionKey, null);
    const navigation = renderToString(
      <QueryClientProvider client={client}>
        <RouterProvider router={index} />
      </QueryClientProvider>,
    );
    expect(navigation).toContain("Central de Ajuda");
    expect(navigation.match(/href="\/ajuda\//g)).toHaveLength(12);

    const details = criarRouter(createMemoryHistory({ initialEntries: ["/ajuda/publicacao"] }));
    await details.load();
    const article = renderToString(
      <QueryClientProvider client={client}>
        <RouterProvider router={details} />
      </QueryClientProvider>,
    );
    expect(article).toContain("Páginas, notícias e publicação");
    expect(article).toContain("Retirar do ar");
  });

  it("a rota /transparencia mostra o item no trilho e o acesso à Central de Ajuda", async () => {
    const router = criarRouter(createMemoryHistory({ initialEntries: ["/transparencia"] }));
    await router.load();
    const client = criarQueryClient();
    const orgId = "01a232d4-5b0a-7c26-8ad7-d42b33b09d23";
    client.setQueryData(sessionKey, {
      userId: "01a232d4-5b10-7d4f-8eda-2a16f6918921",
      selectedOrgId: orgId,
      role: "admin",
      orgs: [{ orgId, slug: "demo", name: "Prefeitura de Demonstração", role: "admin" }],
    });
    const html = renderToString(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    expect(html).toMatch(/<a(?=[^>]*href="\/transparencia")(?=[^>]*aria-current="page")[^>]*>/);
    expect(html).toContain('href="/ajuda"');
    expect(html).toContain('aria-controls="menu-painel"');
  });

  function renderComo(path: string, role: "admin" | "editor") {
    return (async () => {
      const router = criarRouter(createMemoryHistory({ initialEntries: [path] }));
      await router.load();
      const client = criarQueryClient();
      const orgId = "01a232d4-5b0a-7c26-8ad7-d42b33b09d23";
      client.setQueryData(sessionKey, {
        userId: "01a232d4-5b10-7d4f-8eda-2a16f6918921",
        selectedOrgId: orgId,
        role,
        orgs: [{ orgId, slug: "demo", name: "Prefeitura de Demonstração", role }],
      });
      return renderToString(
        <QueryClientProvider client={client}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      );
    })();
  }

  it("fora do papel, a Administração vê quem acessa e o caminho para Equipe", async () => {
    const html = await renderComo("/sic", "admin");
    expect(html).toContain("Esta área não faz parte do seu papel nesta prefeitura.");
    expect(html).toMatch(/Seu papel<\/dt><dd>Administração<\/dd>/);
    expect(html).toMatch(/Quem acessa<\/dt><dd>SIC<\/dd>/);
    expect(html).toContain("atribua o papel SIC em Equipe");
    expect(html).toContain('href="/equipe"');
    expect(html).toContain('href="/ajuda/sic"');
    expect(html).not.toContain("Selecione um órgão");
  });

  it("fora do papel, quem não administra é orientado a pedir à Administração", async () => {
    const html = await renderComo("/radar", "editor");
    expect(html).toMatch(/Quem acessa<\/dt><dd>Controle Interno ou Administração<\/dd>/);
    expect(html).toContain(
      "peça à Administração da prefeitura para incluir o papel Controle Interno",
    );
    expect(html).not.toContain('href="/equipe"');
    expect(html).toContain('href="/ajuda/radar"');
  });

  it.each([
    ["/transparencia", "Transparência"],
    ["/radar", "Radar PNTP"],
    ["/diario", "Diário Oficial Eletrônico"],
    ["/sic", "e-SIC"],
    ["/ouvidoria", "Ouvidoria"],
    ["/licitacoes", "Licitações e PNCP"],
    ["/protocolo", "Protocolo on-line"],
    ["/conteudo/news", "Notícias"],
  ])("define um título próprio em %s", async (path, title) => {
    const router = criarRouter(createMemoryHistory({ initialEntries: [path] }));
    await router.load();
    expect(router.state.matches.at(-1)?.meta).toEqual([{ title: title + " · Portal Municipal" }]);
  });

  it("o Vite encaminha /api para a API na mesma origem (cookie SameSite=Strict)", () => {
    expect(config.server?.proxy?.["/api"]).toMatchObject({ target: API_DEV });
  });
});
