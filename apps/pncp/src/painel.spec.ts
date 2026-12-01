import { once } from "node:events";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { criarPainel } from "./painel.ts";
import { rodarConsulta } from "./rodada.ts";

const filtros = { uf: "BA", dias: 2, modalidades: [6, 8], objetos: ["portal"], excluir: [] };
const editais = {
  numero: "05816630000152-1-42/2026",
  objeto: "Desenvolvimento do portal da transparência",
  orgao: "Município de teste",
  municipio: "Cidade fictícia",
  publicadoEm: "2026-11-30T10:00:00",
  prazo: null,
  valor: null,
  url: "https://pncp.gov.br/app/editais/05816630000152/2026/42",
};
let raiz: string | undefined;
let painel: ReturnType<typeof criarPainel> | undefined;
async function iniciar(consultar?: typeof rodarConsulta) {
  raiz = await mkdtemp(join(tmpdir(), "mencer-pncp-test-"));
  const pasta = join(raiz, "2026-11-30", "BA");
  await mkdir(pasta, { recursive: true });
  const legado = {
    uf: filtros.uf,
    dias: filtros.dias,
    modalidades: filtros.modalidades,
    objetos: filtros.objetos,
  };
  await writeFile(
    join(pasta, "resultados.json"),
    JSON.stringify({
      coletadoEm: "2026-11-30T12:00:00Z",
      filtros: legado,
      itens: [
        editais,
        {
          ...editais,
          numero: "05816630000152-1-44/2026",
          objeto: "[Portal de Compras Públicas] - Aquisição de leites e fórmulas infantis.",
        },
      ],
    }),
  );
  painel = criarPainel({ raiz, consultar });
  painel.listen(0, "127.0.0.1");
  await once(painel, "listening");
  const endereco = painel.address();
  if (!endereco || typeof endereco === "string") throw new Error("Porta de teste indisponível.");
  return "http://127.0.0.1:" + endereco.port;
}

afterEach(async () => {
  if (painel) await new Promise<void>((resolve) => painel!.close(() => resolve()));
  if (raiz) await rm(raiz, { recursive: true, force: true });
});

