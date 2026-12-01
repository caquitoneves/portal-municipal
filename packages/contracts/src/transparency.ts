import { z } from "zod";

/**
 * Carga do D1 (spec D1, seção 3): o painel envia os arquivos SIGA de uma
 * entidade e as unidades e competências declaradas; a API valida, grava em
 * staging e devolve a prévia. A publicação é uma confirmação separada.
 *
 * O órgão nunca vem no corpo nem nos parâmetros: a API usa o órgão da sessão.
 */

const hashSchema = z.string().regex(/^[0-9a-f]{64}$/);

export const transparencyScopeSchema = z.strictObject({
  managementUnit: z.string().regex(/^\d{1,4}$/),
  period: z.string().regex(/^\d{4}(?:0[1-9]|1[0-2])$/),
});

/** Um arquivo de remessa SIGA em base64; o nome só serve para o relatório. */
export const transparencyLoadFileSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .refine(
      (name) => !/[\\/]/.test(name) && [...name].every((char) => char.charCodeAt(0) >= 32),
      "Nome de arquivo sem caminho nem caracteres de controle.",
    ),
  base64: z.base64().min(4),
});

/**
 * O lote de demonstração cabe no limite padrão do corpo da API (1 MiB).
 * Remessas reais maiores ficam para a produção (M3), com envio por partes.
 */
export const transparencyLoadRequestSchema = z.strictObject({
  files: z.array(transparencyLoadFileSchema).min(1).max(40),
  scopes: z.array(transparencyScopeSchema).min(1).max(48),
});

export const transparencyTotalsSchema = z.strictObject({
  originalForecast: z.number().int(),
  forecast: z.number().int(),
  collected: z.number().int(),
  committed: z.number().int(),
  settled: z.number().int(),
  paid: z.number().int(),
});

/** Situação de cada unidade e competência diante do que já está publicado. */
export const transparencyScopeChangeSchema = z.enum(["new", "revision", "unchanged"]);

export const transparencyLoadPreviewSchema = z.strictObject({
  loadId: z.uuid(),
  loadHash: hashSchema,
  sourceHash: hashSchema,
  status: z.enum(["staged", "published"]),
  /** true quando o mesmo lote já tinha sido recebido: nada novo foi gravado. */
  reused: z.boolean(),
  createdAt: z.iso.datetime({ offset: true }),
  publishedAt: z.iso.datetime({ offset: true }).nullable(),
  files: z.array(
    z.strictObject({
      name: z.string(),
      table: z.string(),
      managementUnit: z.string(),
      records: z.number().int().nonnegative(),
    }),
  ),
  scopes: z.array(
    transparencyScopeSchema.extend({
      revenueItems: z.number().int().nonnegative(),
      expenses: z.number().int().nonnegative(),
      totals: transparencyTotalsSchema,
      change: transparencyScopeChangeSchema,
    }),
  ),
});

/** Corpo do 422: a carga foi recusada e nada foi gravado. */
export const transparencyLoadRejectionSchema = z.strictObject({
  code: z.literal("transparency.load_rejected"),
  message: z.string(),
  reasons: z.array(
    z.strictObject({
      file: z.string().nullable(),
      table: z.string().nullable(),
      record: z.number().int().positive().nullable(),
      message: z.string(),
    }),
  ),
});

/** A confirmação repete o hash da prévia que a pessoa conferiu. */
export const transparencyPublishRequestSchema = z.strictObject({
  loadHash: hashSchema,
});

export const transparencyPublishResultSchema = z.strictObject({
  loadId: z.uuid(),
  status: z.literal("published"),
  publishedAt: z.iso.datetime({ offset: true }),
  published: z.array(transparencyScopeSchema.extend({ revision: z.number().int().positive() })),
  unchanged: z.array(transparencyScopeSchema),
});

/** Pessoa da equipe do órgão; o e-mail só vem para quem tem vínculo com o órgão. */
export const transparencyActorSchema = z.strictObject({
  userId: z.uuid(),
  email: z.string().nullable(),
  /** true quando é a pessoa da sessão atual. */
  you: z.boolean(),
});

/**
 * Situação de uma carga na listagem:
 * - "staged": conferida, aguardando publicação;
 * - "published": publicada;
 * - "rejected": em staging, mas não pode mais ser publicada (uma publicação
 *   posterior das mesmas competências a superou, ou deixou de conciliar com o
 *   que está no site). É calculada na leitura: cargas recusadas no envio não
 *   são gravadas.
 */
export const transparencyLoadStatusSchema = z.enum(["staged", "published", "rejected"]);

export const transparencyLoadSummarySchema = z.strictObject({
  loadId: z.uuid(),
  status: transparencyLoadStatusSchema,
  /** Motivo de uma carga "rejected". */
  rejection: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  createdBy: transparencyActorSchema,
  publishedAt: z.iso.datetime({ offset: true }).nullable(),
  publishedBy: transparencyActorSchema.nullable(),
  files: z.number().int().nonnegative(),
  scopes: z.array(transparencyScopeSchema),
  /** Soma das competências da carga. */
  totals: transparencyTotalsSchema,
});

export const transparencyLoadListSchema = z.array(transparencyLoadSummarySchema);

/** Filtro da listagem: pendentes (staging e superadas), publicadas ou todas. */
export const transparencyLoadListQuerySchema = z.strictObject({
  situacao: z.enum(["pendentes", "publicadas", "todas"]).default("todas"),
});

export type TransparencyScope = z.infer<typeof transparencyScopeSchema>;
export type TransparencyActor = z.infer<typeof transparencyActorSchema>;
export type TransparencyLoadStatus = z.infer<typeof transparencyLoadStatusSchema>;
export type TransparencyLoadSummary = z.infer<typeof transparencyLoadSummarySchema>;
export type TransparencyLoadListQuery = z.infer<typeof transparencyLoadListQuerySchema>;
export type TransparencyLoadRequest = z.infer<typeof transparencyLoadRequestSchema>;
export type TransparencyTotals = z.infer<typeof transparencyTotalsSchema>;
export type TransparencyLoadPreview = z.infer<typeof transparencyLoadPreviewSchema>;
export type TransparencyLoadRejection = z.infer<typeof transparencyLoadRejectionSchema>;
export type TransparencyPublishRequest = z.infer<typeof transparencyPublishRequestSchema>;
export type TransparencyPublishResult = z.infer<typeof transparencyPublishResultSchema>;
