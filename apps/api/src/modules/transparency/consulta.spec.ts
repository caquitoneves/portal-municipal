import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { exerciciosD1, remessaD1 } from "../../../scripts/demo-siga.ts";
import {
  ConsultaInvalida,
  consultar,
  exportarCsv,
  exportarJson,
  type PublishedScope,
} from "./consulta.ts";
import { decodeSigaLoad } from "./importers/siga-load.ts";
import { publicPublication, type Publication } from "./model.ts";

const fixtures = new URL("../../../test/fixtures/d1-siga-105/", import.meta.url);
const scopes = [
  { managementUnit: "9001", period: "202512" },
  { managementUnit: "9001", period: "202601" },
];

/** Amostra fictícia, com credor pessoa física para conferir a busca mascarada. */
function amostra(ajuste?: (empenho: Buffer) => void): PublishedScope[] {
  const files = readdirSync(fixtures)
    .filter((f) => f.endsWith(".txt"))
    .map((f) => {
      const bytes = readFileSync(new URL(f, fixtures));
      if (f.startsWith("Empenho-")) {
        bytes.write("12345678900   ", 164 + 442, "ascii");
        bytes.write("1", 164 + 456, "ascii");
        ajuste?.(bytes);
      }
      return bytes;
    });
  return decodeSigaLoad(files, scopes)
    .map(publicPublication)
    .map((payload, i) => ({ payload, publishedAt: new Date(Date.UTC(2026, 11, 1, 18, 30 + i)) }));
}

