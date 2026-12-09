import { createHash, randomUUID } from "node:crypto";
import type {
  TransparencyLoadListQuery,
  TransparencyLoadSummary,
  TransparencyLoadPreview,
  TransparencyLoadRejection,
  TransparencyPublishResult,
  TransparencyScope,
  TransparencyTotals,
} from "@portal/contracts";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { AdminContext } from "../../platform/auth/admin-access.ts";
import {
  transparencyLoads as loads,
  transparencyPublications as publications,
} from "../../platform/db/schema/transparency.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { appendAudit, hashPublishedContent } from "../audit/index.ts";
import { readSigaFile } from "./importers/siga-file.ts";
import { decodeSigaLoad } from "./importers/siga-load.ts";
import { publicPublication, type Publication, type Scope } from "./model.ts";

type Reason = TransparencyLoadRejection["reasons"][number];
type Load = typeof loads.$inferSelect;

/** A carga foi recusada: nada foi gravado e a publicação vigente continua. */
export class TransparencyLoadRejected extends Error {
  // Campo explícito (e não propriedade no construtor): o seed roda este módulo
  // direto no Node, que só remove tipos.
  readonly reasons: Reason[];
  constructor(message: string, reasons: Reason[]) {
    super(message);
    this.reasons = reasons;
  }
}
export class TransparencyLoadNotFound extends Error {}
/** A confirmação não corresponde à prévia gravada. */
export class TransparencyLoadConflict extends Error {}

export interface IncomingFile {
  name: string;
  bytes: Buffer;
}

function digest(bytes: Buffer | string) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Mesmo lock por órgão da trilha de auditoria: staging e publicação ficam em fila. */
async function lockOrg(tx: OrgTransaction) {
  await tx.execute(
    sql`select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(pg_catalog.current_setting('app.org_id'), 0))`,
  );
}

const scopeKey = ({ managementUnit, period }: Scope) => JSON.stringify([managementUnit, period]);
const byScope = (a: Scope, b: Scope) =>
  a.managementUnit.localeCompare(b.managementUnit) || a.period.localeCompare(b.period);

/** Mensagens do leitor SIGA viram arquivo, tabela, registro e motivo. */
function reasonsFrom(message: string, names: readonly IncomingFile["name"][], tables: string[]) {
  const byFile = /^Arquivo (\d+): (?:Registro (\d+): )?([\s\S]*)$/.exec(message);
  if (byFile) {
    return [
      {
        file: names[Number(byFile[1]) - 1] ?? null,
        table: tables[Number(byFile[1]) - 1] ?? null,
        record: byFile[2] ? Number(byFile[2]) : null,
        message: byFile[3]!,
      },
    ];
  }
  const byTable = /^(\w+), registro (\d+): ([\s\S]*)$/.exec(message);
  if (byTable) {
    const matches = names.filter((_, index) => tables[index] === byTable[1]);
    return [
      {
        file: matches.length === 1 ? matches[0]! : null,
        table: byTable[1]!,
        record: Number(byTable[2]),
        message: byTable[3]!,
      },
    ];
  }
  return [{ file: null, table: null, record: null, message }];
}

/** Erros de validação do leitor são Error simples; erros de programação não viram 422. */
function asRejection(error: unknown, names: readonly string[], tables: string[]) {
  if (error instanceof TransparencyLoadRejected) return error;
  if (!(error instanceof Error) || error.constructor !== Error) return error;
  return new TransparencyLoadRejected(error.message, reasonsFrom(error.message, names, tables));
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
        throw new TransparencyLoadRejected(
          "A correção não concilia com as competências preservadas.",
          [
            {
              file: null,
              table: null,
              record: null,
              message: `Empenho ${row.number}/${row.year} da unidade ${scope.managementUnit} não concilia com as competências já publicadas.`,
            },
          ],
        );
      }
      ledgers.set(key, ledger);
    }
  }
}

