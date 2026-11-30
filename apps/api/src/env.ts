import { z } from "zod";

const EnvSchema = z.object({
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  API_HOST: z.string().min(1).default("127.0.0.1"),
});

export type Env = z.infer<typeof EnvSchema>;

/** Variáveis de ambiente validadas (ver `.env.example`). */
export function lerEnv(origem: NodeJS.ProcessEnv = process.env): Env {
  return EnvSchema.parse(origem);
}
