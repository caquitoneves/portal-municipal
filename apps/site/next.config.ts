import type { NextConfig } from "next";

const config: NextConfig = {
  // Os pacotes do monorepo são publicados como TypeScript (sem build próprio).
  transpilePackages: ["@portal/contracts", "@portal/ui"],
  poweredByHeader: false,
};

export default config;
