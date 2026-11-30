import {
  BadRequestException,
  Body,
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
  StreamableFile,
} from "@nestjs/common";
import {
  siteCreateSchema,
  siteEditSchema,
  siteKindSchema,
  siteMediaUploadSchema,
  siteSearchQuerySchema,
  siteSlugSchema,
  siteTransitionSchema,
} from "@portal/contracts";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { AdminAccess } from "../../platform/auth/admin-access.ts";
import { DatabaseService } from "../../platform/db/database.service.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { RevalidationQueue } from "../../platform/queue/revalidation.ts";
import { LocalStorage } from "../../platform/storage/local-storage.ts";
import { appendAudit, listAudit } from "../audit/index.ts";
import { PublicOrganizations } from "../orgs/index.ts";
import {
  createEntry,
  editEntry,
  listAdminEntries,
  listPublicEntries,
  listVersions,
  publishEntry,
  submitEntry,
  unpublishEntry,
} from "./site-content.ts";
import { readMedia, uploadMedia } from "./site-media.ts";
import { searchPublished } from "./site-search.ts";

const editors = ["admin", "editor", "implantacao"] as const;
const publishers = ["admin", "publicador", "implantacao"] as const;
const viewers = ["admin", "editor", "publicador", "implantacao"] as const;
const idSchema = z.uuid();
const hostnameSchema = z.hostname();

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new BadRequestException("Dados do conteúdo inválidos.");
  return result.data;
}

@Controller("admin/site")
export class AdminSiteController {
  constructor(
    @Inject(AdminAccess) private readonly admin: AdminAccess,
    @Inject(RevalidationQueue) private readonly revalidation: RevalidationQueue,
    @Inject(LocalStorage) private readonly storage: LocalStorage,
  ) {}

  @Get("entries/:kind")
  @Header("Cache-Control", "no-store")
  list(@Req() req: FastifyRequest, @Param("kind") kind: string) {
    return this.admin.run(req, viewers, (tx) => listAdminEntries(tx, parse(siteKindSchema, kind)));
  }

  @Post("entries")
  create(@Req() req: FastifyRequest, @Body() body: unknown) {
    return this.admin.run(req, editors, (tx, context) =>
      createEntry(tx, context, parse(siteCreateSchema, body)),
    );
  }

  @Patch("entries/:id")
  edit(@Req() req: FastifyRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.admin.run(req, editors, (tx, context) =>
      editEntry(tx, context, parse(idSchema, id), parse(siteEditSchema, body)),
    );
  }

  @Post("entries/:id/submit")
  @HttpCode(200)
  submit(@Req() req: FastifyRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.admin.run(req, editors, (tx, context) =>
      submitEntry(tx, context, parse(idSchema, id), parse(siteTransitionSchema, body).revision),
    );
  }

  @Post("entries/:id/publish")
  @HttpCode(200)
  publish(@Req() req: FastifyRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.admin.run(req, publishers, async (tx, context) => {
      const entry = await publishEntry(
        tx,
        context,
        parse(idSchema, id),
        parse(siteTransitionSchema, body).revision,
      );
      await this.revalidation.enqueue(tx, {
        orgId: context.orgId,
        kind: entry.payload.kind,
        slug: entry.slug,
      });
      return entry;
    });
  }

  @Post("entries/:id/unpublish")
  @HttpCode(200)
  unpublish(@Req() req: FastifyRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.admin.run(req, publishers, async (tx, context) => {
      const entry = await unpublishEntry(
        tx,
        context,
        parse(idSchema, id),
        parse(siteTransitionSchema, body).revision,
      );
      await this.revalidation.enqueue(tx, {
        orgId: context.orgId,
        kind: entry.payload.kind,
        slug: entry.slug,
      });
      return entry;
    });
  }

  @Get("entries/:id/versions")
  @Header("Cache-Control", "no-store")
  versions(@Req() req: FastifyRequest, @Param("id") id: string) {
    return this.admin.run(req, viewers, (tx) => listVersions(tx, parse(idSchema, id)));
  }

  @Get("entries/:id/audit")
  @Header("Cache-Control", "no-store")
  audit(@Req() req: FastifyRequest, @Param("id") id: string) {
    return this.admin.run(req, ["admin", "implantacao"], (tx) =>
      listAudit(tx, parse(idSchema, id)),
    );
  }

  @Get("media/:assetId")
  @Header("Cache-Control", "no-store")
  @Header("Content-Security-Policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'")
  @Header("X-Content-Type-Options", "nosniff")
  async media(@Req() req: FastifyRequest, @Param("assetId") id: string) {
    const { bytes, mediaType } = await this.admin.run(req, viewers, (tx, context) =>
      readMedia(tx, this.storage, context.orgId, parse(idSchema, id), false),
    );
    return new StreamableFile(bytes, { type: mediaType, length: bytes.length });
  }

  @Post("media")
  upload(@Req() req: FastifyRequest, @Body() body: unknown) {
    return this.admin.run(req, editors, async (tx, context) => {
      const { type, base64 } = parse(siteMediaUploadSchema, body);
      const asset = await uploadMedia(tx, this.storage, context.orgId, type, base64);
      await appendAudit(tx, context, {
        objectId: asset.assetId,
        action: "site.media.upload",
        before: null,
        after: null,
      });
      return asset;
    });
  }
}

@Controller("public/site")
export class PublicSiteController {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PublicOrganizations) private readonly organizations: PublicOrganizations,
    @Inject(LocalStorage) private readonly storage: LocalStorage,
  ) {}

  private async withHost<T>(
    host: string,
    operation: (tx: OrgTransaction, orgId: string) => Promise<T>,
    expectedOrg?: string,
  ) {
    const org = await this.organizations.resolve(
      parse(hostnameSchema, host.toLowerCase().replace(/\.$/, "")),
    );
    if (!org || (expectedOrg !== undefined && parse(idSchema, expectedOrg) !== org.orgId))
      throw new NotFoundException("Órgão não encontrado.");
    return (await this.database.access()).withOrg(org.orgId, (tx) => operation(tx, org.orgId));
  }

  @Get(":host/search")
  @Header("Cache-Control", "no-store")
  search(@Param("host") host: string, @Query("q") query: unknown) {
    return this.withHost(host, (tx) => searchPublished(tx, parse(siteSearchQuerySchema, query)));
  }

  @Get(":host/:kind")
  list(@Param("host") host: string, @Param("kind") kind: string, @Query("org") org?: string) {
    return this.withHost(host, (tx) => listPublicEntries(tx, parse(siteKindSchema, kind)), org);
  }

  @Get(":host/:kind/:slug")
  async getEntry(
    @Param("host") host: string,
    @Param("kind") kind: string,
    @Param("slug") slug: string,
    @Query("org") org?: string,
  ) {
    const [entry] = await this.withHost(
      host,
      (tx) => listPublicEntries(tx, parse(siteKindSchema, kind), parse(siteSlugSchema, slug)),
      org,
    );
    if (!entry) throw new NotFoundException("Conteúdo não encontrado.");
    return entry;
  }

  @Get(":host/media/:assetId")
  @Header("Content-Security-Policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'")
  @Header("X-Content-Type-Options", "nosniff")
  async media(@Param("host") host: string, @Param("assetId") id: string) {
    const { bytes, mediaType } = await this.withHost(host, (tx, orgId) =>
      readMedia(tx, this.storage, orgId, parse(idSchema, id), true),
    );
    return new StreamableFile(bytes, { type: mediaType, length: bytes.length });
  }
}
