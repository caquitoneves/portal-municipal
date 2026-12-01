import { z } from "zod";

export const manifestationKindSchema = z.enum([
  "complaint",
  "report",
  "suggestion",
  "praise",
  "request",
]);
export const manifestationLabels: Record<z.infer<typeof manifestationKindSchema>, string> = {
  complaint: "Reclamação",
  report: "Denúncia",
  suggestion: "Sugestão",
  praise: "Elogio",
  request: "Solicitação",
};
const text = z.string().trim().min(10).max(5000);
const name = z.string().trim().min(2).max(120);
export const manifestationInputSchema = z
  .strictObject({
    kind: manifestationKindSchema,
    name: name.optional(),
    email: z.email().max(254),
    description: text,
    channel: z.literal("system"),
  })
  .refine(({ kind, name }) => kind === "report" || name !== undefined, {
    path: ["name"],
    message: "Informe o nome para este tipo de manifestação.",
  });
export const manifestationActionSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("extend"), text }),
  z.strictObject({ action: z.literal("answer"), text }),
  z.strictObject({ action: z.literal("close") }),
]);
const event = z.object({
  kind: z.enum(["received", "extend", "answer", "close"]),
  at: z.iso.datetime(),
  text: z.string().optional(),
});
const summary = z.object({
  protocol: z.string(),
  kind: manifestationKindSchema,
  status: z.enum(["open", "answered", "closed"]),
  createdAt: z.iso.datetime(),
  deadline: z.iso.date(),
});
export const manifestationPublicSchema = summary.extend({ history: z.array(event) });
const operatorSummary = summary.extend({ id: z.uuid(), daysLeft: z.number().int().nullable() });
export const manifestationListSchema = z.array(operatorSummary);
export const manifestationDetailSchema = operatorSummary.extend({
  history: z.array(event),
  name: z.string().nullable(),
  email: z.email(),
  description: z.string(),
  extended: z.boolean(),
});
export const manifestationReportSchema = z.object({
  received: z.number().int(),
  answered: z.number().int(),
  averageDays: z.number().nullable(),
  byKind: z.array(
    z.object({
      kind: manifestationKindSchema,
      received: z.number().int(),
      answered: z.number().int(),
    }),
  ),
});
export type ManifestationKind = z.infer<typeof manifestationKindSchema>;
export type ManifestationEvent = z.infer<typeof event>;
export type ManifestationAction = z.infer<typeof manifestationActionSchema>;
export type ManifestationPublic = z.infer<typeof manifestationPublicSchema>;
export type ManifestationDetail = z.infer<typeof manifestationDetailSchema>;
