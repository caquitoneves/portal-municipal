import { z } from "zod";

export const radarMonthSchema = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/);
export const radarItemId = z.enum([
  "receitas",
  "despesas",
  "receitas-exportacao",
  "despesas-exportacao",
  "sic-prazos",
  "ouvidoria-prazos",
  "sic-contatos",
  "ouvidoria-contatos",
  "estrutura",
  "relatorio-rreo",
  "relatorio-rgf",
  "diario-atualidade",
  "diario-acervo",
  "licitacoes-prazos",
  "licitacoes-documentos",
  "licitacoes-pncp",
]);
// Estimativas operacionais para a demonstração, em minutos por verificação.
export const radarEffort = {
  receitas: { level: "Médio", minutes: 60 },
  despesas: { level: "Alto", minutes: 120 },
  "receitas-exportacao": { level: "Baixo", minutes: 15 },
  "despesas-exportacao": { level: "Baixo", minutes: 15 },
  "sic-prazos": { level: "Alto", minutes: 180 },
  "ouvidoria-prazos": { level: "Alto", minutes: 180 },
  "sic-contatos": { level: "Baixo", minutes: 15 },
  "ouvidoria-contatos": { level: "Baixo", minutes: 15 },
  estrutura: { level: "Médio", minutes: 60 },
  "relatorio-rreo": { level: "Médio", minutes: 45 },
  "relatorio-rgf": { level: "Médio", minutes: 45 },
  "diario-atualidade": { level: "Médio", minutes: 45 },
  "diario-acervo": { level: "Médio", minutes: 60 },
  "licitacoes-prazos": { level: "Médio", minutes: 60 },
  "licitacoes-documentos": { level: "Baixo", minutes: 20 },
  "licitacoes-pncp": { level: "Alto", minutes: 120 },
} satisfies Record<
  z.infer<typeof radarItemId>,
  { level: "Baixo" | "Médio" | "Alto"; minutes: number }
>;

const status = z.enum(["passed", "failed", "review", "missing", "outside"]);
const link = z.url({ protocol: /^https?$/ }).max(2048);
const attachment = z.object({
  link: link.nullable(),
  fileName: z.string().nullable(),
  confirmedAt: z.iso.datetime().nullable(),
});
export const radarItemSchema = z.object({
  id: radarItemId,
  criterion: z.string(),
  label: z.string(),
  level: z.enum(["automatic", "assisted", "documental"]),
  weight: z.number().int().positive(),
  status,
  source: z.url(),
  evidence: z.string(),
  steps: z.array(z.string()).min(1),
  attachment: attachment.nullable(),
});
const alertSchema = z.object({
  key: z.string(),
  kind: z.enum(["rreo", "rgf", "document"]),
  title: z.string(),
  due: z.iso.date(),
  daysLeft: z.number().int(),
  critical: z.boolean(),
});
const scoreSchema = z.number().min(0).max(100).nullable();
export const radarReportSchema = z.object({
  cycle: z.number().int(),
  month: radarMonthSchema,
  checkedAt: z.iso.datetime(),
  score: scoreSchema,
  verifiedWeight: z.number().int().nonnegative(),
  eligibleWeight: z.number().int().nonnegative(),
  items: z.array(radarItemSchema),
  alerts: z.array(alertSchema),
});
export const radarDashboardSchema = z.object({
  current: radarReportSchema,
  brokenLinks: z.array(z.object({ source: z.string(), target: z.string() })),
  history: z.array(
    radarReportSchema.pick({
      cycle: true,
      month: true,
      checkedAt: true,
      score: true,
      verifiedWeight: true,
    }),
  ),
  benchmarks: z.array(
    z.object({ cycle: z.number().int(), score: z.number(), sample: z.number().int() }),
  ),
});
export const radarEvidenceSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("link"), link }),
  z.strictObject({
    type: z.literal("pdf"),
    fileName: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .regex(/^[^/\\]+\.pdf$/i)
      .refine((name) => [...name].every((char) => char.charCodeAt(0) >= 32)),
    base64: z.base64().max(699052),
  }),
]);
export const radarExpirySchema = z.strictObject({
  title: z.string().trim().min(3).max(150),
  due: z.iso.date(),
});
export type RadarItemId = z.infer<typeof radarItemId>;
export type RadarItem = z.infer<typeof radarItemSchema>;
export type RadarReport = z.infer<typeof radarReportSchema>;
export type RadarEvidence = z.infer<typeof radarEvidenceSchema>;

type ScorableItem = Pick<RadarItem, "id" | "status" | "weight">;

export function canSimulateRadarItem({ status }: Pick<ScorableItem, "status">) {
  return status !== "passed" && status !== "outside";
}

export function estimatedRadarScore(
  items: readonly ScorableItem[],
  hypothetical?: ReadonlySet<RadarItemId>,
) {
  let eligibleWeight = 0;
  let verifiedWeight = 0;
  let passedWeight = 0;
  for (const item of items) {
    if (item.status === "outside") continue;
    eligibleWeight += item.weight;
    const passed = item.status === "passed" || hypothetical?.has(item.id);
    if (passed || item.status === "failed") verifiedWeight += item.weight;
    if (passed) passedWeight += item.weight;
  }
  return {
    eligibleWeight,
    verifiedWeight,
    score: verifiedWeight === 0 ? null : Math.round((1000 * passedWeight) / verifiedWeight) / 10,
  };
}
