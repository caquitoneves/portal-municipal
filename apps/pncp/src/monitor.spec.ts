import { describe, expect, it } from "vitest";
import { consultarPncp, montarResumo, type Filtros } from "./monitor.ts";

const filtros: Filtros = {
  uf: "BA",
  dias: 2,
  modalidades: [6, 8],
  objetos: ["transparencia"],
  valorMin: 1_000,
  valorMax: 10_000,
};
const agora = new Date("2026-11-30T01:00:00Z");
const exemplo = {
  numeroControlePNCP: "05816630000152-1-000042/2026",
  objetoCompra: "Portal da Transparência Municipal",
  situacaoCompraId: 1,
  valorTotalEstimado: 10_000,
  dataPublicacaoPncp: "2026-11-28T08:00:00",
  dataEncerramentoProposta: "2026-11-29T23:00:00",
  orgaoEntidade: { razaoSocial: "Órgão de teste" },
  unidadeOrgao: { ufSigla: "BA", municipioNome: "Município de teste" },
};

describe("monitor interno do PNCP", () => {
  it("pagina por modalidade, aplica a data local e filtra objeto, UF, valor, situação e prazo", async () => {
    const urls: URL[] = [];
    const itens = await consultarPncp(filtros, agora, async (entrada) => {
      const url = new URL(String(entrada));
      urls.push(url);
      if (url.searchParams.get("codigoModalidadeContratacao") === "8")
        return new Response(null, { status: 204 });
      if (url.searchParams.get("pagina") === "2")
        return Response.json({ totalPaginas: 2, data: [exemplo] });
      return Response.json({
        totalPaginas: 2,
        data: [
          exemplo,
          {
            ...exemplo,
            numeroControlePNCP: "05816630000152-1-000043/2026",
            objetoCompra: "Material de escritório",
          },
          {
            ...exemplo,
            numeroControlePNCP: "05816630000152-1-000044/2026",
            valorTotalEstimado: null,
          },
          {
            ...exemplo,
            numeroControlePNCP: "05816630000152-1-000045/2026",
            valorTotalEstimado: 10_001,
          },
          {
            ...exemplo,
            numeroControlePNCP: "05816630000152-1-000046/2026",
            dataEncerramentoProposta: "2026-11-29T21:59:59",
          },
          { ...exemplo, numeroControlePNCP: "05816630000152-1-000047/2026", situacaoCompraId: 2 },
          {
            ...exemplo,
            numeroControlePNCP: "05816630000152-1-000048/2026",
            unidadeOrgao: { ...exemplo.unidadeOrgao, ufSigla: "SE" },
          },
        ],
      });
    });
    expect(urls.map((url) => url.searchParams.get("pagina"))).toEqual(["1", "2", "1"]);
    expect(urls[0]!.searchParams.get("dataInicial")).toBe("20261128");
    expect(urls[0]!.searchParams.get("dataFinal")).toBe("20261129");
    expect(itens.map((item) => item.numero)).toEqual([exemplo.numeroControlePNCP]);
    expect(montarResumo("2026-11-29", filtros, itens)).toContain(
      "https://pncp.gov.br/app/editais/05816630000152/2026/42",
    );
  });

  it("não apresenta uma coleta parcial como bem-sucedida quando a segunda página falha", async () => {
    const consultar = consultarPncp(filtros, agora, async (entrada) => {
      const pagina = new URL(String(entrada)).searchParams.get("pagina");
      return pagina === "1"
        ? Response.json({ totalPaginas: 2, data: [exemplo] })
        : new Response(null, { status: 503 });
    });
    await expect(consultar).rejects.toThrow("HTTP 503");
  });
});
