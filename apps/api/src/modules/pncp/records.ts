import { NotFoundException } from "@nestjs/common";
import { pncpRecordSchema, type PncpFilter, type PncpPublicRecord } from "@portal/contracts";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { gazetteActs, gazetteEditions, gazetteReleases } from "../../platform/db/schema/gazette.ts";
import { orgModules } from "../../platform/db/schema/orgs.ts";
import { pncpProcesses } from "../../platform/db/schema/pncp.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { hashPublishedContent } from "../audit/index.ts";
import { pdfSummary } from "./package.ts";

export type Row = typeof pncpProcesses.$inferSelect;
export const procurementModule = "licitacoes-e-contratos";
const clock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "medium",
});
const searchText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

export async function requireProcurement(tx: OrgTransaction) {
  const [row] = await tx
    .select({ module: orgModules.module })
    .from(orgModules)
    .where(and(eq(orgModules.module, procurementModule), eq(orgModules.enabled, true)));
  if (!row) throw new NotFoundException("Licitações indisponíveis para este órgão.");
}

export function adminRecord(row: Row) {
  return pncpRecordSchema.parse({
    ...row.form,
    id: row.id,
    revision: row.revision,
    status: row.status,
    sourceId: row.sourceId,
    notice: pdfSummary(row.form.notice),
    reference: pdfSummary(row.form.reference),
    package: row.package,
    packageHash: row.package ? hashPublishedContent(row.package) : null,
    receipt: row.receipt,
    issues: row.issues,
  });
}

export async function gazetteSources(tx: OrgTransaction, id?: string) {
  return tx
    .select({
      id: gazetteActs.id,
      title: gazetteActs.title,
      body: gazetteActs.body,
      year: gazetteReleases.year,
      number: gazetteReleases.number,
    })
    .from(gazetteActs)
    .innerJoin(gazetteReleases, eq(gazetteActs.releaseId, gazetteReleases.id))
    .innerJoin(gazetteEditions, eq(gazetteReleases.id, gazetteEditions.id))
    .where(
      and(
        inArray(gazetteActs.kind, ["procurement", "contract"]),
        id ? eq(gazetteActs.id, id) : undefined,
      ),
    )
    .orderBy(desc(gazetteReleases.year), desc(gazetteReleases.number));
}

export async function listPublicProcurements(
  tx: OrgTransaction,
  filter: PncpFilter,
  now = new Date(Date.now()),
) {
  const rows = await tx
    .select({
      id: pncpProcesses.id,
      package: pncpProcesses.package,
      receipt: pncpProcesses.receipt,
      publishedAt: pncpProcesses.publishedAt,
      modality: sql<PncpPublicRecord["modality"]>`${pncpProcesses.form}->>'modality'`,
      year: gazetteReleases.year,
      number: gazetteReleases.number,
    })
    .from(pncpProcesses)
    .leftJoin(gazetteActs, eq(pncpProcesses.sourceId, gazetteActs.id))
    .leftJoin(gazetteReleases, eq(gazetteActs.releaseId, gazetteReleases.id))
    .where(eq(pncpProcesses.status, "simulated"))
    .orderBy(desc(pncpProcesses.publishedAt));
  const current = clock.format(now).replace(" ", "T");
  const query = searchText(filter.query ?? "");
  const records: PncpPublicRecord[] = [];
  for (const row of rows) {
    if (!row.package || !row.receipt || !row.publishedAt) continue;
    const { compra, documento, anexo } = row.package;
    const modality = row.modality;
    const opening = compra.dataAberturaProposta;
    const closing = compra.dataEncerramentoProposta;
    const status = current < opening ? "upcoming" : current <= closing ? "open" : "closed";
    if (
      (filter.modality && filter.modality !== modality) ||
      (filter.year && filter.year !== compra.anoCompra) ||
      (filter.status && filter.status !== status)
    )
      continue;
    if (
      query &&
      !searchText(
        [
          compra.numeroCompra,
          compra.numeroProcesso,
          compra.objetoCompra,
          ...compra.itensCompra.map((item) => item.descricao),
        ].join(" "),
      ).includes(query)
    )
      continue;
    records.push({
      id: row.id,
      modality,
      number: compra.numeroCompra,
      process: compra.numeroProcesso,
      year: compra.anoCompra,
      subject: compra.objetoCompra,
      opening,
      closing,
      status,
      publishedAt: row.publishedAt.toISOString(),
      notice: documento,
      reference: anexo,
      receipt: row.receipt,
      items: compra.itensCompra,
      gazette:
        row.year !== null && row.number !== null ? { year: row.year, number: row.number } : null,
    });
  }
  return records;
}
