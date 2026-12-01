import { z } from "zod";
import { attendanceReceiptSchema, attendanceTokenSchema } from "./attendance.ts";

const paragraph = z.string().trim().min(10).max(5000);
export const sicRequestSchema = z.strictObject({
  name: z.string().trim().min(2).max(120),
  email: z.email().max(254),
  description: paragraph,
  channel: z.literal("system"),
});
export const sicTokenSchema = attendanceTokenSchema;
const outcome = z.enum(["granted", "denied"]);
export const sicActionSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("extend"), text: paragraph }),
  z.strictObject({ action: z.literal("answer"), text: paragraph, outcome }),
  z.strictObject({ action: z.literal("close") }),
  z.strictObject({ action: z.literal("decide"), text: paragraph, outcome }),
]);
export const sicAppealSchema = z.strictObject({ text: paragraph });
const status = z.enum(["open", "answered", "closed", "appeal"]);
const date = z.iso.date();
const event = z.object({
  kind: z.enum(["request", "extend", "answer", "close", "appeal", "decide"]),
  at: z.iso.datetime(),
  text: z.string().optional(),
});
export const sicReceiptSchema = attendanceReceiptSchema;
export const sicPublicSchema = z.object({
  protocol: z.string(),
  status,
  createdAt: z.iso.datetime(),
  deadline: date,
  outcome: outcome.nullable(),
  appealUntil: date.nullable(),
  appealDeadline: date.nullable(),
  canAppeal: z.boolean(),
  history: z.array(event),
});
const sicSummary = sicPublicSchema
  .pick({
    protocol: true,
    status: true,
    createdAt: true,
    deadline: true,
    appealDeadline: true,
  })
  .extend({ id: z.uuid(), daysLeft: z.number().int().nullable() });
export const sicListSchema = z.array(sicSummary);
export const sicDetailSchema = sicPublicSchema.extend({
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
  description: z.string(),
  extended: z.boolean(),
  canReview: z.boolean(),
  daysLeft: sicSummary.shape.daysLeft,
});
export const sicReportSchema = z.object({
  year: z.number().int(),
  requests: z.number().int(),
  granted: z.number().int(),
  denied: z.number().int(),
  pending: z.number().int(),
  denialReasons: z.array(z.object({ reason: z.string(), count: z.number().int() })),
});
export type SicAction = z.infer<typeof sicActionSchema>;
export type SicRequest = z.infer<typeof sicRequestSchema>;
export type SicEvent = z.infer<typeof event>;
export type SicDetail = z.infer<typeof sicDetailSchema>;
