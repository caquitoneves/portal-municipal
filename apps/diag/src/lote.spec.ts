import { describe, expect, it } from "vitest";
import { executarLote, montarResumoLote, parseArquivoLote, type AlvoLote } from "./lote.ts";

describe("parseArquivoLote", () => {
  it("lê ibge e url com ';', URL vazia vira ausente, ignora BOM, comentários e linhas em branco", () => {
    const alvos = parseArquivoLote(
      String.fromCharCode(0xfeff) +
        "ibge;url\r\n# pilotos\r\n2924306;\r\n\r\n2930808;https://www.soutosoares.ba.gov.br\r\n",
    );

    expect(alvos).toEqual([
      { ibge: "2924306", url: undefined },
      { ibge: "2930808", url: "https://www.soutosoares.ba.gov.br" },
    ]);
  });

  it("aceita ',' como separador, colunas em outra ordem e só a coluna ibge", () => {
    expect(parseArquivoLote("url,ibge\nhttps://a.example.com,2924306")).toEqual([
      { ibge: "2924306", url: "https://a.example.com" },
    ]);
    expect(parseArquivoLote("IBGE\n2924306\n2900603")).toEqual([
      { ibge: "2924306", url: undefined },
      { ibge: "2900603", url: undefined },
    ]);
  });

  it("aponta a linha de um código IBGE inválido", () => {
    expect(() => parseArquivoLote("ibge\n2924306\n29243")).toThrow(/linha 3: código IBGE/);
  });

  it("rejeita URL inválida, IBGE repetido, cabeçalho sem ibge e arquivo sem alvos", () => {
    expect(() => parseArquivoLote("ibge;url\n2924306;nao-e-url")).toThrow(/URL inválida/);
    expect(() => parseArquivoLote("ibge\n2924306\n2924306")).toThrow(/repetido/);
    expect(() => parseArquivoLote("codigo\n2924306")).toThrow(/sem a coluna 'ibge'/);
    expect(() => parseArquivoLote("ibge\n")).toThrow(/sem nenhuma prefeitura/);
    expect(() => parseArquivoLote("")).toThrow(/vazio/);
  });
});

describe("executarLote", () => {
  const alvos: AlvoLote[] = [{ ibge: "2924306" }, { ibge: "2900603" }, { ibge: "2930808" }];

  it("roda um por vez, na ordem, e um erro não interrompe as demais", async () => {
    const ordem: string[] = [];
    let emAndamento = 0;

    const situacoes = await executarLote(
      alvos,
      async (alvo) => {
        emAndamento++;
        expect(emAndamento).toBe(1);
        ordem.push(alvo.ibge);
        await new Promise((r) => setTimeout(r, 5));
        emAndamento--;
        if (alvo.ibge === "2900603") throw new Error("portal fora do ar");
        return {
          municipio: `M${alvo.ibge}`,
          outDir: `out/${alvo.ibge}`,
          motivoFalhaColeta: alvo.ibge === "2930808" ? "timeout" : null,
        };
      },
      () => {},
    );

    expect(ordem).toEqual(["2924306", "2900603", "2930808"]);
    expect(situacoes.map((s) => s.situacao)).toEqual(["concluido", "erro", "coleta_incompleta"]);
  });

  it("resume o lote sem esconder erro nem coleta incompleta", () => {
    const resumo = montarResumoLote([
      { ibge: "2924306", situacao: "concluido", municipio: "Piatã/BA", outDir: "out/piata" },
      { ibge: "2900603", situacao: "erro", motivo: "portal fora do ar" },
      {
        ibge: "2930808",
        situacao: "coleta_incompleta",
        municipio: "Souto Soares/BA",
        outDir: "out/souto",
        motivo: "timeout",
      },
    ]);

    expect(resumo).toContain("Lote: 1 de 3 prefeitura(s) concluída(s).");
    expect(resumo).toContain("IBGE 2900603: erro, relatório não gerado (portal fora do ar)");
    expect(resumo).toContain(
      "Souto Soares/BA (2930808): relatório gerado, coleta do portal não concluída (timeout)",
    );
  });
});
