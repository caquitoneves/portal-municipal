import { describe, expect, it } from "vitest";
import {
  dataBrasilia,
  dataCurtaBrasilia,
  linhaFornecedores,
  nomeDoItem,
  situacaoPorExtenso,
} from "./rotulos.ts";

describe("nomeDoItem: nome legível e critério do PNTP", () => {
  it("instrumentos, RREO e RGF", () => {
    expect(nomeDoItem("ldo:exercicio_vigente")).toBe("11.9 — LDO do exercício vigente");
    expect(nomeDoItem("loa:exercicio_vigente")).toBe("11.10 — LOA do exercício vigente");
    expect(nomeDoItem("ppa:exercicio_vigente")).toBe("11.8 — PPA vigente");
    expect(nomeDoItem("rreo:atualidade")).toBe("11.6 — RREO: atualidade");
    expect(nomeDoItem("rreo:serie_historica")).toBe("11.6 — RREO: série histórica");
    expect(nomeDoItem("rreo:anexos")).toBe("11.6 — RREO: anexos");
    expect(nomeDoItem("rgf:atualidade")).toBe("11.5 — RGF: atualidade");
  });

  it("páginas e atalhos quebrados", () => {
    expect(nomeDoItem("pagina:e_sic")).toBe("12.3 — e-SIC: página");
    expect(nomeDoItem("pagina:ldo")).toBe("11.9 — LDO: página da seção");
    expect(nomeDoItem("atalho:receitas")).toBe("3.1 — Receitas: link quebrado para a página");
  });

  it("itens sem critério próprio ficam só com o nome, e código desconhecido não some", () => {
    expect(nomeDoItem("menu_transparencia")).toBe("Links do menu de transparência");
    expect(nomeDoItem("algo:novo")).toBe("algo:novo");
  });
});

describe("situacaoPorExtenso", () => {
  it("escreve as quatro situações por extenso", () => {
    expect(situacaoPorExtenso("atende")).toBe("atende");
    expect(situacaoPorExtenso("nao_atende")).toBe("não atende");
    expect(situacaoPorExtenso("parcial")).toBe("parcial");
    expect(situacaoPorExtenso("nao_verificado")).toBe("não verificado");
  });
});

describe("datas no horário de Brasília", () => {
  it("evidência coletada às 01:03 UTC de 30/11 é 22:03 de 29/11 em Brasília", () => {
    expect(dataBrasilia("2026-11-30T01:03:18.818Z")).toBe("29/11/2026, 22:03");
  });

  it("data do rodapé", () => {
    expect(dataCurtaBrasilia("2026-11-29")).toBe("29/11/2026");
  });

  it("texto que não é data fica como veio", () => {
    expect(dataBrasilia("ontem")).toBe("ontem");
  });
});

describe("linhaFornecedores", () => {
  it("lista fornecedor e papel numa linha, sem repetir", () => {
    expect(
      linhaFornecedores([
        { nome: "Fator Sistemas", papel: "transparência" },
        { nome: "IPM", papel: "e-SIC" },
        { nome: "IPM", papel: "e-SIC" },
      ]),
    ).toBe("Fornecedores: Fator Sistemas (transparência), IPM (e-SIC).");
  });

  it("sem fornecedor reconhecido, diz isso", () => {
    expect(linhaFornecedores([])).toBe(
      "Fornecedores: nenhum fornecedor conhecido foi identificado no portal.",
    );
  });
});
