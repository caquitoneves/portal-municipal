import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { visibleAppearance } from "../../../appearance.ts";
import { siteApiBase } from "../../../site-api.ts";

export const diaryPath = "/diario-oficial";

export async function gazetteFetch(path = "", query?: URLSearchParams) {
  const host = (await headers()).get("x-portal-resolved-host");
  if (!host || !(await visibleAppearance(host)).modulos.includes("diario-oficial")) notFound();
  const url = new URL("/api/public/gazette/" + encodeURIComponent(host) + path, siteApiBase);
  if (query) url.search = query.toString();
  return fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000) });
}

export const editionPath = ({ year, number }: { year: number; number: number }) =>
  diaryPath + "/" + year + "/" + number;

export const editionTitle = ({ year, number }: { year: number; number: number }) =>
  "Edição nº " + String(number).padStart(3, "0") + "/" + year;
