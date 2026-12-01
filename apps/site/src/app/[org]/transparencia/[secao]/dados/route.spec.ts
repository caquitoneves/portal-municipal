import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route.ts";

const { visibleAppearance, transparencyExport } = vi.hoisted(() => ({
  visibleAppearance: vi.fn(),
  transparencyExport: vi.fn(),
}));

vi.mock("../../../../../appearance.ts", () => ({ visibleAppearance }));
vi.mock("../../../../../site-api.ts", () => ({ transparencyExport }));

const context = { params: Promise.resolve({ org: "demo", secao: "despesas" }) };
function download(search = "") {
  return GET(
    new NextRequest("http://demo.localhost/transparencia/despesas/dados" + search, {
      headers: { "x-portal-resolved-host": "demo.localhost" },
    }),
    context,
  );
}

describe("download da transparência no site", () => {
  beforeEach(() => vi.resetAllMocks());

  it("responde 404 com módulo inativo, sem buscar os dados", async () => {
    visibleAppearance.mockResolvedValue({ modulos: ["site"] });
    expect((await download("?formato=csv")).status).toBe(404);
    expect(transparencyExport).not.toHaveBeenCalled();
  });

  it("exige formato CSV ou JSON", async () => {
    visibleAppearance.mockResolvedValue({ modulos: ["transparencia"] });
    expect((await download()).status).toBe(400);
    expect((await download("?formato=xlsx")).status).toBe(400);
    expect(transparencyExport).not.toHaveBeenCalled();
  });

  it("repassa os filtros e o nome do download", async () => {
    visibleAppearance.mockResolvedValue({ modulos: ["transparencia"] });
    transparencyExport.mockResolvedValue(
      new Response("dados", {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": "attachment; filename=despesas.csv",
        },
      }),
    );
    const response = await download("?formato=csv&exercicio=2025");
    expect(transparencyExport).toHaveBeenCalledWith(
      "demo.localhost",
      "despesas",
      new URLSearchParams("formato=csv&exercicio=2025"),
    );
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=despesas.csv");
    expect(await response.text()).toBe("dados");
  });
});