/** O que mudaria em cada unidade e competência, sem gravar nada. */
async function plan(tx: OrgTransaction, staged: readonly Publication[], sourceHash: string) {
  const changes: (typeof publications.$inferInsert)[] = [];
  const unchanged: TransparencyScope[] = [];
  const state = new Map<string, TransparencyLoadPreview["scopes"][number]["change"]>();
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
    if (alreadyPublished) {
      unchanged.push({ managementUnit: scope.managementUnit, period: scope.period });
      state.set(scopeKey(scope), "unchanged");
      continue;
    }
    const [previous] = await tx
      .select()
      .from(publications)
      .where(inScope)
      .orderBy(desc(publications.revision))
      .limit(1);
    state.set(scopeKey(scope), previous ? "revision" : "new");
    changes.push({
      orgId: "",
      managementUnit: scope.managementUnit,
      period: scope.period,
      objectId: previous?.objectId ?? randomUUID(),
      revision: (previous?.revision ?? 0) + 1,
      sourceHash,
      payload: scope,
    });
  }
  if (changes.length) {
    const candidate = new Map(
      (await readPublishedTransparency(tx)).map((scope) => [scopeKey(scope), scope]),
    );
    for (const { payload } of changes) candidate.set(scopeKey(payload), payload);
    reconcileRetainedExpenses([...candidate.values()]);
  }
  return { changes, unchanged, state };
}

function totals(scope: Publication): TransparencyTotals {
  const sum = <T>(rows: readonly T[], pick: (row: T) => number) =>
    rows.reduce((total, row) => total + pick(row), 0);
  return {
    originalForecast: sum(scope.revenues, (r) => r.originalForecast),
    forecast: sum(scope.revenues, (r) => r.forecast),
    collected: sum(scope.revenues, (r) => r.collected),
    committed: sum(scope.expenses, (e) => e.committed),
    settled: sum(scope.expenses, (e) => e.settled),
    paid: sum(scope.expenses, (e) => e.paid),
  };
}

/**
 * Um lote em staging não pode sobrescrever uma publicação feita depois dele nas
 * mesmas competências (caso real do fluxo editor → publicador: outra carga foi
 * publicada enquanto esta esperava). Nesse caso ele é recusado e precisa ser
 * enviado de novo, para conferir com o que está no site.
 */
async function supersededBy(tx: OrgTransaction, load: Load): Promise<Reason[]> {
  const superseded: Reason[] = [];
  for (const scope of load.payload) {
    const [newer] = await tx
      .select({ revision: publications.revision })
      .from(publications)
      .where(
        and(
          eq(publications.managementUnit, scope.managementUnit),
          eq(publications.period, scope.period),
          sql`${publications.publishedAt} > ${load.createdAt.toISOString()}::timestamptz`,
          sql`${publications.sourceHash} <> ${load.sourceHash}`,
        ),
      )
      .limit(1);
    if (newer) {
      superseded.push({
        file: null,
        table: null,
        record: null,
        message: `Unidade ${scope.managementUnit}, competência ${scope.period}: publicada de novo depois desta conferência (versão ${newer.revision}).`,
      });
    }
  }
  return superseded;
}

async function assertCurrent(tx: OrgTransaction, load: Load) {
  const superseded = await supersededBy(tx, load);
  if (superseded.length) {
    throw new TransparencyLoadRejected(
      "Esta carga foi superada por uma publicação posterior das mesmas competências. Envie os arquivos de novo para conferir com o que está no site.",
      superseded,
    );
  }
}

async function toPreview(
  tx: OrgTransaction,
  load: Load,
  reused: boolean,
): Promise<TransparencyLoadPreview> {
  // A situação de cada escopo é relativa ao que está publicado agora. Um lote
  // em staging superado ou que deixou de conciliar volta como recusa (422).
  if (load.status === "staged") await assertCurrent(tx, load);
  const { state } =
    load.status === "staged"
      ? await plan(tx, load.payload, load.sourceHash)
      : { state: new Map(load.payload.map((scope) => [scopeKey(scope), "unchanged" as const])) };
  return {
    loadId: load.id,
    loadHash: load.loadHash,
    sourceHash: load.sourceHash,
    status: load.status,
    reused,
    createdAt: load.createdAt.toISOString(),
    publishedAt: load.publishedAt?.toISOString() ?? null,
    files: load.files,
    scopes: load.payload.map((scope) => ({
      managementUnit: scope.managementUnit,
      period: scope.period,
      revenueItems: scope.revenues.length,
      expenses: scope.expenses.length,
      totals: totals(scope),
      change: state.get(scopeKey(scope)) ?? "new",
    })),
  };
}

/**
 * Recebe o lote, valida e grava em staging. O mesmo lote (mesmos arquivos e
 * mesma declaração) no mesmo órgão devolve a prévia existente, sem gravar nada.
 * Um lote recusado não grava nada e não altera a publicação vigente.
 */
