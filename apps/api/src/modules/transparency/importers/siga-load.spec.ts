import { Console } from "node:console";
import { readdirSync, readFileSync } from "node:fs";
import { Writable } from "node:stream";
import { inspect } from "node:util";
import { describe, expect, it } from "vitest";
import { CreditorCpf, publicCsv, publicJson, publicPublication } from "../model.ts";
import { decodeSigaLoad } from "./siga-load.ts";

const fixtures = new URL("../../../../test/fixtures/d1-siga-105/", import.meta.url);
const files = () =>
  readdirSync(fixtures)
    .filter((file) => file.endsWith(".txt"))
    .map((file) => [file, readFileSync(new URL(file, fixtures))] as const);

const scopes = [
  { managementUnit: "9001", period: "202512" },
  { managementUnit: "9001", period: "202601" },
];

describe("interpretação D1 do SIGA 105", () => {
  it("concilia os cinco valores da amostra e mantém o pagamento no mês em que ocorreu", () => {
    const [december, january] = decodeSigaLoad(
      files().map(([, bytes]) => bytes),
      scopes,
    );
    expect(december?.revenues).toEqual([
      {
        item: "111250010000000000",
        itemName: "Receita de demonstração",
        originalForecast: 10_000_000,
        forecast: 10_500_000,
        collected: 8_400_000,
      },
    ]);
    expect(december?.expenses).toMatchObject([
      { number: "42", year: "2025", committed: 1_000_000, settled: 700_000, paid: 0 },
    ]);
    // Classificação funcional e descrições dos catálogos da remessa (Orgao, UnidOrca, EspDesp, Fonte).
    expect(december?.expenses[0]).toMatchObject({
      function: "04",
      subfunction: "122",
      agencyName: "Prefeitura Municipal de Demonstração",
      budgetUnitName: "Secretaria de Administração",
      elementName: "Material de consumo",
      fundingSourceName: "Recursos não vinculados de impostos",
    });
    expect(january?.expenses).toMatchObject([
      { number: "42", year: "2025", committed: 0, settled: 0, paid: 600_000 },
    ]);
    expect(january?.revenues).toEqual([]);
  });

  it("não repete o CPF em mensagens de erro, causas nem logs quando o empenho é recusado", () => {
    const cpf = "12345678900";
    const variantes = [cpf, "123.456.789-00"];
    // Empenho de pessoa física com o CPF no documento e também no texto do objeto.
    const comCpf = (estragar: (empenho: Buffer) => void) =>
      files().map(([name, original]) => {
        const bytes = Buffer.from(original);
        if (name.startsWith("Empenho-")) {
          bytes.write(cpf.padEnd(14), 164 + 442, "ascii");
          bytes.write("1", 164 + 456, "ascii");
          bytes.write(("Material para " + cpf).padEnd(255), 164 + 106, "latin1");
          estragar(bytes);
        }
        return bytes;
      });
    const casos: Array<[string, (empenho: Buffer) => void, string]> = [
      [
        "valor negativo",
        (b) => b.write("-000000001000000", 164 + 90, "ascii"),
        "Empenho duplicado, inválido",
      ],
      [
        "competência inválida",
        (b) => b.write("202513", 164 + 436, "ascii"),
        "Competência SIGA inválida",
      ],
      [
        "credor ausente",
        (b) => b.write(" ".repeat(50), 164 + 386, "latin1"),
        "Credor do empenho ausente",
      ],
      ["data inválida", (b) => b.write("31022025", 164 + 362, "ascii"), "Data SIGA inválida"],
    ];
    for (const [caso, estragar, esperado] of casos) {
      let falha: unknown;
      try {
        decodeSigaLoad(comCpf(estragar), scopes);
      } catch (error) {
        falha = error;
      }
      expect(falha, caso).toBeInstanceOf(Error);
      // O que um logger imprimiria: mensagem, pilha e a cadeia de causas.
      const textos = [String(falha), inspect(falha, { depth: 10 }), JSON.stringify(falha)];
      for (
        let causa = falha as Error | undefined;
        causa;
        causa = causa.cause as Error | undefined
      ) {
        textos.push(causa.message, String(causa.stack));
      }
      const tudo = textos.join("\n");
      expect(tudo, caso).toContain(esperado);
      for (const variante of variantes) expect(tudo, caso).not.toContain(variante);
    }
  });

  it("mascara CPF em CSV, JSON, mensagens e logs e exige opção explícita no uso interno", () => {
    const cpf = "12345678900";
    const masked = "***.456.789-**";
    const input = files().map(([name, bytes]) => {
      if (name.startsWith("Empenho-")) {
        bytes.write(cpf.padEnd(14), 164 + 442, "ascii");
        bytes.write("1", 164 + 456, "ascii");
        bytes.write(("Credor fictício " + cpf).padEnd(50), 164 + 386, "latin1");
      }
      return bytes;
    });
    const canonical = decodeSigaLoad(input, scopes);
    const credential = canonical[0]!.expenses[0]!.cpf!;
    expect(credential.forInternalUse({ unmasked: true })).toBe(cpf);
    // @ts-expect-error O parâmetro de acesso interno é obrigatório.
    expect(() => credential.forInternalUse()).toThrow("Acesso interno explícito");
    const published = canonical.map(publicPublication);
    expect(published[0]?.expenses[0]?.creditorDocument).toBe(masked);
    expect(JSON.stringify(canonical)).not.toContain(cpf);

    const bypass = structuredClone(published);
    bypass[0]!.expenses[0]!.creditorDocument = cpf;
    for (const content of [publicJson(bypass), publicCsv(bypass, "empenhos")]) {
      expect(content).toContain(masked);
      expect(content).not.toContain(cpf);
    }

    let logs = "";
    const output = new Writable({
      write(chunk, _encoding, done) {
        logs += chunk.toString();
        done();
      },
    });
    const logger = new Console(output);
    logger.error("Carga rejeitada", credential);
    try {
      new CreditorCpf("X" + cpf);
      throw new Error("O teste deveria obter uma rejeição");
    } catch (error) {
      expect(String(error)).toContain("CPF do credor inválido");
      expect(String(error)).not.toContain(cpf);
      logger.error(error);
    }
    expect(logs).toContain("CPF do credor inválido");
    expect(logs).not.toContain(cpf);
  });
});
