import { createHash } from "node:crypto";
import { ConflictException, NotFoundException } from "@nestjs/common";
import {
  gazetteSnapshotSchema,
  type GazettePublished,
  type GazetteSnapshot,
} from "@portal/contracts";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { dateInBahia } from "../../platform/attendance/terms.ts";
import { gazetteActs, gazetteEditions, gazetteReleases } from "../../platform/db/schema/gazette.ts";
import { orgModules } from "../../platform/db/schema/orgs.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { hashPublishedContent } from "../audit/index.ts";

export async function requireGazette(tx: OrgTransaction) {
  const [enabled] = await tx
    .select()
    .from(orgModules)
    .where(and(eq(orgModules.module, "diario-oficial"), eq(orgModules.enabled, true)));
  if (!enabled) throw new NotFoundException("Diário Oficial indisponível para este órgão.");
}

export async function lockGazette(tx: OrgTransaction) {
  await tx.execute(
    sql`select pg_catalog.pg_advisory_xact_lock(14721, pg_catalog.hashtext(pg_catalog.current_setting('app.org_id')))`,
  );
}

export async function pendingRelease(tx: OrgTransaction) {
  const [pending] = await tx
    .select({ id: gazetteReleases.id, year: gazetteReleases.year, number: gazetteReleases.number })
    .from(gazetteReleases)
    .leftJoin(gazetteEditions, eq(gazetteEditions.id, gazetteReleases.id))
    .where(isNull(gazetteEditions.id))
    .limit(1);
  return pending ?? null;
}

export async function assemble(tx: OrgTransaction, organization: string, actIds: string[]) {
  if (await pendingRelease(tx)) throw new ConflictException("Há uma edição aguardando publicação.");
  const date = dateInBahia(new Date(Date.now()));
  const year = Number(date.slice(0, 4));
  const [last] = await tx
    .select({ number: gazetteReleases.number })
    .from(gazetteReleases)
    .where(eq(gazetteReleases.year, year))
    .orderBy(desc(gazetteReleases.number))
    .limit(1);
  const rows = await tx
    .select()
    .from(gazetteActs)
    .where(
      and(
        inArray(gazetteActs.id, actIds),
        isNull(gazetteActs.releaseId),
        eq(gazetteActs.state, "approved"),
      ),
    );
  if (rows.length !== actIds.length)
    throw new ConflictException("Use somente matérias aprovadas e ainda disponíveis.");
  const byId = new Map(rows.map((row) => [row.id, row]));
  const edition = gazetteSnapshotSchema.omit({ id: true }).parse({
    date,
    year,
    number: (last?.number ?? 0) + 1,
    organization,
    acts: actIds.map((id) => byId.get(id)),
  });
  return { edition, previewHash: hashPublishedContent(edition) };
}

export function digestPdf(pdf: Buffer) {
  return createHash("sha256").update(pdf).digest("hex");
}

export function pdfKey(id: string, hash: string) {
  return "diario-" + id + "-" + hash + ".pdf";
}

export async function publishedEdition(tx: OrgTransaction, year: number, number: number) {
  const [row] = await publicationRows(tx)
    .where(and(eq(gazetteReleases.year, year), eq(gazetteReleases.number, number)))
    .limit(1);
  if (!row) throw new NotFoundException("Edição publicada não encontrada.");
  return withErratas(tx, row);
}

export function publicationRows(tx: OrgTransaction) {
  return tx
    .select({
      snapshot: gazetteReleases.snapshot,
      hash: gazetteEditions.hash,
      publishedAt: gazetteEditions.publishedAt,
    })
    .from(gazetteEditions)
    .innerJoin(gazetteReleases, eq(gazetteEditions.id, gazetteReleases.id));
}

export async function withErratas(
  tx: OrgTransaction,
  row: {
    snapshot: GazetteSnapshot;
    hash: string;
    publishedAt: Date;
  },
): Promise<GazettePublished> {
  const erratas = await tx
    .selectDistinct({
      id: gazetteReleases.id,
      year: gazetteReleases.year,
      number: gazetteReleases.number,
    })
    .from(gazetteActs)
    .innerJoin(gazetteReleases, eq(gazetteActs.releaseId, gazetteReleases.id))
    .innerJoin(gazetteEditions, eq(gazetteEditions.id, gazetteReleases.id))
    .where(eq(gazetteActs.correctionOf, row.snapshot.id))
    .orderBy(gazetteReleases.year, gazetteReleases.number);
  const ids = row.snapshot.acts.flatMap((act) => (act.correctionOf ? [act.correctionOf] : []));
  const originals = ids.length
    ? await tx
        .select({
          id: gazetteReleases.id,
          year: gazetteReleases.year,
          number: gazetteReleases.number,
        })
        .from(gazetteReleases)
        .where(inArray(gazetteReleases.id, ids))
    : [];
  return {
    ...row.snapshot,
    hash: row.hash,
    publishedAt: row.publishedAt.toISOString(),
    erratas,
    originals,
  };
}