export async function stageSiga(
  tx: OrgTransaction,
  context: AdminContext,
  files: readonly IncomingFile[],
  declared: readonly Scope[],
): Promise<TransparencyLoadPreview> {
  const names = files.map((file) => file.name);
  const sourceHash = digest(
    files
      .map((file) => digest(file.bytes))
      .sort()
      .join(""),
  );
  const scopes = [...declared]
    .map(({ managementUnit, period }) => ({ managementUnit, period }))
    .sort(byScope);
  const loadHash = digest(JSON.stringify([sourceHash, scopes.map(scopeKey)]));

  await lockOrg(tx);
  const [existing] = await tx.select().from(loads).where(eq(loads.loadHash, loadHash)).limit(1);
  if (existing) {
    // Reenviar um lote em staging que foi superado renova a conferência: nova
    // data e quem reenviou, e a prévia volta a comparar com o que está no site.
    if (existing.status === "staged" && (await supersededBy(tx, existing)).length) {
      const [refreshed] = await tx
        .update(loads)
        .set({ createdAt: sql`statement_timestamp()`, createdBy: context.userId })
        .where(eq(loads.id, existing.id))
        .returning();
      await appendAudit(tx, context, {
        objectId: existing.id,
        action: "transparency.load.stage",
        before: null,
        after: null,
      });
      try {
        return await toPreview(tx, refreshed!, false);
      } catch (error) {
        throw asRejection(error, names, []);
      }
    }
    return toPreview(tx, existing, true);
  }

  const tables: string[] = [];
  let staged: Publication[];
  let summaries: TransparencyLoadPreview["files"];
  try {
    summaries = files.map((file, index) => {
      try {
        const read = readSigaFile(file.bytes);
        tables[index] = read.table;
        return {
          name: file.name,
          table: read.table,
          managementUnit: read.managementUnit,
          records: read.records.length,
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Formato SIGA inválido.";
        throw new Error(`Arquivo ${index + 1}: ${message}`, { cause: error });
      }
    });
    staged = decodeSigaLoad(
      files.map((file) => file.bytes),
      scopes,
    ).map(publicPublication);
    await plan(tx, staged, sourceHash);
  } catch (error) {
    throw asRejection(error, names, tables);
  }

  const [load] = await tx
    .insert(loads)
    .values({
      orgId: context.orgId,
      loadHash,
      sourceHash,
      scopes,
      files: summaries,
      payload: staged,
      createdBy: context.userId,
    })
    .returning();
  await appendAudit(tx, context, {
    objectId: load!.id,
    action: "transparency.load.stage",
    before: null,
    after: null,
  });
  return toPreview(tx, load!, false);
}

/**
 * Confirma a publicação de um lote em staging, na transação do chamador.
 * Cada unidade e competência alterada ganha uma revisão e um evento
 * "transparency.publish"; a confirmação do lote ganha "transparency.load.publish".
 * Se a conciliação falhar, nada é gravado e a publicação anterior continua.
 */
export async function publishLoad(
  tx: OrgTransaction,
  context: AdminContext,
  loadId: string,
  loadHash: string,
): Promise<TransparencyPublishResult> {
  await lockOrg(tx);
  const [load] = await tx.select().from(loads).where(eq(loads.id, loadId)).limit(1);
  if (!load) throw new TransparencyLoadNotFound("Carga não encontrada.");
  if (load.loadHash !== loadHash) {
    throw new TransparencyLoadConflict("A confirmação não corresponde à prévia desta carga.");
  }
  if (load.status === "published" && load.result) return load.result;

  await assertCurrent(tx, load);
  const { changes, unchanged } = await plan(tx, load.payload, load.sourceHash);
  const published: TransparencyPublishResult["published"] = [];
  for (const change of changes) {
    const row = { ...change, orgId: context.orgId };
    await tx.insert(publications).values(row);
    await appendAudit(tx, context, {
      objectId: row.objectId!,
      action: "transparency.publish",
      before: null,
      after: null,
      publishedVersion: row.revision,
      publishedHash: hashPublishedContent([row.sourceHash, row.payload]),
    });
    published.push({
      managementUnit: row.managementUnit,
      period: row.period,
      revision: row.revision,
    });
  }

  const publishedAt = new Date();
  const result: TransparencyPublishResult = {
    loadId: load.id,
    status: "published",
    publishedAt: publishedAt.toISOString(),
    published,
    unchanged,
  };
  await appendAudit(tx, context, {
    objectId: load.id,
    action: "transparency.load.publish",
    before: null,
    after: null,
  });
  await tx
    .update(loads)
    .set({ status: "published", publishedBy: context.userId, publishedAt, result })
    .where(eq(loads.id, load.id));
  return result;
}

/** Prévia de uma carga já gravada, para quem vai conferir e publicar. */
export async function readLoad(tx: OrgTransaction, loadId: string) {
  const [load] = await tx.select().from(loads).where(eq(loads.id, loadId)).limit(1);
  if (!load) throw new TransparencyLoadNotFound("Carga não encontrada.");
  return toPreview(tx, load, false);
}

/** Até 50 cargas do órgão da sessão, das mais recentes para as mais antigas. */
export async function listLoads(
  tx: OrgTransaction,
  context: AdminContext,
  situacao: TransparencyLoadListQuery["situacao"],
): Promise<TransparencyLoadSummary[]> {
  const rows = await tx
    .select()
    .from(loads)
    .where(
      situacao === "pendentes"
        ? eq(loads.status, "staged")
        : situacao === "publicadas"
          ? eq(loads.status, "published")
          : undefined,
    )
    .orderBy(desc(loads.createdAt), desc(loads.id))
    .limit(50);

  const ids = [
    ...new Set(
      rows.flatMap((row) => [row.createdBy, ...(row.publishedBy ? [row.publishedBy] : [])]),
    ),
  ];
  const emails = new Map<string, string>();
  if (ids.length) {
    const { rows: members } = await tx.execute<{ user_id: string; email: string }>(
      sql`select user_id, email from portal.org_member_emails(array(select pg_catalog.jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb)::uuid))`,
    );
    for (const member of members) emails.set(member.user_id, member.email);
  }
  const actor = (userId: string) => ({
    userId,
    email: emails.get(userId) ?? null,
    you: userId === context.userId,
  });

  const summaries: TransparencyLoadSummary[] = [];
  for (const row of rows) {
    let status: TransparencyLoadSummary["status"] = row.status;
    let rejection: string | null = null;
    if (row.status === "staged") {
      try {
        await assertCurrent(tx, row);
        await plan(tx, row.payload, row.sourceHash);
      } catch (error) {
        if (!(error instanceof TransparencyLoadRejected)) throw error;
        status = "rejected";
        rejection = error.message;
      }
    }
    const sum = row.payload.map(totals).reduce(
      (total, item) => ({
        originalForecast: total.originalForecast + item.originalForecast,
        forecast: total.forecast + item.forecast,
        collected: total.collected + item.collected,
        committed: total.committed + item.committed,
        settled: total.settled + item.settled,
        paid: total.paid + item.paid,
      }),
      { originalForecast: 0, forecast: 0, collected: 0, committed: 0, settled: 0, paid: 0 },
    );
    summaries.push({
      loadId: row.id,
      status,
      rejection,
      createdAt: row.createdAt.toISOString(),
      createdBy: actor(row.createdBy),
      publishedAt: row.publishedAt?.toISOString() ?? null,
      publishedBy: row.publishedBy ? actor(row.publishedBy) : null,
      files: row.files.length,
      scopes: row.scopes,
      totals: sum,
    });
  }
  return summaries;
}

/** Atalho de staging e publicação na mesma transação (testes e seed). */
export async function publishSiga(
  tx: OrgTransaction,
  context: AdminContext,
  files: readonly Buffer[],
  declared: readonly Scope[],
) {
  const preview = await stageSiga(
    tx,
    context,
    files.map((bytes, index) => ({ name: `arquivo-${index + 1}.txt`, bytes })),
    declared,
  );
  return publishLoad(tx, context, preview.loadId, preview.loadHash);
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

/** Última revisão de cada competência, com a data em que foi publicada. */
export async function readPublishedScopes(tx: OrgTransaction) {
  return tx
    .selectDistinctOn([publications.managementUnit, publications.period], {
      payload: publications.payload,
      publishedAt: publications.publishedAt,
    })
    .from(publications)
    .orderBy(
      asc(publications.managementUnit),
      asc(publications.period),
      desc(publications.revision),
    );
}
