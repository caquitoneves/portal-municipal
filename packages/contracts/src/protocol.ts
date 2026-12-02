import { z } from "zod";

export const protocolServices = [
  "certidao-negativa",
  "alvara-de-funcionamento",
  "revisao-iptu",
  "requerimento-geral",
] as const;
export const protocolReferenceDays = 15;
export const protocolMaxFileBytes = 320 * 1024;
export const protocolIdSchema = z.uuid();
export const protocolMedia = z.enum(["application/pdf", "image/png", "image/jpeg", "image/webp"]);
export const protocolUploadSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(140)
    .refine(
      (value) => [...value].every((char) => char.charCodeAt(0) >= 32) && !/[\\/]/.test(value),
    ),
  mediaType: protocolMedia,
  data: z.base64().max(436908),
});
const uploads = z.array(protocolUploadSchema).max(2);
const message = z.string().trim().min(5).max(5000);
const revision = z.number().int().positive();
export const protocolOpenSchema = z.strictObject({
  service: z.enum(protocolServices),
  name: z.string().trim().min(2).max(160),
  email: z.email().max(254),
  message,
  files: uploads,
});
export const protocolComplementSchema = z.strictObject({ revision, message, files: uploads });
const action = { revision, message, files: uploads };
export const protocolActionSchema = z.discriminatedUnion("action", [
  z.strictObject({ ...action, action: z.literal("forward"), destination: protocolIdSchema }),
  z.strictObject({ ...action, action: z.literal("request"), files: z.tuple([]) }),
  z.strictObject({ ...action, action: z.literal("grant") }),
]);
export const protocolStatusLabels = {
  open: "Em tramitação",
  waiting: "Aguardando complementação",
  granted: "Concluído · deferido",
} as const;
export const protocolMovementLabels = {
  opened: "Abertura do requerimento",
  forward: "Encaminhamento",
  request: "Complementação solicitada",
  complement: "Complementação recebida",
  grant: "Despacho final · deferido",
} as const;
export const protocolStatus = z.enum(["open", "waiting", "granted"]);
export const protocolMovementKind = z.enum(["opened", "forward", "request", "complement", "grant"]);
export const protocolFileSchema = z.object({
  name: z.string(),
  mediaType: protocolMedia,
  size: z.number().int().positive(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
export const protocolMovementSchema = z.object({
  id: protocolIdSchema,
  sequence: revision,
  kind: protocolMovementKind,
  at: z.iso.datetime(),
  message,
  sector: z.string(),
  files: z.array(protocolFileSchema),
});
export const protocolCatalogSchema = z.array(
  z.object({ slug: z.enum(protocolServices), title: z.string() }),
);
const summary = z.object({
  id: protocolIdSchema,
  protocol: z.string(),
  subject: z.string(),
  status: protocolStatus,
  openedAt: z.iso.datetime(),
  due: z.iso.date(),
  revision,
  sectorId: protocolIdSchema,
  sector: z.string(),
});
export const protocolTrackingSchema = summary
  .omit({ id: true, sectorId: true })
  .extend({ history: z.array(protocolMovementSchema) });
export const protocolDetailSchema = summary.extend({
  name: z.string(),
  email: z.email(),
  history: z.array(protocolMovementSchema),
});
export const protocolInboxSchema = z.object({
  sectors: z.array(z.object({ id: protocolIdSchema, title: z.string() })),
  requests: z.array(summary),
});
export type ProtocolUpload = z.infer<typeof protocolUploadSchema>;
export type ProtocolOpen = z.infer<typeof protocolOpenSchema>;
export type ProtocolAction = z.infer<typeof protocolActionSchema>;
export type ProtocolComplement = z.infer<typeof protocolComplementSchema>;
export type ProtocolMovementKind = z.infer<typeof protocolMovementKind>;
export type ProtocolTracking = z.infer<typeof protocolTrackingSchema>;
