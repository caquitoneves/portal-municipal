import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { visibleAppearance } from "../../../appearance.ts";
import { siteApiBase } from "../../../site-api.ts";

export const ombudsmanPath = "/ouvidoria";

export async function ombudsmanHost() {
  const host = (await headers()).get("x-portal-resolved-host");
  if (!host || !(await visibleAppearance(host)).modulos.includes("ouvidoria")) notFound();
  return host;
}

export function ombudsmanFetch(host: string, options: { token: string } | { request: unknown }) {
  const tracking = "token" in options;
  const path = "/api/public/ombudsman/" + encodeURIComponent(host) + (tracking ? "/tracking" : "");
  return fetch(new URL(path, siteApiBase), {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    method: tracking ? "GET" : "POST",
    headers: tracking
      ? { "x-attendance-token": options.token }
      : { "content-type": "application/json" },
    body: tracking ? undefined : JSON.stringify(options.request),
  });
}
