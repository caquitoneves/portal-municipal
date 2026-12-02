import { z } from "zod";

export const API_ENV = Symbol("API_ENV");

const originSchema = z.url().refine((value) => {
  const origin = new URL(value);
  return (
    origin.origin === value &&
    (origin.protocol === "https:" ||
      (origin.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)))
  );
}, "Use uma origem HTTPS ou uma origem HTTP de loopback.");

const EnvSchema = z
  .object({
    NODE_ENV: z.string().optional(),
    SIC_MAILPIT: z.literal("1").optional(),
    GAZETTE_DEMO: z.literal("1").optional(),
    PNCP_DEMO: z.literal("1").optional(),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    API_HOST: z.string().min(1).default("127.0.0.1"),
    DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }).optional(),
    ADMIN_ORIGIN: originSchema.optional(),
    API_STORAGE_DIR: z.string().min(1).optional(),
    SITE_REVALIDATION_ORIGIN: originSchema.optional(),
    SITE_REVALIDATION_TOKEN: z.string().min(32).optional(),
  })
  .refine(
    (env) =>
      (!env.SITE_REVALIDATION_ORIGIN && !env.SITE_REVALIDATION_TOKEN) ||
      !!(env.SITE_REVALIDATION_ORIGIN && env.SITE_REVALIDATION_TOKEN && env.DATABASE_URL),
    "Informe origem do site, token de revalidação e DATABASE_URL juntos para executar o worker.",
  );

export type Env = z.infer<typeof EnvSchema>;

/** Variáveis de ambiente validadas (ver `.env.example`). */
export function lerEnv(origem: NodeJS.ProcessEnv = process.env): Env {
  return EnvSchema.parse(origem);
}
