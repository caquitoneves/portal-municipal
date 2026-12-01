import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import type {
  AdminSiteEntry,
  PublicSiteEntry,
  SiteCreate,
  SiteEdit,
  SiteKind,
  SitePayload,
  SiteVersion,
} from "@portal/contracts";
import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import type { AdminContext } from "../../platform/auth/admin-access.ts";
import { siteAssets, siteEntries, siteVersions } from "../../platform/db/schema/site.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { appendAudit, hashPublishedContent } from "../audit/index.ts";

type Entry = typeof siteEntries.$inferSelect;

function snapshot(entry: Entry) {
  return {
    kind: entry.kind,
    state: entry.state,
    title: entry.draft.title,
    revision: entry.revision,
  };
}

function adminEntry(entry: Entry): AdminSiteEntry {
  return {
    id: entry.id,
    slug: entry.slug,
    parentId: entry.parentId,
    payload: entry.draft,
    state: entry.state,
    revision: entry.revision,
    publishedAt: entry.publishedAt?.toISOString() ?? null,
    submittedBy: entry.submittedBy,
  };
}

async function verifyImage(tx: OrgTransaction, payload: SitePayload): Promise<void> {
  if (payload.kind !== "news" || !payload.image) return;
  const [asset] = await tx
    .select({ id: siteAssets.id })
    .from(siteAssets)
    .where(eq(siteAssets.id, payload.image.assetId))
    .limit(1);
  if (!asset) throw new BadRequestException("Imagem não encontrada no órgão ativo.");
}

export async function listAdminEntries(
  tx: OrgTransaction,
  kind: SiteKind,
): Promise<AdminSiteEntry[]> {
  const entries = await tx
    .select()
    .from(siteEntries)
    .where(eq(siteEntries.kind, kind))
    .orderBy(asc(siteEntries.slug));
  return entries.map(adminEntry);
}

export async function listPublicEntries(
  tx: OrgTransaction,
  kind: SiteKind,
  slug?: string,
): Promise<PublicSiteEntry[]> {
  const entries = await tx
    .select({
      id: siteEntries.id,
      slug: siteEntries.slug,
      parentId: siteEntries.parentId,
      payload: siteEntries.published,
      publishedAt: siteEntries.publishedAt,
      originalPublishedAt: siteEntries.originalPublishedAt,
    })
    .from(siteEntries)
    .where(
      and(
        eq(siteEntries.kind, kind),
        isNotNull(siteEntries.published),
        slug === undefined ? undefined : eq(siteEntries.slug, slug),
      ),
    )
    .orderBy(
      kind === "news"
        ? desc(sql`coalesce(${siteEntries.originalPublishedAt}, ${siteEntries.publishedAt})`)
        : desc(siteEntries.publishedAt),
      asc(siteEntries.slug),
    );
  return entries.map(({ publishedAt, originalPublishedAt, payload, ...entry }) => ({
    ...entry,
    payload: payload!,
    publishedAt: publishedAt!.toISOString(),
    originalPublishedAt: originalPublishedAt?.toISOString() ?? null,
  }));
}

export async function createEntry(
  tx: OrgTransaction,
  context: AdminContext,
  input: SiteCreate,
): Promise<AdminSiteEntry> {
  const { payload, parentId, slug } = input;
  if (parentId) {
    if (payload.kind !== "page" && payload.kind !== "org-unit") {
      throw new BadRequestException("Somente páginas e unidades podem ter um pai.");
    }
    const [parent] = await tx
      .select({ kind: siteEntries.kind })
      .from(siteEntries)
      .where(eq(siteEntries.id, parentId))
      .limit(1);
    if (parent?.kind !== payload.kind)
      throw new BadRequestException("Pai inválido para este tipo no órgão ativo.");
  }
  await verifyImage(tx, payload);
  const [entry] = await tx
    .insert(siteEntries)
    .values({
      orgId: context.orgId,
      kind: payload.kind,
      slug,
      parentId,
      draft: payload,
    })
    .onConflictDoNothing({ target: [siteEntries.orgId, siteEntries.kind, siteEntries.slug] })
    .returning();
  if (!entry) throw new ConflictException("Já existe conteúdo com esse endereço.");
  await appendAudit(tx, context, {
    objectId: entry.id,
    action: "site.create",
    before: null,
    after: snapshot(entry),
  });
  return adminEntry(entry);
}

async function lockEntry(tx: OrgTransaction, id: string, revision: number): Promise<Entry> {
  const [entry] = await tx.select().from(siteEntries).where(eq(siteEntries.id, id)).for("update");
  if (!entry) throw new NotFoundException("Conteúdo não encontrado.");
  if (entry.revision !== revision)
    throw new ConflictException("O conteúdo mudou. Recarregue antes de salvar.");
  return entry;
}

