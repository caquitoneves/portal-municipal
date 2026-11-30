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

    expect(html).toContain("Painel do Portal Municipal");
    expect(html).toContain("Acesse o painel");
    expect(html).toMatch(/autocomplete="current-password"/i);
    expect(html).toContain('href="/ajuda/acesso"');
  });

  it("exibe os artigos versionados na central de ajuda", async () => {
    const index = criarRouter(createMemoryHistory({ initialEntries: ["/ajuda"] }));
    await index.load();
    const navigation = renderToString(<RouterProvider router={index} />);
    expect(navigation).toContain("Central de ajuda");
    expect(navigation.match(/href="\/ajuda\//g)).toHaveLength(5);

    const details = criarRouter(createMemoryHistory({ initialEntries: ["/ajuda/publicacao"] }));
    await details.load();
    const article = renderToString(<RouterProvider router={details} />);
    expect(article).toContain("Páginas, notícias e publicação");
    expect(article).toContain("Retirar do ar");
  });

  it("o Vite encaminha /api para a API na mesma origem (cookie SameSite=Strict)", () => {
    expect(config.server?.proxy?.["/api"]).toMatchObject({ target: API_DEV });
  });
});
