import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readSigaFile } from "./siga-file.js";

const fixtures = new URL("../../../../test/fixtures/d1-siga-105/", import.meta.url);
const load = (name: string) => readFileSync(new URL(name, fixtures));
const records = (name: string) => readSigaFile(load(name)).records;
const field = (row: Buffer, start: number, end: number) =>
  row
    .subarray(start, end + 1)
    .toString("latin1")
    .trim();

describe("carga sintética SIGA do D1", () => {
  it("lê cabeçalho, detalhes em bytes e sequência de todos os arquivos", () => {
    const files = readdirSync(fixtures).filter((name) => name.endsWith(".txt"));
    expect(files).toHaveLength(13);
    for (const name of files) {
      expect(readSigaFile(load(name))).toMatchObject({
        table: name.split("-")[0],
        layout: "1",
        system: "SIGA",
        managementUnit: "9001",
      });
    }
    expect(field(records("UnidOrca-2025.txt")[0]!, 13, 62)).toBe("Secretaria de Administração");
  });

  it("confere os totais de controle e mantém o vínculo de pagamento entre exercícios", () => {
    const forecast = records("PrevRec-2025.txt")[0]!;
    const revision = records("AprevRec-2025-12.txt")[0]!;
    const collection = records("RecArrec-2025-12.txt")[0]!;
    const reversal = records("EstorRec-2025-12.txt")[0]!;
    const commitment = records("Empenho-2025-12.txt")[0]!;
    const payment = records("PagEmp2-2026-01.txt")[0]!;
    const procurement = records("Licitaca-2025-12.txt")[0]!;

    expect(Number(field(forecast, 27, 42)) + Number(field(revision, 28, 43))).toBe(10_500_000);
    expect(Number(field(collection, 63, 78)) - Number(field(reversal, 71, 86))).toBe(8_400_000);
    expect(Number(field(commitment, 90, 105))).toBe(1_000_000);
    expect(records("LiqEmp-2025-12.txt").map((row) => Number(field(row, 27, 42)))).toEqual([
      800_000, -100_000,
    ]);
    expect(Number(field(payment, 31, 46))).toBe(600_000);
    expect(field(payment, 19, 26)).toBe("15012026");
    expect(field(payment, 27, 30)).toBe("2025");
    expect(field(payment, 110, 115)).toBe("202601");
    expect(field(payment, 9, 18)).toBe(field(commitment, 9, 18));
    expect(field(commitment, 19, 54)).toBe(field(procurement, 5, 40));
    expect(field(procurement, 483, 498)).toBe("01/2025");
  });

  it("recusa largura incorreta, versão ilegível e sequência adulterada", () => {
    const good = load("PrevRec-2025.txt").toString("latin1").split("\r\n");
    const [header, row, footer] = good as [string, string, string];
    const invalid = (lines: string[]) => Buffer.from(lines.join("\r\n"), "latin1");
    expect(() => readSigaFile(invalid([header, row.slice(1), footer]))).toThrow(/largura/);
    expect(() =>
      readSigaFile(invalid([header.slice(0, 34) + " 105" + header.slice(38), row, footer])),
    ).toThrow(/versão/);
    expect(() => readSigaFile(invalid([header, row, footer.slice(0, -1) + "4"]))).toThrow(
      /sequência/,
    );
    expect(() => readSigaFile(invalid([header, row]))).toThrow(/Rodapé/);
  });
});
