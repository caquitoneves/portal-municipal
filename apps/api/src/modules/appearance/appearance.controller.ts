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
  Req,
} from "@nestjs/common";
import {
  aparenciaPadrao,
  appearancePublishSchema,
  appearanceSaveSchema,
  brasaoUploadSchema,
  publicHostSchema,
  type Appearance,
} from "@portal/contracts";
import { eq } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import type { z } from "zod";
import { AdminAccess } from "../../platform/auth/admin-access.ts";
import { DatabaseService } from "../../platform/db/database.service.ts";
import { orgAppearance } from "../../platform/db/schema/appearance.ts";
import { orgModules } from "../../platform/db/schema/orgs.ts";
import { siteAssets } from "../../platform/db/schema/site.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { LocalStorage } from "../../platform/storage/local-storage.ts";
import { appendAudit } from "../audit/index.ts";
import { PublicOrganizations } from "../orgs/index.ts";
import { validarBrasao } from "./brasao.ts";

function checked<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new BadRequestException(result.error.issues[0]?.message ?? "Aparência inválida.");
  return result.data;
}
async function read(tx: OrgTransaction) {
  const [row] = await tx.select().from(orgAppearance).limit(1);
  return row;
}
function view(row: Awaited<ReturnType<typeof read>>) {
  return row
    ? {
        draft: row.draft,
        published: row.published,
        revision: row.revision,
        publishedAt: row.publishedAt?.toISOString() ?? null,
      }
    : { draft: aparenciaPadrao(), published: null, revision: 0, publishedAt: null };
}
async function verifyAssets(
  tx: OrgTransaction,
  draft: Appearance,
  storage: LocalStorage,
  orgId: string,
) {
  if (draft.capa === "foto" && !draft.fotoCapa)
    throw new BadRequestException("Envie uma foto para a capa.");

  for (const [reference, allowed] of [
    [draft.brasao, ["image/png", "image/svg+xml"]],
    [draft.fotoCapa, ["image/png", "image/jpeg", "image/webp"]],
  ] as const) {
    if (!reference) continue;
    const [asset] = await tx
      .select({ type: siteAssets.mediaType })
      .from(siteAssets)
      .where(eq(siteAssets.id, reference.assetId))
      .limit(1);
    if (!asset || !allowed.some((type) => type === asset.type)) {
      throw new BadRequestException(
        "A imagem precisa pertencer ao órgão ativo e ter um formato aceito.",
      );
    }
    const bytes = await storage.read(orgId, reference.assetId).catch(() => null);
    if (!bytes) throw new BadRequestException("O arquivo associado não está disponível.");
    if (
      reference === draft.brasao &&
      (asset.type === "image/png" || asset.type === "image/svg+xml")
    ) {
      const validation = validarBrasao(bytes, asset.type);
      if (!validation.ok) throw new BadRequestException(validation.motivo);
    }
  }
}

@Controller("admin/appearance")
export class AdminAppearanceController {
  constructor(
    @Inject(AdminAccess) private readonly admin: AdminAccess,
    @Inject(LocalStorage) private readonly storage: LocalStorage,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  read(@Req() request: FastifyRequest) {
    return this.admin.run(request, ["admin"], async (tx) => view(await read(tx)));
  }
  @Patch()
  @Header("Cache-Control", "no-store")
  save(@Req() request: FastifyRequest, @Body() body: unknown) {
    return this.admin.run(request, ["admin"], async (tx, context) => {
      const { revision, appearance } = checked(appearanceSaveSchema, body);
      await verifyAssets(tx, appearance, this.storage, context.orgId);
      const [existing] = await tx.select().from(orgAppearance).for("update");
      if ((existing?.revision ?? 0) !== revision)
        throw new ConflictException("A aparência mudou. Recarregue antes de salvar.");
      const [row] = existing
        ? await tx
            .update(orgAppearance)
            .set({ draft: appearance, revision: revision + 1 })
            .where(eq(orgAppearance.orgId, context.orgId))
            .returning()
        : await tx
            .insert(orgAppearance)
            .values({ orgId: context.orgId, draft: appearance, revision: 1 })
            .onConflictDoNothing()
            .returning();
      if (!row) throw new ConflictException("A aparência mudou. Recarregue antes de salvar.");
      await appendAudit(tx, context, {
        objectId: context.orgId,
        action: "appearance.save",
        before: null,
        after: null,
      });
      return view(row);
    });
  }
  @Post("publish")
  @Header("Cache-Control", "no-store")
  @HttpCode(200)
  publish(@Req() request: FastifyRequest, @Body() body: unknown) {
    return this.admin.run(request, ["admin"], async (tx, context) => {
      const { revision } = checked(appearancePublishSchema, body);
      const [existing] = await tx.select().from(orgAppearance).for("update");
      if (!existing || existing.revision !== revision)
        throw new ConflictException("Salve a versão atual antes de publicar.");
      await verifyAssets(tx, existing.draft, this.storage, context.orgId);
      const [row] = await tx
        .update(orgAppearance)
        .set({ published: existing.draft, publishedAt: new Date(), revision: revision + 1 })
        .where(eq(orgAppearance.orgId, context.orgId))
        .returning();
      await appendAudit(tx, context, {
        objectId: context.orgId,
        action: "appearance.publish",
        before: null,
        after: null,
      });
      return view(row);
    });
  }
  @Post("crest")
  @Header("Cache-Control", "no-store")
  crest(@Req() request: FastifyRequest, @Body() body: unknown) {
    return this.admin.run(request, ["admin"], async (tx, context) => {
      const { type, base64 } = checked(brasaoUploadSchema, body);
      const bytes = Buffer.from(base64, "base64");
      if (bytes.length > 524288) throw new BadRequestException("O brasão deve ter até 512 KiB.");
      const validation = validarBrasao(bytes, type);
      if (!validation.ok) throw new BadRequestException(validation.motivo);
      const [asset] = await tx
        .insert(siteAssets)
        .values({ orgId: context.orgId, mediaType: type, size: bytes.length })
        .returning({ id: siteAssets.id });
      await this.storage.write(context.orgId, asset!.id, bytes);
      await appendAudit(tx, context, {
        objectId: asset!.id,
        action: "appearance.crest.upload",
        before: null,
        after: null,
      });
      return { assetId: asset!.id };
    });
  }
}

@Controller("public/appearance")
export class PublicAppearanceController {
  constructor(
    @Inject(PublicOrganizations) private readonly organizations: PublicOrganizations,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}
  @Get(":host")
  async read(@Param("host") host: string) {
    const profile = await this.organizations.resolve(checked(publicHostSchema, host.toLowerCase()));
    if (!profile) throw new NotFoundException("Órgão não encontrado.");
    return (await this.database.access()).withOrg(profile.orgId, async (tx) => {
      const [row, modules] = await Promise.all([read(tx), tx.select().from(orgModules)]);
      return {
        appearance: row?.published ?? aparenciaPadrao(profile.theme.primary),
        configured: !!row?.published,
        modulos: modules.filter((module) => module.enabled).map((module) => module.module),
      };
    });
  }
}
