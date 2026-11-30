import { createHash } from "node:crypto";
import { asc, desc, eq, sql } from "drizzle-orm";
import type { AdminContext } from "../../platform/auth/admin-access.ts";
import { auditEvents, type AuditSnapshot } from "../../platform/db/schema/audit.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";

type AuditEvent = typeof auditEvents.$inferSelect;
type EventData = Omit<AuditEvent, "hash">;

function snapshotValues(value: AuditSnapshot | null) {
  return value ? [value.kind, value.state, value.title, value.revision] : null;
}

function hashEvent(data: EventData): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        data.orgId,
        data.sequence,
        data.objectId,
        data.actorId,
        data.action,
        data.occurredAt.toISOString(),
        data.ip,
        snapshotValues(data.before),
        snapshotValues(data.after),
        data.previousHash,
      ]),
    )
    .digest("hex");
}

export async function appendAudit(
  tx: OrgTransaction,
  context: AdminContext,
  change: Pick<EventData, "objectId" | "action" | "before" | "after">,
): Promise<void> {
  await tx.execute(
    sql`select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(${context.orgId}, 0))`,
  );
  const [last] = await tx
    .select({ sequence: auditEvents.sequence, hash: auditEvents.hash })
    .from(auditEvents)
    .orderBy(desc(auditEvents.sequence))
    .limit(1);
  const data: EventData = {
    ...change,
    orgId: context.orgId,
    actorId: context.userId,
    ip: context.ip,
    sequence: (last?.sequence ?? 0) + 1,
    previousHash: last?.hash ?? null,
    occurredAt: new Date(),
  };
  await tx.insert(auditEvents).values({ ...data, hash: hashEvent(data) });
}

export async function listAudit(tx: OrgTransaction, objectId: string) {
  return tx
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.objectId, objectId))
    .orderBy(desc(auditEvents.sequence))
    .limit(100);
}

export async function verifyAuditChain(tx: OrgTransaction): Promise<boolean> {
  const events = await tx.select().from(auditEvents).orderBy(asc(auditEvents.sequence));
  let previous: string | null = null;
  for (const [index, event] of events.entries()) {
    if (
      event.sequence !== index + 1 ||
      event.previousHash !== previous ||
      event.hash !== hashEvent(event)
    )
      return false;
    previous = event.hash;
  }
  return true;
}
