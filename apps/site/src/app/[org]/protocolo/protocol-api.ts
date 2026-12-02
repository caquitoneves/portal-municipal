import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { visibleAppearance } from "../../../appearance.ts";
import { siteApiBase } from "../../../site-api.ts";

export const protocolPath = "/protocolo";

export async function protocolFetch(path = "", options?: { token?: string; body?: unknown }) {
  const host = (await headers()).get("x-portal-resolved-host");
  if (!host || !(await visibleAppearance(host)).modulos.includes("protocolo")) notFound();
  const requestHeaders = new Headers();
  if (options?.token) requestHeaders.set("x-attendance-token", options.token);
  if (options?.body) requestHeaders.set("content-type", "application/json");
  return fetch(new URL("/api/public/protocol/" + encodeURIComponent(host) + path, siteApiBase), {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    headers: requestHeaders,
    method: options?.body ? "POST" : "GET",
    body: options?.body ? JSON.stringify(options.body) : undefined,
  });
}
