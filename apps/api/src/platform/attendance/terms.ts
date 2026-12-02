import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { digest } from "../auth/session.ts";

const root = new URL("../../../../../rules/", import.meta.url);
const integer = z.number().int().positive();
const terms = z
  .object({
    sic: z.object({ response: integer, extension: integer, appeal: integer, review: integer }),
    ombudsman: z.object({ response: integer, extension: integer }),
  })
  .parse(JSON.parse(readFileSync(new URL("deadlines/attendance.json", root), "utf8")));
export const { sic: sicTerms, ombudsman: ombudsmanTerms } = terms;
const national = new Set(
  z
    .object({ fixed: z.array(z.string().regex(/^\d{2}-\d{2}$/)) })
    .parse(JSON.parse(readFileSync(new URL("holidays/national.json", root), "utf8"))).fixed,
);
const dayMs = 86_400_000;
const localDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Bahia",
  dateStyle: "short",
});
export const dateInBahia = (value: Date) => localDay.format(value);
const iso = (value: number) => new Date(value).toISOString().slice(0, 10);

/** Dias corridos, exclui o dia inicial. Só a data final avança se não houver expediente. */
export function deadline(from: string, days: number, municipal: readonly string[] = []) {
  let target = Date.parse(from) + days * dayMs;
  while (
    [0, 6].includes(new Date(target).getUTCDay()) ||
    national.has(iso(target).slice(5)) ||
    municipal.includes(iso(target))
  )
    target += dayMs;
  return iso(target);
}
/** Dias úteis após a data inicial, incluindo a data final quando houver expediente. */
export function countBusinessDays(
  from: string,
  through: string,
  municipal: readonly string[] = [],
) {
  let open = 0;
  const end = Date.parse(through);
  for (let time = Date.parse(from) + dayMs; time <= end; time += dayMs) {
    const day = iso(time);
    if (
      ![0, 6].includes(new Date(time).getUTCDay()) &&
      !national.has(day.slice(5)) &&
      !municipal.includes(day)
    )
      open++;
  }
  return open;
}

export const remainingDays = (today: string, due: string) =>
  (Date.parse(due) - Date.parse(today)) / dayMs;

/** O protocolo identifica o pedido. Só o segredo independente autoriza a leitura. */
export function newProtocol(prefix: string, day: string) {
  const token = randomBytes(32).toString("base64url");
  return {
    protocol: prefix + "-" + day.slice(0, 4) + "-" + randomBytes(8).toString("hex").toUpperCase(),
    token,
    hash: digest(token),
  };
}
