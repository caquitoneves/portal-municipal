import { z } from "zod";

/**
 * Resposta da rota de saúde de cada app (`/api/health`). É o primeiro
 * contrato compartilhado entre a API e os fronts (ARCHITECTURE §3).
 */
export const HealthSchema = z.object({
  status: z.literal("ok"),
  service: z.enum(["api", "site", "admin"]),
});

export type Health = z.infer<typeof HealthSchema>;
