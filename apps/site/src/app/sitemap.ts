import { transparencySectionSchema } from "@portal/contracts";
import type { MetadataRoute } from "next";
import { entryHref } from "../components/content.tsx";
import { seoPortal } from "../seo.ts";
import { publishedAppearance, publishedEntries } from "../site-api.ts";

const pages = [
  "/",
  "/paginas",
  "/noticias",
  "/servicos",
  "/estrutura-organizacional",
  "/acessibilidade",
  "/protecao-de-dados",
  "/mapa-do-site",
];
const modulePaths: Record<string, string[]> = {
  transparencia: [
    "/transparencia",
    ...transparencySectionSchema.options.map((section) => "/transparencia/" + section),
  ],
  esic: ["/acesso-a-informacao"],
  ouvidoria: ["/ouvidoria"],
  "diario-oficial": ["/diario-oficial"],
  "licitacoes-e-contratos": ["/licitacoes-e-contratos"],
  protocolo: ["/protocolo"],
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { host, profile, origin } = await seoPortal();
  const [appearance, ...published] = await Promise.all([
    publishedAppearance(host),
    ...(["page", "news", "service", "org-unit"] as const).map((kind) =>
      publishedEntries(host, profile.orgId, kind),
    ),
  ]);
  const paths = new Set([
    ...pages,
    ...appearance.modulos.flatMap((module) => modulePaths[module] ?? []),
    ...published.flat().map(entryHref),
  ]);
  return [...paths].map((path) => ({ url: origin + path }));
}
