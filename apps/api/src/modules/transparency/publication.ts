import { createHash, randomUUID } from "node:crypto";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { AdminContext } from "../../platform/auth/admin-access.ts";
import { transparencyPublications as publications } from "../../platform/db/schema/transparency.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { appendAudit, hashPublishedContent } from "../audit/index.ts";
import { decodeSigaLoad } from "./importers/siga-load.ts";
import { publicPublication, type Publication, type Scope } from "./model.ts";

function digest(bytes: Buffer | string) {
  return createHash("sha256").update(bytes).digest("hex");
}

function reconcileRetainedExpenses(scopes: readonly Publication[]) {
  const ledgers = new Map<
    string,
    { hasCommitment: boolean; committed: number; settled: number; paid: number }
  >();
  for (const scope of [...scopes].sort((a, b) => a.period.localeCompare(b.period))) {
    for (const row of scope.expenses) {
      const key = JSON.stringify([
        scope.managementUnit,
        row.agency,
        row.budgetUnit,
        row.year,
        row.number,
      ]);
      const ledger = ledgers.get(key) ?? {
        hasCommitment: false,
        committed: 0,
        settled: 0,
        paid: 0,
      };
      ledger.hasCommitment ||= row.committed > 0;
      ledger.committed += row.committed;
      ledger.settled += row.settled;
      ledger.paid += row.paid;
      if (
        ledger.hasCommitment &&
        (ledger.committed < ledger.settled ||
          ledger.settled < ledger.paid ||
          ledger.paid < 0 ||
          ledger.settled < 0)
      ) {
        throw new Error("A correção não concilia com as competências preservadas.");
      }
      ledgers.set(key, ledger);
    }
  }
}

export async function publishSiga(
  tx: OrgTransaction,
  context: AdminContext,
  files: readonly Buffer[],
  declared: readonly Scope[],
) {
  const staged = decodeSigaLoad(files, declared).map(publicPublication);
  const sourceHash = digest(files.map(digest).sort().join(""));
  // Usa o mesmo lock por órgão da trilha. A carga inteira publica na transação do chamador.
  await tx.execute(
    sql`select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(pg_catalog.current_setting('app.org_id'), 0))`,
  );
  const changes: (typeof publications.$inferInsert)[] = [];
  for (const scope of staged) {
    const inScope = and(
      eq(publications.managementUnit, scope.managementUnit),
      eq(publications.period, scope.period),
    );
    const [alreadyPublished] = await tx
      .select({ revision: publications.revision })
      .from(publications)
      .where(and(inScope, eq(publications.sourceHash, sourceHash)))
      .limit(1);
    if (alreadyPublished) continue;
    const [previous] = await tx
      .select()
      .from(publications)
      .where(inScope)
      .orderBy(desc(publications.revision))
      .limit(1);
    const objectId = previous?.objectId ?? randomUUID();
    const revision = (previous?.revision ?? 0) + 1;
    changes.push({
      orgId: context.orgId,
      managementUnit: scope.managementUnit,
      period: scope.period,
      objectId,
      revision,
      sourceHash,
      payload: scope,
    });
  }
  if (!changes.length) return;

  const candidate = new Map(
    (await readPublishedTransparency(tx)).map((scope) => [
      JSON.stringify([scope.managementUnit, scope.period]),
      scope,
    ]),
  );
  for (const { payload } of changes) {
    candidate.set(JSON.stringify([payload.managementUnit, payload.period]), payload);
  }
  reconcileRetainedExpenses([...candidate.values()]);

  for (const change of changes) {
    await tx.insert(publications).values(change);
    await appendAudit(tx, context, {
      objectId: change.objectId,
      action: "transparency.publish",
      before: null,
      after: null,
      publishedVersion: change.revision,
      publishedHash: hashPublishedContent([change.sourceHash, change.payload]),
    });
  }
}

export async function readPublishedTransparency(tx: OrgTransaction, filters: Partial<Scope> = {}) {
  const rows = await tx
    .selectDistinctOn([publications.managementUnit, publications.period], {
      payload: publications.payload,
    })
    .from(publications)
    .where(
      and(
        filters.managementUnit
          ? eq(publications.managementUnit, filters.managementUnit)
          : undefined,
        filters.period ? eq(publications.period, filters.period) : undefined,
      ),
    )
    .orderBy(
      asc(publications.managementUnit),
      asc(publications.period),
      desc(publications.revision),
    );
  return rows.map((row) => row.payload);
}
