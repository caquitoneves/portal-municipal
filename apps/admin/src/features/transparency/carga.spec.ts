import { describe, expect, it } from "vitest";
import {
  competenciaLegivel,
  competencias,
  contagem,
  escoposDeclarados,
  lerCabecalho,
  mesParaCompetencia,
  paraBase64,
  pessoa,
  podeCarregar,
  podePublicar,
  reais,
} from "./carga.ts";

describe("lista de cargas", () => {
  it("resume as competências por unidade gestora", () => {
    expect(
      competencias([
        { managementUnit: "9001", period: "202512" },
        { managementUnit: "9001", period: "202601" },
        { managementUnit: "9002", period: "202512" },
      ]),
    ).toBe("dez/2025 e jan/2026 (unidade 9001); dez/2025 (unidade 9002)");
  });

  it("mostra Você, o e-mail da equipe ou um texto neutro sem vínculo", () => {
    const userId = "01a232d4-5b10-7d4f-8eda-2a16f6918921";
    expect(pessoa({ userId, email: "editora@example.test", you: true })).toBe("Você");
    expect(pessoa({ userId, email: "editora@example.test", you: false })).toBe(
      "editora@example.test",
    );
    expect(pessoa({ userId, email: null, you: false })).toBe("Pessoa da equipe");
  });
});

/** Cabeçalho SIGA de 162 posições: tabela em 1–15, unidade gestora em 48–51. */
function cabecalho(tabela: string, unidade: string) {
  const linha = ("0" + tabela.padEnd(15) + " ".repeat(32) + unidade.padEnd(4)).padEnd(162);
  return new TextEncoder().encode(linha + "\r\n1detalhe\r\n");
}

describe("carga de transparência no painel", () => {
  it("lê tabela e unidade do cabeçalho SIGA e ignora o que não é SIGA", () => {
    expect(lerCabecalho(cabecalho("Empenho", "9001"))).toEqual({
      tabela: "Empenho",
      unidade: "9001",
    });
    expect(lerCabecalho(new TextEncoder().encode("qualquer coisa\n"))).toBeNull();
    expect(lerCabecalho(cabecalho("Empenho", "ABCD"))).toBeNull();
  });

  it("converte bytes em base64 igual ao Node, inclusive acima de um bloco", () => {
    const bytes = new Uint8Array(70_000).map((_, i) => i % 251);
    expect(paraBase64(bytes)).toBe(Buffer.from(bytes).toString("base64"));
  });

  it("converte o campo de mês na competência SIGA e de volta em texto legível", () => {
    expect(mesParaCompetencia("2025-12")).toBe("202512");
    expect(mesParaCompetencia("2025-13")).toBeNull();
    expect(mesParaCompetencia("")).toBeNull();
    expect(competenciaLegivel("202601")).toBe("jan/2026");
  });

  it("concorda singular e plural nas contagens", () => {
    expect(contagem(1, "empenho", "empenhos")).toBe("1 empenho");
    expect(contagem(0, "empenho", "empenhos")).toBe("0 empenhos");
    expect(contagem(13, "arquivo escolhido", "arquivos escolhidos")).toBe("13 arquivos escolhidos");
  });

  it("formata centavos em reais com vírgula decimal", () => {
    expect(reais(10_500_000).replace(/\s/g, " ")).toBe("R$ 105.000,00");
  });

  it("valida as linhas de unidade e competência antes de enviar", () => {
    const linha = (unidade: string, mes: string, chave = 1) => ({ chave, unidade, mes });
    expect(escoposDeclarados([linha("9001", "2025-12"), linha("9001", "2026-01", 2)])).toEqual({
      escopos: [
        { managementUnit: "9001", period: "202512" },
        { managementUnit: "9001", period: "202601" },
      ],
    });
    expect(escoposDeclarados([linha("9001", "")])).toEqual({
      erro: "Linha 1: informe a unidade gestora (até 4 dígitos) e a competência.",
    });
    expect(escoposDeclarados([linha("9001", "2025-12"), linha("9001", "2025-12", 2)])).toEqual({
      erro: "A mesma unidade e competência aparece mais de uma vez.",
    });
    expect(escoposDeclarados([])).toEqual({ erro: "Declare ao menos uma unidade e competência." });
  });

  it("segue os papéis da API: editor carrega, publicador publica, administração faz os dois", () => {
    expect([podeCarregar("editor"), podePublicar("editor")]).toEqual([true, false]);
    expect([podeCarregar("publicador"), podePublicar("publicador")]).toEqual([false, true]);
    expect([podeCarregar("admin"), podePublicar("admin")]).toEqual([true, true]);
    expect([podeCarregar("implantacao"), podePublicar("implantacao")]).toEqual([true, true]);
  });
});
