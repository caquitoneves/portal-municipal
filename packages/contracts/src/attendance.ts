import { z } from "zod";

export const attendanceTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const attendanceReceiptSchema = z.object({
  protocol: z.string(),
  token: attendanceTokenSchema,
});
