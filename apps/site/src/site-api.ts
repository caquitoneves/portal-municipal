import {
  publicAppearanceSchema,
  publicHostSchema,
  publicOrgSchema,
  publicSiteEntriesSchema,
  publicSiteEntrySchema,
  siteCacheTags,
  siteSearchResultsSchema,
  siteApiOriginSchema,
  type SiteKind,
} from "@portal/contracts";
const apiBase = siteApiOriginSchema.parse(process.env.SITE_API_URL ?? "http://127.0.0.1:3001");

export function normalizeHost(value: string | null): string | null {
  const match = /^([a-z0-9.-]+?)(?::[0-9]{1,5})?$/i.exec(value ?? "");
  const parsed = publicHostSchema.safeParse(match?.[1]?.toLowerCase().replace(/\.$/, ""));
  return parsed.success ? parsed.data : null;
}

export async function resolveHost(host: string) {
  const response = await fetch(
    new URL("/api/public/orgs/by-host/" + encodeURIComponent(host), apiBase),
    {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Falha ao consultar o órgão.");
  return publicOrgSchema.parse(await response.json());
}

function publicSiteUrl(host: string, resource: string) {
  return new URL("/api/public/site/" + encodeURIComponent(host) + "/" + resource, apiBase);
}

function fetchPublished(host: string, orgId: string, kind: SiteKind, slug?: string) {
  const url = publicSiteUrl(host, kind + (slug ? "/" + encodeURIComponent(slug) : ""));
  url.searchParams.set("org", orgId);
  if (!process.env.SITE_REVALIDATION_TOKEN) return fetch(url, { cache: "no-store" });
  return fetch(url, { next: { revalidate: 60, tags: siteCacheTags({ orgId, kind, slug }) } });
}

export async function publishedEntries(host: string, orgId: string, kind: SiteKind) {
  const response = await fetchPublished(host, orgId, kind);
  if (!response.ok) throw new Error("Falha ao consultar o conteúdo publicado.");
  return publicSiteEntriesSchema.parse(await response.json());
}

export async function publishedEntry(host: string, orgId: string, kind: SiteKind, slug: string) {
  const response = await fetchPublished(host, orgId, kind, slug);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Falha ao consultar o conteúdo publicado.");
  return publicSiteEntrySchema.parse(await response.json());
}

export async function searchPortal(host: string, query: string) {
  const url = publicSiteUrl(host, "search");
  url.searchParams.set("q", query);
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error("Falha ao buscar no portal.");
  return siteSearchResultsSchema.parse(await response.json());
}

export async function publishedAppearance(host: string) {
  const response = await fetch(
    new URL("/api/public/appearance/" + encodeURIComponent(host), apiBase),
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error("Falha ao consultar a aparência do órgão.");
  return publicAppearanceSchema.parse(await response.json());
}

export function mediaUrl(host: string, id: string) {
  return new URL(
    "/api/public/site/" + encodeURIComponent(host) + "/media/" + encodeURIComponent(id),
    apiBase,
  );
}
