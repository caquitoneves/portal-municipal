import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { visibleAppearance } from "../../../appearance.ts";
import { siteApiBase } from "../../../site-api.ts";

export const sicPath = "/acesso-a-informacao/e-sic";

export async function sicHost() {
  const host = (await headers()).get("x-portal-resolved-host");
  if (!host || !(await visibleAppearance(host)).modulos.includes("esic")) notFound();
  return host;
}

export async function sicFetch(host: string, path: string, body?: unknown, token?: string) {
  const response = await fetch(
    new URL("/api/public/sic/" + encodeURIComponent(host) + path, siteApiBase),
    {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", ...(token ? { "x-sic-token": token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  );
  return response;
}
