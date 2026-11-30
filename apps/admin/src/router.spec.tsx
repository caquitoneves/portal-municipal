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
  });

  it("o Vite encaminha /api para a API na mesma origem (cookie SameSite=Strict)", () => {
    expect(config.server?.proxy?.["/api"]).toMatchObject({ target: API_DEV });
  });
});
