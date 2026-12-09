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

/* ---------------------------------------------------------------------------
 * Consulta pública do D1 (spec D1, seção 4; Cartilha PNTP 2026 3.1, 4.1, 4.2, 4.3)
 * ------------------------------------------------------------------------- */

export const transparencySectionSchema = z.enum(["receitas", "despesas", "empenhos"]);

/** Campos vazios de formulário (GET) contam como filtro ausente. */
const opcional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((valor) => (valor === "" ? undefined : valor), schema.optional());

export const publicTransparencyQuerySchema = z.strictObject({
  exercicio: opcional(z.string().regex(/^\d{4}$/)),
  mes_inicio: opcional(z.coerce.number().int().min(1).max(12)),
  mes_fim: opcional(z.coerce.number().int().min(1).max(12)),
  orgao: opcional(z.string().regex(/^\d{1,4}$/)),
  categoria: opcional(z.string().regex(/^\d$/)),
  grupo: opcional(z.string().regex(/^\d$/)),
  elemento: opcional(z.string().regex(/^\d{8}$/)),
  fonte: opcional(z.string().regex(/^\d{1,4}$/)),
  numero: opcional(z.string().regex(/^\d{1,10}$/)),
  /** Nome ou identificador como aparece no site (CPF mascarado ou CNPJ). */
  credor: opcional(z.string().trim().min(2).max(80)),
  pagina: opcional(z.coerce.number().int().min(1).max(10_000)),
  formato: opcional(z.enum(["json", "csv"])),
});

const codigoSchema = z.strictObject({ codigo: z.string(), descricao: z.string().nullable() });

export const publicRevenueRowSchema = z.strictObject({
  unidadeGestora: z.string(),
  natureza: codigoSchema,
  previsaoInicial: z.number().int(),
  previsaoAtualizada: z.number().int(),
  arrecadado: z.number().int(),
});

export const publicExpenseRowSchema = z.strictObject({
  unidadeGestora: z.string(),
  orgao: codigoSchema,
  unidadeOrcamentaria: codigoSchema,
  funcao: codigoSchema.nullable(),
  subfuncao: codigoSchema.nullable(),
  categoria: codigoSchema,
  grupo: codigoSchema,
  elemento: codigoSchema,
  fonte: codigoSchema,
  /** Exercício de origem do empenho (pagamento de restos a pagar fica no ano em que ocorreu). */
  exercicioEmpenho: z.string(),
  empenhado: z.number().int(),
  liquidado: z.number().int(),
  pago: z.number().int(),
});

export const publicCommitmentRowSchema = z.strictObject({
  unidadeGestora: z.string(),
  numero: z.string(),
  exercicio: z.string(),
  data: z.iso.date(),
  credor: z.string(),
  /** CPF sempre mascarado; CNPJ completo. */
  documento: z.string().nullable(),
  objeto: z.string(),
  procedimento: z.string().nullable(),
  orgao: codigoSchema,
  elemento: codigoSchema,
  fonte: codigoSchema,
  empenhado: z.number().int(),
  liquidado: z.number().int(),
  pago: z.number().int(),
});

/** Somas de todas as linhas do recorte filtrado (não só da página), em centavos. */
export const publicRevenueTotalsSchema = z.strictObject({
  previsaoInicial: z.number().int(),
  previsaoAtualizada: z.number().int(),
  arrecadado: z.number().int(),
});
export const publicExpenseTotalsSchema = z.strictObject({
  empenhado: z.number().int(),
  liquidado: z.number().int(),
  pago: z.number().int(),
});

export const publicTransparencyMetaSchema = z.strictObject({
  secao: transparencySectionSchema,
  exercicio: z.string().nullable(),
  exercicios: z.array(z.string()),
  mesInicio: z.number().int(),
  mesFim: z.number().int(),
  /** Competências com dados no recorte (aaaamm); as demais não têm carga publicada. */
  competencias: z.array(z.string()),
  /** Data e hora da publicação mais recente entre as competências do recorte. */
  publicadoEm: z.iso.datetime({ offset: true }).nullable(),
  origem: z.string(),
  ficticio: z.boolean(),
  total: z.number().int().nonnegative(),
  pagina: z.number().int().positive(),
  paginas: z.number().int().nonnegative(),
  porPagina: z.number().int().positive(),
  totais: z.union([publicRevenueTotalsSchema, publicExpenseTotalsSchema]),
  opcoes: z.strictObject({
    orgaos: z.array(codigoSchema),
    elementos: z.array(codigoSchema),
    fontes: z.array(codigoSchema),
  }),
});

export const publicTransparencyResponseSchema = z.discriminatedUnion("secao", [
  z.strictObject({
    secao: z.literal("receitas"),
    meta: publicTransparencyMetaSchema,
    linhas: z.array(publicRevenueRowSchema),
  }),
  z.strictObject({
    secao: z.literal("despesas"),
    meta: publicTransparencyMetaSchema,
    linhas: z.array(publicExpenseRowSchema),
  }),
  z.strictObject({
    secao: z.literal("empenhos"),
    meta: publicTransparencyMetaSchema,
    linhas: z.array(publicCommitmentRowSchema),
  }),
]);

export type TransparencySection = z.infer<typeof transparencySectionSchema>;
export type PublicTransparencyQuery = z.infer<typeof publicTransparencyQuerySchema>;
export type PublicRevenueRow = z.infer<typeof publicRevenueRowSchema>;
export type PublicExpenseRow = z.infer<typeof publicExpenseRowSchema>;
export type PublicCommitmentRow = z.infer<typeof publicCommitmentRowSchema>;
export type PublicTransparencyMeta = z.infer<typeof publicTransparencyMetaSchema>;
export type PublicTransparencyResponse = z.infer<typeof publicTransparencyResponseSchema>;