describe("consulta pública do D1", () => {
  it("receitas: previsão acumulada da última competência e arrecadação somada no período", () => {
    const r = consultar("receitas", amostra(), { exercicio: "2025" });
    expect(r.linhas).toEqual([
      {
        unidadeGestora: "9001",
        natureza: { codigo: "111250010000000000", descricao: "Receita de demonstração" },
        previsaoInicial: 10_000_000,
        previsaoAtualizada: 10_500_000,
        arrecadado: 8_400_000,
      },
    ]);
    expect(r.meta).toMatchObject({
      exercicio: "2025",
      exercicios: ["2026", "2025"],
      competencias: ["202512"],
      publicadoEm: "2026-12-01T18:30:00.000Z",
      ficticio: true,
    });
  });

  it("usa o exercício mais recente por padrão e mantém o pagamento no mês em que ocorreu", () => {
    const r = consultar("despesas", amostra(), {});
    expect(r.meta.exercicio).toBe("2026");
    expect(r.meta.competencias).toEqual(["202601"]);
    expect(r.linhas).toEqual([
      expect.objectContaining({
        exercicioEmpenho: "2025",
        empenhado: 0,
        liquidado: 0,
        pago: 600_000,
      }),
    ]);
  });

  it("despesas: código e descrição de órgão, unidade, função, categoria, grupo, elemento e fonte", () => {
    const r = consultar("despesas", amostra(), { exercicio: "2025" });
    expect(r.linhas).toEqual([
      {
        unidadeGestora: "9001",
        orgao: { codigo: "0010", descricao: "Prefeitura Municipal de Demonstração" },
        unidadeOrcamentaria: { codigo: "0101", descricao: "Secretaria de Administração" },
        funcao: { codigo: "04", descricao: "Administração" },
        subfuncao: { codigo: "122", descricao: "Administração Geral" },
        categoria: { codigo: "3", descricao: "Despesas Correntes" },
        grupo: { codigo: "3", descricao: "Outras Despesas Correntes" },
        elemento: { codigo: "33903000", descricao: "Material de consumo" },
        fonte: { codigo: "1500", descricao: "Recursos não vinculados de impostos" },
        exercicioEmpenho: "2025",
        empenhado: 1_000_000,
        liquidado: 700_000,
        pago: 0,
      },
    ]);
    expect(r.meta.opcoes.orgaos).toEqual([
      { codigo: "0010", descricao: "Prefeitura Municipal de Demonstração" },
    ]);
  });

  it("reproduz a série 2022 a 2025 e concilia o empenho de 2025 pago em janeiro de 2026", () => {
    const series = exerciciosD1.flatMap((exercicio) => {
      const { files, scopes } = remessaD1(exercicio);
      return decodeSigaLoad(
        files.map((file) => file.bytes),
        scopes,
      ).map(publicPublication);
    });
    expect(series.map(({ period }) => period)).toEqual([
      "202212",
      "202312",
      "202412",
      "202512",
      "202601",
    ]);
    const published = series.map((payload) => ({
      payload,
      publishedAt: new Date("2026-12-01T12:00:00Z"),
    }));
    const descriptions = exerciciosD1.map((year) => {
      const resposta = consultar("despesas", published, { exercicio: year });
      expect(resposta.linhas).toHaveLength(1);
      return resposta.linhas[0]?.subfuncao;
    });
    expect(descriptions).toEqual([
      { codigo: "361", descricao: "Ensino Fundamental" },
      { codigo: "301", descricao: "Atenção Básica" },
      { codigo: "365", descricao: "Educação Infantil" },
      { codigo: "122", descricao: "Administração Geral" },
    ]);
    const [dezembro, janeiro] = series.slice(-2).map(({ expenses }) => expenses[0]!);
    expect(dezembro).toMatchObject({
      year: "2025",
      number: "42",
      committed: 1_000_000,
      settled: 700_000,
      paid: 0,
    });
    expect(janeiro).toMatchObject({
      year: "2025",
      number: "42",
      committed: 0,
      settled: 0,
      paid: 600_000,
    });
    expect({
      empenhado: dezembro!.committed + janeiro!.committed,
      liquidado: dezembro!.settled + janeiro!.settled,
      pago: dezembro!.paid + janeiro!.paid,
    }).toEqual({ empenhado: 1_000_000, liquidado: 700_000, pago: 600_000 });
  });

  it("soma o recorte filtrado inteiro no resumo, e não só a página", () => {
    expect(consultar("receitas", amostra(), { exercicio: "2025" }).meta.totais).toEqual({
      previsaoInicial: 10_000_000,
      previsaoAtualizada: 10_500_000,
      arrecadado: 8_400_000,
    });
    // Duas competências: o empenho de dezembro e o pagamento de janeiro somam
    // no exercício de cada competência, não no exercício do empenho.
    expect(consultar("despesas", amostra(), { exercicio: "2025" }).meta.totais).toEqual({
      empenhado: 1_000_000,
      liquidado: 700_000,
      pago: 0,
    });
    expect(consultar("empenhos", amostra(), {}).meta.totais).toEqual({
      empenhado: 0,
      liquidado: 0,
      pago: 600_000,
    });
    const paginaVazia = consultar("despesas", amostra(), { exercicio: "2025", pagina: 9 });
    expect(paginaVazia.meta.totais).toEqual(
      consultar("despesas", amostra(), { exercicio: "2025" }).meta.totais,
    );
  });

  it("aplica os filtros do PNTP: órgão, categoria, grupo, elemento, fonte e meses", () => {
    const base = { exercicio: "2025" };
    const total = (filtros: object) =>
      consultar("despesas", amostra(), { ...base, ...filtros }).meta.total;
    expect(total({})).toBe(1);
    expect(
      total({ orgao: "0010", categoria: "3", grupo: "3", elemento: "33903000", fonte: "1500" }),
    ).toBe(1);
    for (const fora of [
      { orgao: "0099" },
      { categoria: "4" },
      { grupo: "4" },
      { elemento: "33903900" },
      { fonte: "1600" },
    ]) {
      expect(total(fora)).toBe(0);
    }
    expect(total({ mes_inicio: 1, mes_fim: 11 })).toBe(0);
    expect(() => consultar("despesas", amostra(), { ...base, mes_inicio: 12, mes_fim: 1 })).toThrow(
      ConsultaInvalida,
    );
  });

  it("empenhos: CPF mascarado, procedimento e busca pelo identificador como aparece no site", () => {
    const busca = (credor: string) =>
      consultar("empenhos", amostra(), { exercicio: "2025", credor }).linhas;
    const [linha] = busca("***.456.789-**");
    expect(linha).toMatchObject({
      numero: "42",
      exercicio: "2025",
      documento: "***.456.789-**",
      procedimento: "6 · 01/2025",
      empenhado: 1_000_000,
    });
    expect(busca("456.789")).toHaveLength(1);
    expect(busca("fornecedor de demonstracao")).toHaveLength(1);
    expect(busca("outro credor")).toHaveLength(0);
    // O CPF completo não serve de busca: com ou sem pontuação.
    expect(() => busca("12345678900")).toThrow(ConsultaInvalida);
    expect(() => busca("123.456.789-00")).toThrow(ConsultaInvalida);
    expect(consultar("empenhos", amostra(), { exercicio: "2025", numero: "0042" }).meta.total).toBe(
      1,
    );
    expect(consultar("empenhos", amostra(), { exercicio: "2025", numero: "43" }).meta.total).toBe(
      0,
    );
  });

  it("paginação e exportação: as páginas somadas são o arquivo, na mesma ordem", () => {
    const base = amostra();
    const dezembro = base[0]!.payload;
    const muitos: Publication = {
      ...dezembro,
      expenses: Array.from({ length: 25 }, (_, i) => ({
        ...dezembro.expenses[0]!,
        number: String(i + 1),
        date: `2025-12-${String((i % 28) + 1).padStart(2, "0")}`,
      })),
    };
    const scopes = [{ ...base[0]!, payload: muitos }];
    const pagina = (n: number) =>
      consultar("empenhos", scopes, { exercicio: "2025", pagina: n }).linhas.map((l) => l.numero);
    expect(pagina(1)).toHaveLength(20);
    expect(pagina(2)).toHaveLength(5);
    const tudo = consultar("empenhos", scopes, { exercicio: "2025" }, { tudo: true });
    expect(tudo.linhas.map((l) => l.numero)).toEqual([...pagina(1), ...pagina(2)]);
    expect(tudo.meta).toMatchObject({ total: 25, pagina: 1 });
  });

  it("CSV com aviso de dado fictício, proteção contra fórmulas e sem CPF completo; JSON completo", () => {
    const formula = amostra((empenho) =>
      empenho.write('=HYPERLINK("http://x")'.padEnd(255), 164 + 106, "latin1"),
    );
    const resposta = consultar("empenhos", formula, { exercicio: "2025" }, { tudo: true });
    const csv = exportarCsv(resposta);
    const [aviso, recorte, cabecalho, linha] = csv.split("\r\n");
    expect(aviso).toContain("Dados fictícios de demonstração");
    expect(recorte).toContain("Exercício 2025");
    expect(cabecalho).toContain('"Documento do credor"');
    expect(linha).toContain(`"'=HYPERLINK(""http://x"")"`);
    expect(csv).toContain("***.456.789-**");
    expect(csv).not.toContain("12345678900");
    const json = JSON.parse(exportarJson(resposta));
    expect(json.aviso).toContain("fictícios");
    expect(json.linhas).toHaveLength(resposta.meta.total);
  });
});
