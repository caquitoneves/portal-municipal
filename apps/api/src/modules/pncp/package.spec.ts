import { describe, expect, it } from "vitest";
import { type PncpForm } from "@portal/contracts";
import { validatePncpPackage } from "./package.ts";

const bytes = Buffer.from("%PDF-1.7\n%%EOF").toString("base64");
const form: PncpForm = {
  cnpj: "DEMODEMODEMO56",
  buyingUnit: "1010",
  number: "001",
  year: 2026,
  process: "001/2026",
  subject: "Material fictício",
  opening: "2026-12-01T08:00:00",
  closing: "2026-12-12T12:00:00",
  modality: "dispensa",
  sourceId: null,
  notice: { name: "aviso.pdf", data: bytes },
  reference: { name: "termo.pdf", data: bytes },
  items: [
    {
      type: "M",
      description: "Papel",
      unit: "Pacote",
      quantity: "15.125",
      estimate: "20.1234",
      judgment: 1,
    },
  ],
};
describe("pacote PNCP v2.6", () => {
  it("mapeia as duas modalidades conforme os domínios oficiais", () => {
    const dispensa = validatePncpPackage(form).package;
    const pregao = validatePncpPackage({ ...form, modality: "pregao" }).package;
    expect(dispensa?.compra).toMatchObject({
      modalidadeId: 8,
      modoDisputaId: 4,
      tipoInstrumentoConvocatorioId: 2,
      amparoLegalId: 19,
    });
    expect(pregao?.compra).toMatchObject({
      modalidadeId: 6,
      modoDisputaId: 1,
      tipoInstrumentoConvocatorioId: 1,
      amparoLegalId: 1,
    });
    expect(dispensa?.documento.tipoDocumentoId).toBe(1);
    expect(pregao?.documento.tipoDocumentoId).toBe(2);
    expect(dispensa?.anexo.tipoDocumentoId).toBe(4);
    expect(dispensa?.compra.itensCompra[0]?.valorTotal).toBe(304.3664);
  });
  it("bloqueia dados e anexos ausentes, formatos inválidos e limite de dispensa", () => {
    const bad = validatePncpPackage({
      ...form,
      items: [],
      subject: "",
      notice: undefined,
      reference: { name: "falso.pdf", data: "aG9sYQ==" },
    });
    expect(bad.package).toBeNull();
    expect(bad.issues.map((issue) => issue.field)).toEqual([
      "subject",
      "items",
      "notice",
      "reference",
    ]);
    const limit = validatePncpPackage({
      ...form,
      items: [{ ...form.items[0]!, quantity: "1", estimate: "65492.11" }],
    });
    expect(limit.package).toBeNull();
    expect(limit.issues[0]?.field).toBe("items");
  });
});
