import type { NextConfig } from "next";

const config: NextConfig = {
  // Os pacotes do monorepo são publicados como TypeScript (sem build próprio).
  transpilePackages: ["@portal/contracts", "@portal/ui"],
  poweredByHeader: false,
  // Preserva a origem interna quando o serviço escuta explicitamente em 127.0.0.1.
  skipProxyUrlNormalize: true,
};

export default config;
