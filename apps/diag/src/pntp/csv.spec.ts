import { describe, expect, it } from "vitest";
import { parseDelimitedText } from "./csv.ts";

describe("parseDelimitedText", () => {
  it("separa campos simples por ponto e virgula", () => {
    const linhas = parseDelimitedText("a;b;c\r\nd;e;f\r\n", ";");

    expect(linhas).toEqual([
      ["a", "b", "c"],
      ["d", "e", "f"],
    ]);
  });

  it("preserva o delimitador dentro de um campo entre aspas (caso real: Camara de Uchoa)", () => {
    const linha = '10930;Camara Municipal de Uchoa;"https://x.com/app?siteid=31;clienteid=11"';
    const [colunas] = parseDelimitedText(linha, ";");

    expect(colunas).toEqual([
      "10930",
      "Camara Municipal de Uchoa",
      "https://x.com/app?siteid=31;clienteid=11",
    ]);
  });

  it("preserva quebra de linha dentro de um campo entre aspas (caso real: Camara de Dario Meira)", () => {
    const texto =
      '7099;Camara de Dario Meira;"https://www.dariomeira.ba.leg.br/\r\nhttps://www.camaradariomeira.ba.gov.br/"\r\n1530;Prefeitura de Dario Meira;https://www.dariomeira.ba.gov.br/\r\n';
    const linhas = parseDelimitedText(texto, ";");

    expect(linhas).toHaveLength(2);
    expect(linhas[0]![2]).toBe(
      "https://www.dariomeira.ba.leg.br/\r\nhttps://www.camaradariomeira.ba.gov.br/",
    );
    expect(linhas[1]).toEqual([
      "1530",
      "Prefeitura de Dario Meira",
      "https://www.dariomeira.ba.gov.br/",
    ]);
  });

  it("decodifica aspas duplicadas como uma aspa literal", () => {
    const [colunas] = parseDelimitedText('"disse ""ola""";b', ";");

    expect(colunas).toEqual(['disse "ola"', "b"]);
  });

  it("ignora linhas em branco no final do arquivo", () => {
    const linhas = parseDelimitedText("a;b\r\n\r\n", ";");

    expect(linhas).toEqual([["a", "b"]]);
  });
});
