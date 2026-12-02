import { z } from "zod";

export const pncpWarning =
  "Demonstração. Os dados são fictícios. O recibo local indica que o pacote está pronto para envio ao PNCP.";
export const pncpProfiles = {
  dispensa: {
    label: "Dispensa por valor",
    legal: "Lei 14.133/2021, art. 75, II",
    instrument: 2,
    modality: 8,
    dispute: 4,
    support: 19,
    notice: 1,
  },
  pregao: {
    label: "Pregão eletrônico",
    legal: "Lei 14.133/2021, art. 28, I",
    instrument: 1,
    modality: 6,
    dispute: 1,
    support: 1,
    notice: 2,
  },
} as const;

export const pncpModality = z.enum(["dispensa", "pregao"]);
export const pncpStatus = z.enum(["draft", "validated", "queued", "simulated", "sent", "error"]);
export const pncpProcessIdSchema = z.uuid();
export const pncpDocument = z.enum(["notice", "reference"]);
const trimmed = (limit: number) => z.string().trim().max(limit);
const text = (limit: number) => trimmed(limit).min(1);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const year = z.number().int().min(2021).max(2099);
const brazilTime = z.iso
  .datetime({ local: true, precision: 0 })
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
const pdf = z.strictObject({
  name: text(160).regex(/^[^/\\]+\.pdf$/i),
  data: z.base64().max(436908),
});
const decimal = z.string().regex(/^\d{1,8}(\.\d{1,4})?$/);
const itemInput = z.strictObject({
  type: z.enum(["M", "S"]),
  description: trimmed(2048),
  quantity: trimmed(18),
  unit: trimmed(30),
  estimate: trimmed(18),
  judgment: z.union([z.literal(1), z.literal(2)]),
});
const draftFields = {
  cnpj: trimmed(14),
  buyingUnit: trimmed(20),
  number: trimmed(50),
  year,
  process: trimmed(50),
  subject: trimmed(5120),
  opening: trimmed(19),
  closing: trimmed(19),
  modality: pncpModality,
  items: z.array(itemInput).max(50),
};
export const pncpFormSchema = z.strictObject({
  ...draftFields,
  sourceId: z.uuid().nullable(),
  notice: pdf.optional(),
  reference: pdf.optional(),
});

