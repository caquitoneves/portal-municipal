import { publicOrgSchema } from "@portal/contracts";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import { portalOrigin } from "./site-api.ts";

export const portalContext = cache(async (slug: string) => {
  const incoming = await headers();
  const host = incoming.get("x-portal-resolved-host");
  const encoded = incoming.get("x-portal-resolved-org");
  if (!host || !encoded) notFound();
  const profile = publicOrgSchema.parse(JSON.parse(decodeURIComponent(encoded)));
  if (profile.slug !== slug) notFound();
  return {
    host,
    origin: portalOrigin(host, incoming.get("host")),
    pathname: incoming.get("x-portal-pathname") ?? "/",
    profile,
    isHome: incoming.get("x-portal-home") === "1",
    sicPrivate:
      incoming.get("x-portal-sic-private") === "1" ||
      incoming.get("x-portal-ombudsman-private") === "1" ||
      incoming.get("x-portal-protocol-private") === "1",
  };
});
