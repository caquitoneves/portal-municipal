import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import type { NextConfig } from "next";

// In the local monorepo, db:prepare provides a token shared by both services.
const localEnv = new URL("../../infra/.env", import.meta.url);
if (!process.env.SITE_REVALIDATION_TOKEN && existsSync(localEnv)) {
  const { SITE_REVALIDATION_TOKEN } = parseEnv(readFileSync(localEnv, "utf8"));
  if (SITE_REVALIDATION_TOKEN) process.env.SITE_REVALIDATION_TOKEN = SITE_REVALIDATION_TOKEN;
}

const config: NextConfig = {
  // Os pacotes do monorepo são publicados como TypeScript (sem build próprio).
  transpilePackages: ["@portal/contracts", "@portal/ui"],
  poweredByHeader: false,
  logging: {
    // E-SIC: URL de acompanhamento e argumentos de ações podem conter chaves privadas.
    incomingRequests: {
      ignore: [
        /\/acesso-a-informacao\/e-sic(?:\/|$)/,
        /\/ouvidoria\/(?:manifestar|acompanhar)(?:\/|$)/,
        /\/protocolo\/acompanhar(?:\/|$)/,
      ],
    },
    serverFunctions: false,
  },
  // Preserva a origem interna quando o serviço escuta explicitamente em 127.0.0.1.
  skipProxyUrlNormalize: true,
};

export default config;
