import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route.ts";

const id = "745ae72f-4430-481d-bd65-beb960e49841";
const request = new Request("http://demo.localhost:3000/api/media/" + id, {
  headers: { host: "demo.localhost:3000", "x-portal-resolved-host": "outro.localhost" },
});
const params = { params: Promise.resolve({ id }) };
afterEach(() => vi.unstubAllGlobals());

describe("imagens do site", () => {
  it("lê a imagem pelo host da requisição e evita armazenar a resposta no navegador", async () => {
    const fetcher = vi.fn(async (url: URL) => {
      expect(url.pathname).toBe("/api/public/site/demo.localhost/media/" + id);
      return new Response(new Uint8Array([1, 2]), { headers: { "Content-Type": "image/png" } });
    });
    vi.stubGlobal("fetch", fetcher);
    const response = await GET(request, params);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(await response.bytes()).toEqual(new Uint8Array([1, 2]));
  });

  it("devolve 404 para mídia retirada do ar ou tipo inesperado", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(null, { status: 404 }))
        .mockResolvedValueOnce(
          new Response("<html></html>", { headers: { "Content-Type": "text/html" } }),
        ),
    );
    expect((await GET(request, params)).status).toBe(404);
    expect((await GET(request, params)).status).toBe(404);
  });
});
