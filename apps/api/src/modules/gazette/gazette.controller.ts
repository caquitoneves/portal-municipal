import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  ServiceUnavailableException,
  StreamableFile,
} from "@nestjs/common";
import {
  gazetteActActionSchema,
  gazetteActInputSchema,
  gazetteActSchema,
  gazetteAssemblySchema,
  gazetteConfirmationSchema,
  gazetteEditActSchema,
  gazetteHashSchema,
  gazetteQuerySchema,
  publicHostSchema,
} from "@portal/contracts";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { AdminAccess } from "../../platform/auth/admin-access.ts";
import { digest, sessionToken } from "../../platform/auth/session.ts";
import { DatabaseService } from "../../platform/db/database.service.ts";
import { identityQueries } from "../../platform/db/identity-queries.ts";
import { gazetteActs, gazetteEditions, gazetteReleases } from "../../platform/db/schema/gazette.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { LocalStorage } from "../../platform/storage/local-storage.ts";
import { appendAudit } from "../audit/index.ts";
import { PublicOrganizations } from "../orgs/index.ts";
import {
  assemble,
  digestPdf,
  lockGazette,
  pdfKey,
  pendingRelease,
  publicationRows,
  publishedEdition,
  requireGazette,
  withErratas,
} from "./editions.ts";
import { GazetteWorker } from "./gazette-worker.ts";

const editors = ["admin", "editor"] as const;
const reviewers = ["admin", "publicador"] as const;
const closers = ["admin", "diario_responsavel"] as const;
const operators = ["admin", "editor", "publicador", "diario_responsavel"] as const;

function parse<T>(schema: z.ZodType<T>, value: unknown) {
  const result = schema.safeParse(value);
  if (!result.success) throw new BadRequestException("Confira os campos do Diário.");
  return result.data;
}

async function original(tx: OrgTransaction, id: string | null) {
  if (!id) return;
  const [exists] = await tx
    .select({ id: gazetteEditions.id })
    .from(gazetteEditions)
    .where(eq(gazetteEditions.id, id));
  if (!exists) throw new NotFoundException("Edição original não encontrada.");
}

async function organization(tx: OrgTransaction, req: FastifyRequest, orgId: string) {
  const name = (await identityQueries(tx).listSessionOrgs(digest(sessionToken(req)!))).find(
    (row) => row.orgId === orgId,
  )?.name;
  if (!name) throw new NotFoundException("Órgão não encontrado.");
  return name;
}