export function validPncpCnpj(cnpj: string) {
  if (!/^[A-Z0-9]{12}\d{2}$/.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) return false;
  return [12, 13].every((end) => {
    let sum = 0;
    for (let i = 0; i < end; i++) sum += (cnpj.charCodeAt(i) - 48) * (((end - 1 - i) % 8) + 2);
    const remainder = sum % 11;
    return Number(cnpj[end]) === (remainder < 2 ? 0 : 11 - remainder);
  });
}
const purchaseJson = z.strictObject({
  codigoUnidadeCompradora: text(20),
  tipoInstrumentoConvocatorioId: z.union([z.literal(1), z.literal(2)]),
  modalidadeId: z.union([z.literal(6), z.literal(8)]),
  modoDisputaId: z.union([z.literal(1), z.literal(4)]),
  numeroCompra: text(50),
  anoCompra: year,
  numeroProcesso: text(50),
  objetoCompra: text(5120),
  srp: z.literal(false),
  dataAberturaProposta: brazilTime,
  dataEncerramentoProposta: brazilTime,
  amparoLegalId: z.union([z.literal(1), z.literal(19)]),
  itensCompra: z
    .array(
      z.strictObject({
        numeroItem: z.number().int().positive(),
        materialOuServico: z.enum(["M", "S"]),
        tipoBeneficioId: z.literal(4),
        incentivoProdutivoBasico: z.literal(false),
        descricao: text(2048),
        quantidade: z.number().positive(),
        unidadeMedida: text(30),
        valorUnitarioEstimado: z.number().nonnegative(),
        valorTotal: z.number().nonnegative(),
        criterioJulgamentoId: z.union([z.literal(1), z.literal(2)]),
        orcamentoSigiloso: z.literal(false),
        itemCategoriaId: z.literal(3),
        aplicabilidadeMargemPreferenciaNormal: z.literal(false),
        aplicabilidadeMargemPreferenciaAdicional: z.literal(false),
      }),
    )
    .min(1)
    .max(50),
});
export const pncpFileSummary = z.object({
  name: text(160),
  sha256: hash,
  bytes: z.number().int().positive(),
});
const manifestFile = pncpFileSummary.extend({
  tipoDocumentoId: z.union([z.literal(1), z.literal(2), z.literal(4)]),
});
export const pncpPackageSchema = z.object({
  cnpj: z.string().refine(validPncpCnpj),
  compra: purchaseJson,
  documento: manifestFile,
  anexo: manifestFile,
});
export const pncpIssueSchema = z.object({ field: z.string(), message: z.string() });
export const pncpReceiptSchema = z.object({
  code: z.string().regex(/^SIM-PNCP-[0-9A-F]{32}$/),
  simulatedAt: z.iso.datetime(),
  packageHash: hash,
});
export const pncpRecordSchema = z.object({
  ...draftFields,
  id: z.uuid(),
  revision: z.number().int().positive(),
  status: pncpStatus,
  sourceId: z.uuid().nullable(),
  notice: pncpFileSummary.nullable(),
  reference: pncpFileSummary.nullable(),
  package: pncpPackageSchema.nullable(),
  packageHash: hash.nullable(),
  receipt: pncpReceiptSchema.nullable(),
  issues: z.array(pncpIssueSchema),
});
export const pncpSaveSchema = z.strictObject({
  revision: z.number().int().positive(),
  process: pncpFormSchema,
});
export const pncpQueueSchema = z.strictObject({
  revision: z.number().int().positive(),
  packageHash: hash,
});
export const pncpAdminSchema = z.object({
  processes: z.array(pncpRecordSchema),
  gazette: z.array(
    z.object({ id: z.uuid(), title: z.string(), body: z.string(), year, number: z.number().int() }),
  ),
});

export const pncpProposalStatus = z.enum(["upcoming", "open", "closed"]);
export const pncpFilterSchema = z.strictObject({
  modality: pncpModality.optional(),
  year: z.coerce.number().pipe(year).optional(),
  status: pncpProposalStatus.optional(),
  query: trimmed(160).optional(),
});
export const pncpPublicRecord = z.object({
  id: z.uuid(),
  modality: pncpModality,
  number: z.string(),
  process: z.string(),
  year,
  subject: z.string(),
  opening: brazilTime,
  closing: brazilTime,
  publishedAt: z.iso.datetime(),
  status: pncpProposalStatus,
  notice: pncpFileSummary,
  reference: pncpFileSummary,
  receipt: pncpReceiptSchema,
  items: purchaseJson.shape.itensCompra,
  gazette: z.object({ year, number: z.number().int() }).nullable(),
});
export const pncpPublicSchema = z.object({ processes: z.array(pncpPublicRecord) });

export const pncpValidationSchema = pncpFormSchema
  .omit({ sourceId: true, notice: true, reference: true })
  .extend({
    cnpj: z.string().refine(validPncpCnpj, "Informe um CNPJ válido com 14 caracteres."),
    buyingUnit: text(20),
    number: text(50),
    process: text(50),
    subject: text(5120),
    opening: brazilTime,
    closing: brazilTime,
    items: z
      .array(
        itemInput.extend({
          description: text(2048),
          unit: text(30),
          quantity: decimal,
          estimate: decimal,
        }),
      )
      .min(1),
  });
export type PncpForm = z.infer<typeof pncpFormSchema>;
export type PncpIssue = z.infer<typeof pncpIssueSchema>;
export type PncpPackage = z.infer<typeof pncpPackageSchema>;
export type PncpRecord = z.infer<typeof pncpRecordSchema>;
export type PncpReceipt = z.infer<typeof pncpReceiptSchema>;
export type PncpFilter = z.infer<typeof pncpFilterSchema>;
export type PncpPublicRecord = z.infer<typeof pncpPublicRecord>;
export type PncpFileSummary = z.infer<typeof pncpFileSummary>;
