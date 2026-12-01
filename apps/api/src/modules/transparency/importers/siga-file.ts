import { z } from "zod";

const recordWidths = {
  PrevRec: 57,
  AprevRec: 64,
  RecArrec: 360,
  EstorRec: 368,
  EspRec: 204,
  EspDesp: 136,
  Orgao: 96,
  UnidOrca: 99,
  Fonte: 107,
  Licitaca: 616,
  Empenho: 500,
  LiqEmp: 77,
  PagEmp2: 142,
} as const;

const headerSchema = z.object({
  table: z.enum(Object.keys(recordWidths) as (keyof typeof recordWidths)[]),
  layout: z.literal("1"),
  system: z.literal("SIGA"),
  managementUnit: z.string().regex(/^\d{1,4}$/),
});

export function readSigaFile(bytes: Buffer) {
  // Divide em registros antes de decodificar campos. A largura do manual é em bytes.
  const lines = bytes.toString("latin1").split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();

  const header = lines[0];
  if (!header || header.length !== 162 || header[0] !== "0") {
    throw new Error("Registro 1: cabeçalho SIGA inválido.");
  }

  const metadata = headerSchema.safeParse({
    table: header.slice(1, 16).trim(),
    layout: header.slice(34, 38).trim(),
    system: header.slice(38, 48).trim(),
    managementUnit: header.slice(48, 52).trim(),
  });
  if (!metadata.success) {
    throw new Error("Registro 1: identificação, versão, sistema ou unidade gestora inválidos.");
  }

  const footer = lines.at(-1);
  if (lines.length < 2 || !footer || footer.length !== 11 || footer[0] !== "9") {
    throw new Error("Rodapé SIGA ausente ou inválido.");
  }

  const width = recordWidths[metadata.data.table];
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    if (index > 0 && index < lines.length - 1 && (line.length !== width || line[0] !== "1")) {
      throw new Error(`Registro ${index + 1}: tipo ou largura do detalhe inválidos.`);
    }

    const sequence = line.slice(-10).trim();
    if (!/^\d+$/.test(sequence) || Number(sequence) !== index + 1) {
      throw new Error(`Registro ${index + 1}: sequência inválida.`);
    }
  }

  return {
    ...metadata.data,
    records: lines.slice(1, -1).map((record) => Buffer.from(record, "latin1")),
  };
}
