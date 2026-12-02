import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { normalizeHost, portalOrigin, resolveHost } from "./site-api.ts";

export async function seoPortal() {
  const authority = (await headers()).get("host");
  const host = normalizeHost(authority);
  if (!host) notFound();
  const profile = await resolveHost(host);
  if (!profile) notFound();
  return { host, profile, origin: portalOrigin(host, authority) };
}