@Controller("admin/gazette")
export class AdminGazetteController {
  constructor(
    @Inject(AdminAccess) private readonly admin: AdminAccess,
    @Inject(GazetteWorker) private readonly worker: GazetteWorker,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  list(@Req() req: FastifyRequest) {
    return this.admin.run(req, operators, async (tx) => {
      await requireGazette(tx);
      const acts = await tx.select().from(gazetteActs).orderBy(desc(gazetteActs.id));
      const published = await tx
        .select({
          id: gazetteReleases.id,
          year: gazetteReleases.year,
          number: gazetteReleases.number,
        })
        .from(gazetteEditions)
        .innerJoin(gazetteReleases, eq(gazetteEditions.id, gazetteReleases.id))
        .orderBy(desc(gazetteReleases.year), desc(gazetteReleases.number));
      return {
        acts: acts.map((act) => gazetteActSchema.parse({ ...act, used: act.releaseId !== null })),
        pending: await pendingRelease(tx),
        published,
      };
    });
  }

  @Post("acts")
  @Header("Cache-Control", "no-store")
  create(@Req() req: FastifyRequest, @Body() raw: unknown) {
    const input = parse(gazetteActInputSchema, raw);
    return this.admin.run(req, editors, async (tx, context) => {
      await requireGazette(tx);
      await original(tx, input.correctionOf);
      const [act] = await tx
        .insert(gazetteActs)
        .values({ ...input, orgId: context.orgId })
        .returning({ id: gazetteActs.id });
      await appendAudit(tx, context, {
        action: "gazette.act.create",
        objectId: act!.id,
        before: null,
        after: null,
      });
      return { id: act!.id };
    });
  }

  @Patch("acts/:id")
  @Header("Cache-Control", "no-store")
  update(@Req() req: FastifyRequest, @Param("id") rawId: string, @Body() raw: unknown) {
    const id = parse(z.uuid(), rawId);
    const { act, revision } = parse(gazetteEditActSchema, raw);
    return this.admin.run(req, editors, async (tx, context) => {
      await requireGazette(tx);
      await original(tx, act.correctionOf);
      const [changed] = await tx
        .update(gazetteActs)
        .set({ ...act, revision: revision + 1 })
        .where(
          and(
            eq(gazetteActs.id, id),
            eq(gazetteActs.revision, revision),
            eq(gazetteActs.state, "draft"),
          ),
        )
        .returning({ id: gazetteActs.id });
      if (!changed) throw new ConflictException("A matéria já mudou ou saiu do rascunho.");
      await appendAudit(tx, context, {
        action: "gazette.act.edit",
        objectId: id,
        before: null,
        after: null,
      });
      return { id };
    });
  }

  @Post("acts/:id/action")
  @Header("Cache-Control", "no-store")
  transition(@Req() req: FastifyRequest, @Param("id") rawId: string, @Body() raw: unknown) {
    const id = parse(z.uuid(), rawId);
    const { action, revision } = parse(gazetteActActionSchema, raw);
    const submit = action === "submit";
    return this.admin.run(req, submit ? editors : reviewers, async (tx, context) => {
      await requireGazette(tx);
      const [changed] = await tx
        .update(gazetteActs)
        .set({ state: submit ? "submitted" : "approved", revision: revision + 1 })
        .where(
          and(
            eq(gazetteActs.id, id),
            eq(gazetteActs.revision, revision),
            eq(gazetteActs.state, submit ? "draft" : "submitted"),
          ),
        )
        .returning({ id: gazetteActs.id });
      if (!changed) throw new ConflictException("A matéria mudou ou não está na etapa indicada.");
      await appendAudit(tx, context, {
        action: "gazette.act." + action,
        objectId: id,
        before: null,
        after: null,
      });
      return { id };
    });
  }

  @Post("preview")
  @Header("Cache-Control", "no-store")
  @HttpCode(200)
  preview(@Req() req: FastifyRequest, @Body() raw: unknown) {
    const { actIds } = parse(gazetteAssemblySchema, raw);
    return this.admin.run(req, closers, async (tx, { orgId }) => {
      await requireGazette(tx);
      return assemble(tx, await organization(tx, req, orgId), actIds);
    });
  }

  @Post("publish")
  @Header("Cache-Control", "no-store")
  @HttpCode(202)
  publish(@Req() req: FastifyRequest, @Body() raw: unknown) {
    const input = parse(gazetteConfirmationSchema, raw);
    return this.admin.run(req, closers, async (tx, context) => {
      await requireGazette(tx);
      await lockGazette(tx);
      const { edition, previewHash } = await assemble(
        tx,
        await organization(tx, req, context.orgId),
        input.actIds,
      );
      if (previewHash !== input.previewHash)
        throw new ConflictException("A composição mudou. Gere e confira outra prévia.");
      const id = randomUUID();
      const { orgId, userId, ip } = context;
      await tx.insert(gazetteReleases).values({
        id,
        orgId,
        year: edition.year,
        number: edition.number,
        snapshot: { ...edition, id },
        actorId: userId,
        ip,
      });
      await tx
        .update(gazetteActs)
        .set({ releaseId: id })
        .where(inArray(gazetteActs.id, input.actIds));
      await this.worker.enqueue(tx, { orgId, id });
      await appendAudit(tx, context, {
        action: "gazette.close",
        objectId: id,
        before: null,
        after: null,
      });
      return { id };
    });
  }

  @Post("retry")
  @Header("Cache-Control", "no-store")
  @HttpCode(202)
  retry(@Req() req: FastifyRequest) {
    return this.admin.run(req, closers, async (tx, { orgId }) => {
      await requireGazette(tx);
      const pending = await pendingRelease(tx);
      if (!pending) throw new NotFoundException("Não há edição aguardando publicação.");
      await this.worker.enqueue(tx, { orgId, id: pending.id });
      return { id: pending.id };
    });
  }
}

const integerParam = z.coerce.number().int().min(1).max(2147483647);

@Controller("public/gazette/:host")
export class PublicGazetteController {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PublicOrganizations) private readonly organizations: PublicOrganizations,
    @Inject(LocalStorage) private readonly storage: LocalStorage,
  ) {}

  private async run<T>(host: string, operation: (tx: OrgTransaction, orgId: string) => Promise<T>) {
    const org = await this.organizations.resolve(parse(publicHostSchema, host));
    if (!org) throw new NotFoundException("Órgão não encontrado.");
    return (await this.database.access()).withOrg(org.orgId, async (tx) => {
      await requireGazette(tx);
      return operation(tx, org.orgId);
    });
  }

  @Get()
  @Header("Cache-Control", "no-store")
  list(@Param("host") host: string, @Query() raw: unknown) {
    const filter = parse(gazetteQuerySchema, raw);
    return this.run(host, async (tx) => {
      const [latest] = await publicationRows(tx)
        .orderBy(desc(gazetteReleases.year), desc(gazetteReleases.number))
        .limit(1);
      const search = filter.query?.replace(/[\\%_]/g, "\\$&");
      const rows = await publicationRows(tx)
        .where(
          and(
            filter.date ? sql`${gazetteReleases.snapshot}->>'date' = ${filter.date}` : undefined,
            filter.number ? eq(gazetteReleases.number, filter.number) : undefined,
            filter.kind || search
              ? sql`exists (
          select 1 from jsonb_array_elements(${gazetteReleases.snapshot}->'acts') as act
          where ${and(
            filter.kind ? sql`act->>'kind' = ${filter.kind}` : undefined,
            search
              ? sql`concat_ws(' ', act->>'title', act->>'department', act->>'body') ilike ${"%" + search + "%"}`
              : undefined,
          )}
        )`
              : undefined,
          ),
        )
        .orderBy(desc(gazetteReleases.year), desc(gazetteReleases.number))
        .limit(11)
        .offset((filter.page - 1) * 10);
      const editions = [];
      for (const row of rows.slice(0, 10)) editions.push(await withErratas(tx, row));
      return {
        latest: latest ? await withErratas(tx, latest) : null,
        editions,
        hasMore: rows.length > 10,
      };
    });
  }

  @Get("edition/:year/:number")
  @Header("Cache-Control", "no-store")
  edition(
    @Param("host") host: string,
    @Param("year") year: string,
    @Param("number") number: string,
    @Query("hash") rawHash?: string,
  ) {
    const hash = rawHash === undefined ? undefined : parse(gazetteHashSchema, rawHash);
    return this.run(host, async (tx, orgId) => {
      const edition = await publishedEdition(
        tx,
        parse(integerParam, year),
        parse(integerParam, number),
      );
      const bytes = await this.storage
        .read(orgId, pdfKey(edition.id, edition.hash))
        .catch(() => null);
      const intact = bytes !== null && digestPdf(bytes) === edition.hash;
      return {
        edition,
        intact,
        matches: hash === undefined ? null : intact && hash === edition.hash,
      };
    });
  }

  @Get("edition/:year/:number/pdf")
  @Header("Cache-Control", "no-store")
  @Header("X-Content-Type-Options", "nosniff")
  pdf(@Param("host") host: string, @Param("year") year: string, @Param("number") number: string) {
    return this.run(host, async (tx, orgId) => {
      const edition = await publishedEdition(
        tx,
        parse(integerParam, year),
        parse(integerParam, number),
      );
      const bytes = await this.storage
        .read(orgId, pdfKey(edition.id, edition.hash))
        .catch(() => null);
      if (!bytes || digestPdf(bytes) !== edition.hash)
        throw new ServiceUnavailableException("PDF indisponível para conferência de integridade.");
      return new StreamableFile(bytes, {
        type: "application/pdf",
        disposition:
          'attachment; filename="diario-' + edition.year + "-" + edition.number + '.pdf"',
      });
    });
  }
}
