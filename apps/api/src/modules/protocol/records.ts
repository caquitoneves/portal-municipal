import { createHash } from "node:crypto";
import { BadRequestException, NotFoundException, StreamableFile } from "@nestjs/common";
import {
  protocolCatalogSchema,
  protocolMaxFileBytes,
  type ProtocolUpload,
} from "@portal/contracts";
import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
import { orgModules } from "../../platform/db/schema/orgs.ts";
import {
  movementFingerprintParts,
  protocolMovements,
  type ProtocolStoredFile,
  protocolRequests,
} from "../../platform/db/schema/protocol.ts";
import { siteEntries } from "../../platform/db/schema/site.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { appendAudit, hashPublishedContent } from "../audit/index.ts";
import { matchesMediaType } from "../site/site-media.ts";
import { protocolServices } from "@portal/contracts";

export type RequestRow = typeof protocolRequests.$inferSelect;
type Movement = typeof protocolMovements.$inferInsert;
type EventAuthor = { orgId: string; ip: string; userId: string | null };

export async function requireProtocol(tx: OrgTransaction) {
  const [enabled] = await tx
    .select({ module: orgModules.module })
    .from(orgModules)
    .where(and(eq(orgModules.module, "protocolo"), eq(orgModules.enabled, true)));
  if (!enabled) throw new NotFoundException("Protocolo indisponível para este órgão.");
}

export async function catalog(tx: OrgTransaction) {
  const rows = await tx
    .select({ slug: siteEntries.slug, published: siteEntries.published })
    .from(siteEntries)
    .where(
      and(
        eq(siteEntries.kind, "service"),
        inArray(siteEntries.slug, protocolServices),
        isNotNull(siteEntries.published),
      ),
    );
  return protocolCatalogSchema.parse(
    rows
      .flatMap(({ slug, published }) =>
        published?.kind === "service" ? [{ slug, title: published.title }] : [],
      )
      .sort((a, b) => a.title.localeCompare(b.title, "pt-BR")),
  );
}

export async function sectors(tx: OrgTransaction) {
  const rows = await tx
    .select({ id: siteEntries.id, slug: siteEntries.slug, published: siteEntries.published })
    .from(siteEntries)
    .where(and(eq(siteEntries.kind, "org-unit"), isNotNull(siteEntries.published)))
    .orderBy(asc(siteEntries.slug));
  return rows.flatMap(({ id, slug, published }) =>
    published?.kind === "org-unit" ? [{ id, slug, title: published.title }] : [],
  );
}

export function checkFiles(files: ProtocolUpload[]): ProtocolStoredFile[] {
  return files.map((file) => {
    const buffer = Buffer.from(file.data, "base64");
    const valid =
      file.mediaType === "application/pdf"
        ? buffer.subarray(0, 5).equals(Buffer.from("%PDF-")) &&
          buffer.subarray(-1024).includes("%%EOF")
        : matchesMediaType(buffer, file.mediaType);
    if (!valid || buffer.length > protocolMaxFileBytes) {
      throw new BadRequestException("Confira o tipo e o limite de 320 KiB de cada arquivo.");
    }
    return {
      ...file,
      size: buffer.length,
      sha256: createHash("sha256").update(buffer).digest("hex"),
    };
  });
}

export async function addMovement(
  tx: OrgTransaction,
  author: EventAuthor,
  event: Omit<Movement, "orgId">,
) {
  const [saved] = await tx
    .insert(protocolMovements)
    .values({ orgId: author.orgId, ...event })
    .returning();
  await appendAudit(tx, author, {
    objectId: saved!.id,
    action: "protocol." + event.kind,
    before: null,
    after: null,
    publishedVersion: event.sequence,
    publishedHash: hashPublishedContent(movementFingerprintParts(saved!)),
  });
}

export function summarize(row: RequestRow) {
  return {
    id: row.id,
    protocol: row.protocol,
    subject: row.subject,
    status: row.status,
    openedAt: row.openedAt.toISOString(),
    due: row.due,
    sectorId: row.sectorId,
    sector: row.sector,
    revision: row.revision,
  };
}

export async function history(tx: OrgTransaction, id: string) {
  const rows = await tx
    .select()
    .from(protocolMovements)
    .where(eq(protocolMovements.requestId, id))
    .orderBy(asc(protocolMovements.sequence));
  return rows.map(({ id, sequence, at, kind, message, sector, files }) => ({
    id,
    sequence,
    at: at.toISOString(),
    kind,
    message,
    sector,
    files: files.map(({ name, mediaType, size, sha256 }) => ({ name, mediaType, size, sha256 })),
  }));
}

const fileExtensions = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
export async function document(
  tx: OrgTransaction,
  requestId: string,
  movementId: string,
  index: number,
) {
  const [event] = await tx
    .select({ files: protocolMovements.files })
    .from(protocolMovements)
    .where(and(eq(protocolMovements.id, movementId), eq(protocolMovements.requestId, requestId)));
  const file = event?.files[index];
  if (!file) throw new NotFoundException("Documento não encontrado.");
  const bytes = Buffer.from(file.data, "base64");
  if (createHash("sha256").update(bytes).digest("hex") !== file.sha256)
    throw new NotFoundException("Documento indisponível.");
  return new StreamableFile(bytes, {
    type: file.mediaType,
    disposition:
      'attachment; filename="protocolo-anexo-' +
      (index + 1) +
      "." +
      fileExtensions[file.mediaType] +
      '"',
  });
}