describe("painel local do PNCP", () => {
  it("abre o histórico e filtra compras antigas fora do escopo sem iniciar uma pesquisa", async () => {
    const consultar = vi.fn<typeof rodarConsulta>();
    const base = await iniciar(consultar);
    const response = await fetch(base + "/api/painel?dia=2026-11-30&uf=BA");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      historico: ["2026-11-30"],
      atual: { itens: [{ ...editais, habitantes: null }] },
    });
    expect(consultar).not.toHaveBeenCalled();
    expect((await fetch(base + "/api/painel?uf=../")).status).toBe(400);
  });

  it("consulta e salva o histórico do Brasil separado do da Bahia", async () => {
    const buscar = vi.fn<typeof rodarConsulta>((entrada, opcoes) =>
      rodarConsulta(entrada, {
        ...opcoes,
        agora: new Date("2026-12-01T14:00:00Z"),
        consultar: async () => [{ ...editais, uf: "SE", habitantes: null, ibge: null }],
      }),
    );
    const base = await iniciar(buscar);
    const post = (dados: object) =>
      fetch(base + "/api/consultar", {
        method: "POST",
        headers: { Origin: base, "Content-Type": "application/json" },
        body: JSON.stringify(dados),
      });
    expect((await post({ ...filtros, uf: "BR", populacaoMaxima: 50_000 })).status).toBe(400);
    expect(buscar).not.toHaveBeenCalled();
    expect((await post({ ...filtros, uf: "BR" })).status).toBe(200);
    expect(await (await fetch(base + "/api/painel?uf=BR")).json()).toMatchObject({
      ufs: expect.arrayContaining(["BR", "BA"]),
      historico: ["2026-12-01"],
      atual: { filtros: { uf: "BR" }, itens: [{ uf: "SE" }] },
    });
    expect(await (await fetch(base + "/api/painel?uf=BA")).json()).toMatchObject({
      historico: ["2026-11-30"],
    });
  });

  it("aplica o perfil de primeiro cliente e preserva o histórico normal da Bahia", async () => {
    const buscar = vi.fn<typeof rodarConsulta>();
    buscar.mockImplementation((entrada, opcoes) =>
      rodarConsulta(entrada, {
        ...opcoes,
        agora: new Date("2026-11-30T14:00:00Z"),
        consultar: async () => [
          {
            ...editais,
            objeto: "Implantação de e-SIC",
            valor: 20_000,
            uf: "BA",
            habitantes: 12_000,
            ibge: null,
          },
        ],
      }),
    );
    const base = await iniciar(buscar);
    const resp = await fetch(base + "/api/consultar", {
      method: "POST",
      headers: { Origin: base, "Content-Type": "application/json" },
      body: JSON.stringify({ ...filtros, uf: "SP", perfil: "primeiro-cliente" }),
    });
    expect(resp.status).toBe(200);
    expect(buscar.mock.calls[0]?.[0]).toMatchObject({
      uf: "BA",
      modalidades: [8],
      valorMin: 15_000,
      valorMax: 65_000,
    });
    const dados = async (query: string) => (await fetch(base + "/api/painel?" + query)).json();
    expect(await dados("uf=BA&perfil=primeiro-cliente")).toMatchObject({
      atual: { itens: [{ objeto: "Implantação de e-SIC" }] },
    });
    expect(await dados("uf=BA")).toMatchObject({ atual: { itens: [editais] } });
  });

  it("permite acompanhar uma consulta em outra requisição enquanto a rodada está ativa", async () => {
    const iniciou = Promise.withResolvers<void>();
    const liberar = Promise.withResolvers<void>();
    const base = await iniciar(async (_filtros, opcoes) => {
      opcoes?.informarProgresso?.({ modalidade: 8, pagina: 2, totalPaginas: 5, oportunidades: 1 });
      iniciou.resolve();
      await liberar.promise;
      return { itens: [], assunto: "", resumo: "", pasta: "" };
    });
    const post = fetch(base + "/api/consultar", {
      method: "POST",
      headers: { Origin: base, "Content-Type": "application/json" },
      body: JSON.stringify(filtros),
    });
    await iniciou.promise;
    try {
      const progresso = await fetch(base + "/api/progresso");
      expect(await progresso.json()).toMatchObject({
        consulta: {
          uf: "BA",
          situacao: "consultando",
          pagina: { modalidade: 8, pagina: 2, totalPaginas: 5, oportunidades: 1 },
        },
      });
    } finally {
      liberar.resolve();
    }
    expect((await post).status).toBe(200);
    expect(await (await fetch(base + "/api/progresso")).json()).toMatchObject({
      consulta: { situacao: "concluida", total: 0 },
    });
  });

  it("aceita o formulário local, guarda a saída e mantém a rodada após uma falha", async () => {
    let falha = false;
    const buscar = vi.fn<typeof rodarConsulta>(async (entrada, opcoes) => {
      return rodarConsulta(entrada, {
        ...opcoes,
        agora: new Date("2026-12-01T14:00:00Z"),
        consultar: async () => {
          if (falha) throw new Error("Falha controlada no PNCP");
          return [
            {
              ...editais,
              numero: "05816630000152-1-43/2026",
              url: "https://pncp.gov.br/app/editais/05816630000152/2026/43",
              habitantes: null,
              uf: "BA",
              ibge: null,
            },
          ];
        },
      });
    });
    const base = await iniciar(buscar);
    const post = (origem: string) =>
      fetch(base + "/api/consultar", {
        method: "POST",
        headers: { Origin: origem, "Content-Type": "application/json" },
        body: JSON.stringify(filtros),
      });
    expect((await post("https://exemplo.test")).status).toBe(403);
    expect((await post(base)).status).toBe(200);
    falha = true;
    expect((await post(base)).status).toBe(502);
    const atual = await (await fetch(base + "/api/painel")).json();
    expect(atual).toMatchObject({
      historico: ["2026-12-01", "2026-11-30"],
      atual: { itens: [{ numero: "05816630000152-1-43/2026", novo: true }] },
    });
  });
});
