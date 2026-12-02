import { z } from "zod";

export const gazetteKinds = {
  law: "Lei",
  decree: "Decreto",
  ordinance: "Portaria",
  procurement: "Aviso de licitação",
  contract: "Extrato de contrato",
  personnel: "Ato de pessoal",
  errata: "Errata",
} as const;
export const gazetteKindSchema = z.enum(
  Object.keys(gazetteKinds) as [keyof typeof gazetteKinds, ...(keyof typeof gazetteKinds)[]],
);
export const gazetteWarning =
  "Edição de demonstração. PDF sem assinatura ICP-Brasil ou carimbo do tempo. A ativação em produção depende de lei municipal e da contratação da ACT.";

export const gazetteHashSchema = z.string().regex(/^[0-9a-f]{64}$/);
export const gazetteReferenceSchema = z.object({
  year: z.number().int().min(2000).max(9999),
  number: z.number().int().positive(),
});
export const gazetteActInputSchema = z
  .strictObject({
    kind: gazetteKindSchema,
    department: z.string().trim().min(2).max(160),
    title: z.string().trim().min(3).max(220),
    body: z.string().trim().min(3).max(16000),
    correctionOf: z.uuid().nullable(),
  })
  .refine((input) => (input.kind === "errata") === (input.correctionOf !== null), {
    message: "Indique a edição original somente para uma errata.",
    path: ["correctionOf"],
  });

const actSnapshot = z.object({
  id: z.uuid(),
  kind: gazetteKindSchema,
  department: z.string(),
  title: z.string(),
  body: z.string(),
  correctionOf: z.uuid().nullable(),
});
export const gazetteActSchema = actSnapshot.extend({
  state: z.enum(["draft", "submitted", "approved"]),
  revision: z.number().int().positive(),
  used: z.boolean(),
});
export const gazetteEditActSchema = z.strictObject({
  revision: z.number().int().positive(),
  act: gazetteActInputSchema,
});
export const gazetteActActionSchema = z.strictObject({
  action: z.enum(["submit", "approve"]),
  revision: z.number().int().positive(),
});
const actIds = z
  .array(z.uuid())
  .min(1)
  .max(25)
  .refine((ids) => new Set(ids).size === ids.length, "Cada matéria entra uma vez por edição.");
export const gazetteAssemblySchema = z.strictObject({ actIds });
export const gazetteConfirmationSchema = gazetteAssemblySchema.extend({
  previewHash: gazetteHashSchema,
  confirm: z.literal(true),
});

export const gazetteSnapshotSchema = gazetteReferenceSchema.extend({
  id: z.uuid(),
  date: z.iso.date(),
  organization: z.string(),
  acts: z.array(actSnapshot).min(1),
});
export const gazettePreviewSchema = z.object({
  edition: gazetteSnapshotSchema.omit({ id: true }),
  previewHash: gazetteHashSchema,
});
export const gazettePublishedSchema = gazetteSnapshotSchema.extend({
  hash: gazetteHashSchema,
  publishedAt: z.iso.datetime(),
  erratas: z.array(gazetteReferenceSchema.extend({ id: z.uuid() })),
  originals: z.array(gazetteReferenceSchema.extend({ id: z.uuid() })),
});
export const gazetteArchiveSchema = z.object({
  latest: gazettePublishedSchema.nullable(),
  editions: z.array(gazettePublishedSchema),
  hasMore: z.boolean(),
});
export const gazetteAdminSchema = z.object({
  acts: z.array(gazetteActSchema),
  pending: gazetteReferenceSchema.extend({ id: z.uuid() }).nullable(),
  published: z.array(gazetteReferenceSchema.extend({ id: z.uuid() })),
});
export const gazetteQuerySchema = z.strictObject({
  date: z.iso.date().optional(),
  number: z.coerce.number().int().positive().max(2147483647).optional(),
  kind: gazetteKindSchema.optional(),
  query: z.string().trim().max(160).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});
export const gazetteVerificationSchema = z.object({
  edition: gazettePublishedSchema,
  intact: z.boolean(),
  matches: z.boolean().nullable(),
});

export const gazetteReceiptSchema = z.object({ id: z.uuid() });

export type GazetteAct = z.infer<typeof gazetteActSchema>;
export type GazettePreview = z.infer<typeof gazettePreviewSchema>;
export type GazetteActInput = z.infer<typeof gazetteActInputSchema>;
export type GazetteSnapshot = z.infer<typeof gazetteSnapshotSchema>;
export type GazettePublished = z.infer<typeof gazettePublishedSchema>;
