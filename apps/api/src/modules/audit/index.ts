import { createHash } from "node:crypto";
import { asc, desc, eq, sql } from "drizzle-orm";
import type { AdminContext } from "../../platform/auth/admin-access.ts";
import { auditEvents, type AuditSnapshot } from "../../platform/db/schema/audit.ts";
import { gazetteEditions, gazetteReleases } from "../../platform/db/schema/gazette.ts";
import { movementFingerprintParts, protocolMovements } from "../../platform/db/schema/protocol.ts";
import { pncpProcesses } from "../../platform/db/schema/pncp.ts";
import { siteEntries, siteVersions } from "../../platform/db/schema/site.ts";
import { transparencyPublications } from "../../platform/db/schema/transparency.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";

type AuditEvent = typeof auditEvents.$inferSelect;
type EventData = Omit<AuditEvent, "hash">;
type AuditChange = Pick<EventData, "objectId" | "action" | "before" | "after"> &
  Partial<Pick<EventData, "publishedVersion" | "publishedHash">>;

export function hashPublishedContent(payload: unknown): string {
  const serialized = JSON.stringify(payload, (_key, value: unknown) => {
    // O PostgreSQL pode devolver as chaves JSONB em outra ordem. A ordem dos blocos é preservada.
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(
      Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  });
  return createHash("sha256").update(serialized).digest("hex");
}

async function lockAudit(tx: OrgTransaction): Promise<void> {
  await tx.execute(
    sql`select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(pg_catalog.current_setting('app.org_id'), 0))`,
  );
}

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
        // O prefixo mantém válidos os hashes dos eventos gravados antes da migração 0003.
        ...(data.publishedVersion === null ? [] : [data.publishedVersion, data.publishedHash]),
      ]),
    )
    .digest("hex");
}

export async function appendAudit(
  tx: OrgTransaction,
  context: Pick<AdminContext, "orgId" | "ip"> & { userId: string | null },
  change: AuditChange,
): Promise<void> {
  await lockAudit(tx);
  const [last] = await tx
    .select({ sequence: auditEvents.sequence, hash: auditEvents.hash })
    .from(auditEvents)
    .orderBy(desc(auditEvents.sequence))
    .limit(1);
  const data: EventData = {
    ...change,
    publishedVersion: change.publishedVersion ?? null,
    publishedHash: change.publishedHash ?? null,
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
  await lockAudit(tx);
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
  return (
    (await verifyPublications(tx, events)) &&
    (await verifyTransparencyPublications(tx, events)) &&
    (await verifyGazettePublications(tx, events)) &&
    (await verifyProcurementPublications(tx, events)) &&
    (await verifyProtocolMovements(tx, events))
  );
}

async function verifyProtocolMovements(tx: OrgTransaction, events: AuditEvent[]) {
  const proofs = new Map(
    events
      .filter((event) => event.action.startsWith("protocol."))
      .map((event) => [event.objectId, event]),
  );
  for (const movement of await tx.select().from(protocolMovements)) {
    const proof = proofs.get(movement.id);
    if (
      !proof ||
      proof.action !== "protocol." + movement.kind ||
      proof.publishedVersion !== movement.sequence ||
      proof.publishedHash !== hashPublishedContent(movementFingerprintParts(movement))
    )
      return false;
    proofs.delete(movement.id);
  }
  return proofs.size === 0;
}

async function verifyProcurementPublications(tx: OrgTransaction, events: AuditEvent[]) {
  const proofs = new Map(
    events
      .filter((event) => event.action === "pncp.simulate")
      .map((event) => [event.objectId, [event.publishedVersion, event.publishedHash]]),
  );
  const rows = await tx
    .select({
      id: pncpProcesses.id,
      revision: pncpProcesses.revision,
      package: pncpProcesses.package,
      receipt: pncpProcesses.receipt,
      sourceId: pncpProcesses.sourceId,
    })
    .from(pncpProcesses)
    .where(eq(pncpProcesses.status, "simulated"));
  for (const row of rows) {
    const proof = proofs.get(row.id);
    if (
      !proof ||
      proof[0] !== row.revision ||
      proof[1] !== hashPublishedContent([row.package, row.receipt, row.sourceId])
    )
      return false;
    proofs.delete(row.id);
  }
  return proofs.size === 0;
}

async function verifyGazettePublications(tx: OrgTransaction, events: AuditEvent[]) {
  const unverified = new Map(
    events
      .filter(
        (event) => event.action === "gazette.publish" || event.action === "gazette.errata.publish",
      )
      .map((event) => [event.objectId, event.publishedHash]),
  );
  const editions = await tx
    .select({
      id: gazetteEditions.id,
      hash: gazetteEditions.hash,
      snapshot: gazetteReleases.snapshot,
    })
    .from(gazetteEditions)
    .innerJoin(gazetteReleases, eq(gazetteEditions.id, gazetteReleases.id));
  for (const edition of editions) {
    if (unverified.get(edition.id) !== hashPublishedContent([edition.snapshot, edition.hash]))
      return false;
    unverified.delete(edition.id);
  }
  return unverified.size === 0;
}

async function verifyTransparencyPublications(
  tx: OrgTransaction,
  events: AuditEvent[],
): Promise<boolean> {
  const fingerprints = new Map(
    events
      .filter((event) => event.action === "transparency.publish")
      .map((event) => [`${event.objectId}:${event.publishedVersion}`, event.publishedHash]),
  );
  const versions = await tx.select().from(transparencyPublications);
  for (const version of versions) {
    const key = `${version.objectId}:${version.revision}`;
    if (fingerprints.get(key) !== hashPublishedContent([version.sourceHash, version.payload]))
      return false;
    fingerprints.delete(key);
  }
  return fingerprints.size === 0;
}

async function verifyPublications(tx: OrgTransaction, events: AuditEvent[]): Promise<boolean> {
  const versions = await tx.select().from(siteVersions).orderBy(asc(siteVersions.version));
  const byVersion = new Map(versions.map((row) => [`${row.entryId}:${row.version}`, row]));
  const latest = new Map(versions.map((row) => [row.entryId, row]));
  const actions = new Map<string, AuditEvent>();
  for (const event of events) {
    if (event.action !== "site.publish" && event.action !== "site.unpublish") continue;
    actions.set(event.objectId, event);
    if (event.publishedVersion === null) continue;
    const version = byVersion.get(`${event.objectId}:${event.publishedVersion}`);
    if (!version || hashPublishedContent(version.payload) !== event.publishedHash) return false;
  }

  const entries = await tx
    .select({
      id: siteEntries.id,
      published: siteEntries.published,
      publishedAt: siteEntries.publishedAt,
    })
    .from(siteEntries);
  for (const entry of entries) {
    const event = actions.get(entry.id);
    actions.delete(entry.id);
    if (event?.action !== "site.publish") {
      if (entry.published !== null) return false;
      continue;
    }
    const version = latest.get(entry.id);
    if (
      !version ||
      !entry.published ||
      (event.publishedVersion !== null && version.version !== event.publishedVersion) ||
      entry.publishedAt?.getTime() !== version.publishedAt.getTime() ||
      hashPublishedContent(entry.published) !==
        (event.publishedHash ?? hashPublishedContent(version.payload))
    )
      return false;
  }
  return actions.size === 0;
}