export async function editEntry(
  tx: OrgTransaction,
  context: AdminContext,
  id: string,
  input: SiteEdit,
): Promise<AdminSiteEntry> {
  const previous = await lockEntry(tx, id, input.revision);
  if (previous.kind !== input.payload.kind)
    throw new BadRequestException("O tipo do conteúdo é fixo.");
  await verifyImage(tx, input.payload);
  const [entry] = await tx
    .update(siteEntries)
    .set({
      draft: input.payload,
      state: "draft",
      submittedBy: null,
      revision: previous.revision + 1,
    })
    .where(eq(siteEntries.id, id))
    .returning();
  await appendAudit(tx, context, {
    objectId: id,
    action: "site.edit",
    before: snapshot(previous),
    after: snapshot(entry!),
  });
  return adminEntry(entry!);
}

export async function submitEntry(
  tx: OrgTransaction,
  context: AdminContext,
  id: string,
  revision: number,
): Promise<AdminSiteEntry> {
  const previous = await lockEntry(tx, id, revision);
  if (previous.state !== "draft")
    throw new ConflictException("Somente um rascunho pode ser enviado para revisão.");
  const [entry] = await tx
    .update(siteEntries)
    .set({ state: "review", submittedBy: context.userId, revision: previous.revision + 1 })
    .where(eq(siteEntries.id, id))
    .returning();
  await appendAudit(tx, context, {
    objectId: id,
    action: "site.submit",
    before: snapshot(previous),
    after: snapshot(entry!),
  });
  return adminEntry(entry!);
}

export async function publishEntry(
  tx: OrgTransaction,
  context: AdminContext,
  id: string,
  revision: number,
): Promise<AdminSiteEntry> {
  const previous = await lockEntry(tx, id, revision);
  if (previous.state !== "review")
    throw new ConflictException("Envie o conteúdo para revisão antes de publicar.");
  if (previous.submittedBy === context.userId)
    throw new ForbiddenException(
      "Quem enviou para revisão não pode publicar. Peça a outra pessoa com papel de publicador.",
    );
  if (previous.parentId) {
    const [parent] = await tx
      .select({ publishedAt: siteEntries.publishedAt })
      .from(siteEntries)
      .where(eq(siteEntries.id, previous.parentId))
      .for("update");
    if (!parent?.publishedAt) throw new ConflictException("Publique o conteúdo pai primeiro.");
  }
  await verifyImage(tx, previous.draft);
  const [last] = await tx
    .select({ version: siteVersions.version })
    .from(siteVersions)
    .where(eq(siteVersions.entryId, id))
    .orderBy(desc(siteVersions.version))
    .limit(1);
  const version = (last?.version ?? 0) + 1;
  const publishedAt = new Date();
  const [entry] = await tx
    .update(siteEntries)
    .set({
      published: previous.draft,
      publishedAt,
      state: "published",
      submittedBy: null,
      revision: previous.revision + 1,
    })
    .where(eq(siteEntries.id, id))
    .returning();
  await tx.insert(siteVersions).values({
    orgId: context.orgId,
    entryId: id,
    actorId: context.userId,
    version,
    payload: previous.draft,
    publishedAt,
  });
  await appendAudit(tx, context, {
    objectId: id,
    action: "site.publish",
    publishedVersion: version,
    publishedHash: hashPublishedContent(previous.draft),
    before: snapshot(previous),
    after: snapshot(entry!),
  });
  return adminEntry(entry!);
}

export async function unpublishEntry(
  tx: OrgTransaction,
  context: AdminContext,
  id: string,
  revision: number,
): Promise<AdminSiteEntry> {
  const previous = await lockEntry(tx, id, revision);
  if (!previous.published) throw new ConflictException("O conteúdo já está fora do ar.");

  const [publishedChild] = await tx
    .select({ id: siteEntries.id })
    .from(siteEntries)
    .where(and(eq(siteEntries.parentId, id), isNotNull(siteEntries.publishedAt)))
    .limit(1);
  if (publishedChild) {
    throw new ConflictException("Retire do ar os conteúdos filhos primeiro.");
  }

  const [entry] = await tx
    .update(siteEntries)
    .set({
      published: null,
      publishedAt: null,
      state: "draft",
      revision: previous.revision + 1,
    })
    .where(eq(siteEntries.id, id))
    .returning();
  await appendAudit(tx, context, {
    objectId: id,
    action: "site.unpublish",
    before: snapshot(previous),
    after: snapshot(entry!),
  });
  return adminEntry(entry!);
}

export async function listVersions(tx: OrgTransaction, id: string): Promise<SiteVersion[]> {
  const [entry] = await tx
    .select({ id: siteEntries.id })
    .from(siteEntries)
    .where(eq(siteEntries.id, id))
    .limit(1);
  if (!entry) throw new NotFoundException("Conteúdo não encontrado.");
  const versions = await tx
    .select({
      version: siteVersions.version,
      payload: siteVersions.payload,
      publishedAt: siteVersions.publishedAt,
    })
    .from(siteVersions)
    .where(eq(siteVersions.entryId, id))
    .orderBy(desc(siteVersions.version));
  return versions.map(({ publishedAt, ...version }) => ({
    ...version,
    publishedAt: publishedAt.toISOString(),
  }));
}
