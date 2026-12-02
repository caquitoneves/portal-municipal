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
  StreamableFile,
} from "@nestjs/common";
import {
  pncpDocument,
  pncpFilterSchema,
  pncpFormSchema,
  pncpProfiles,
  pncpQueueSchema,
  pncpSaveSchema,
  pncpWarning,
  publicHostSchema,
  type PncpForm,
} from "@portal/contracts";
import { desc, eq } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { AdminAccess } from "../../platform/auth/admin-access.ts";
import { DatabaseService } from "../../platform/db/database.service.ts";
import { pncpProcesses } from "../../platform/db/schema/pncp.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { appendAudit, hashPublishedContent } from "../audit/index.ts";
import { PublicOrganizations } from "../orgs/index.ts";
import { celulaCsv } from "../transparency/consulta.ts";
import { pdfSummary, validatePncpPackage } from "./package.ts";
import {
  adminRecord,
  gazetteSources,
  listPublicProcurements,
  requireProcurement,
} from "./records.ts";
import { PncpWorker } from "./worker.ts";

const editors = ["editor", "admin"] as const;
const closers = ["publicador", "admin"] as const;
const operators = ["editor", "publicador", "admin"] as const;
const revisionSchema = z.strictObject({ revision: z.number().int().positive() });
const noStore = "no-store";

function parse<T>(schema: z.ZodType<T>, value: unknown) {
  const result = schema.safeParse(value);
  if (!result.success)
    throw new BadRequestException("Confira os campos da contratação e o tamanho dos anexos.");
  return result.data;
}
async function editRow(tx: OrgTransaction, id: string, revision: number) {
  const [row] = await tx.select().from(pncpProcesses).where(eq(pncpProcesses.id, id)).for("update");
  if (!row) throw new NotFoundException("Contratação não encontrada.");
  if (row.revision !== revision)
    throw new ConflictException("A contratação foi atualizada. Recarregue os dados.");
  return row;
}
function editable(status: string) {
  if (!["draft", "validated", "error"].includes(status)) {
    throw new ConflictException("Esta versão já foi enfileirada ou publicada.");
  }
}
async function checkSource(tx: OrgTransaction, form: PncpForm) {
  if (form.sourceId && !(await gazetteSources(tx, form.sourceId)).length) {
    throw new NotFoundException("Aviso ou extrato publicado no Diário não encontrado.");
  }
}

@Controller("admin/pncp")
export class AdminPncpController {
  constructor(
    @Inject(AdminAccess) private readonly admin: AdminAccess,
    @Inject(PncpWorker) private readonly worker: PncpWorker,
  ) {}

  @Get()
  @Header("Cache-Control", noStore)
  list(@Req() req: FastifyRequest) {
    return this.admin.run(req, operators, async (tx) => {
      await requireProcurement(tx);
      const rows = await tx.select().from(pncpProcesses).orderBy(desc(pncpProcesses.id));
      return { processes: rows.map(adminRecord), gazette: await gazetteSources(tx) };
    });
  }

  @Post()
  @Header("Cache-Control", noStore)
  create(@Req() req: FastifyRequest, @Body() raw: unknown) {
    const form = parse(pncpFormSchema, raw);
    return this.admin.run(req, editors, async (tx, context) => {
      await requireProcurement(tx);
      await checkSource(tx, form);
      const [row] = await tx
        .insert(pncpProcesses)
        .values({ form, sourceId: form.sourceId, orgId: context.orgId })
        .returning();
      await appendAudit(tx, context, {
        action: "pncp.create",
        objectId: row!.id,
        before: null,
        after: null,
      });
      return adminRecord(row!);
    });
  }

  @Patch(":id")
  @Header("Cache-Control", noStore)
  update(@Req() req: FastifyRequest, @Param("id") rawId: string, @Body() raw: unknown) {
    const id = parse(z.uuid(), rawId);
    const { revision, process } = parse(pncpSaveSchema, raw);
    return this.admin.run(req, editors, async (tx, context) => {
      await requireProcurement(tx);
      const actual = await editRow(tx, id, revision);
      editable(actual.status);
      const form = {
        ...process,
        notice: process.notice ?? actual.form.notice,
        reference: process.reference ?? actual.form.reference,
      };
      await checkSource(tx, form);
      const [row] = await tx
        .update(pncpProcesses)
        .set({
          form,
          sourceId: form.sourceId,
          package: null,
          status: "draft",
          issues: [],
          revision: revision + 1,
        })
        .where(eq(pncpProcesses.id, id))
        .returning();
      await appendAudit(tx, context, {
        action: "pncp.edit",
        objectId: id,
        before: null,
        after: null,
      });
      return adminRecord(row!);
    });
  }

  @Post(":id/validate")
  @HttpCode(200)
  @Header("Cache-Control", noStore)
  validate(@Req() req: FastifyRequest, @Param("id") rawId: string, @Body() raw: unknown) {
    const id = parse(z.uuid(), rawId);
    const { revision } = parse(revisionSchema, raw);
    return this.admin.run(req, operators, async (tx, context) => {
      await requireProcurement(tx);
      const actual = await editRow(tx, id, revision);
      editable(actual.status);
      const result = validatePncpPackage(actual.form);
      const [row] = await tx
        .update(pncpProcesses)
        .set({
          ...result,
          status: result.package ? "validated" : "draft",
          revision: revision + 1,
        })
        .where(eq(pncpProcesses.id, id))
        .returning();
      await appendAudit(tx, context, {
        action: result.package ? "pncp.validate" : "pncp.reject",
        objectId: id,
        before: null,
        after: null,
      });
      return adminRecord(row!);
    });
  }

  @Post(":id/queue")
  @HttpCode(202)
  @Header("Cache-Control", noStore)
  queue(@Req() req: FastifyRequest, @Param("id") rawId: string, @Body() raw: unknown) {
    const id = parse(z.uuid(), rawId);
    const { revision, packageHash } = parse(pncpQueueSchema, raw);
    return this.admin.run(req, closers, async (tx, context) => {
      await requireProcurement(tx);
      const actual = await editRow(tx, id, revision);
      if (
        actual.status !== "validated" ||
        !actual.package ||
        packageHash !== hashPublishedContent(actual.package)
      ) {
        throw new ConflictException("Valide e confira o pacote antes de enfileirar a simulação.");
      }
      const next = revision + 1;
      const [row] = await tx
        .update(pncpProcesses)
        .set({ status: "queued", revision: next })
        .where(eq(pncpProcesses.id, id))
        .returning();
      await this.worker.enqueue(tx, {
        orgId: context.orgId,
        id,
        actor: context.userId,
        ip: context.ip,
        revision: next,
      });
      await appendAudit(tx, context, {
        action: "pncp.queue",
        objectId: id,
        before: null,
        after: null,
      });
      return adminRecord(row!);
    });
  }
}

@Controller("public/pncp/:host")
export class PublicPncpController {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PublicOrganizations) private readonly organizations: PublicOrganizations,
  ) {}

  private async run<T>(host: string, operation: (tx: OrgTransaction) => Promise<T>) {
    const org = await this.organizations.resolve(parse(publicHostSchema, host));
    if (!org) throw new NotFoundException("Órgão não encontrado.");
    return (await this.database.access()).withOrg(org.orgId, async (tx) => {
      await requireProcurement(tx);
      return operation(tx);
    });
  }

  @Get()
  @Header("Cache-Control", noStore)
  list(@Param("host") host: string, @Query() raw: unknown) {
    return this.run(host, async (tx) => ({
      processes: await listPublicProcurements(tx, parse(pncpFilterSchema, raw)),
    }));
  }

  @Get("export/:format")
  @Header("Cache-Control", noStore)
  export(@Param("host") host: string, @Param("format") rawFormat: string, @Query() raw: unknown) {
    const format = parse(z.enum(["csv", "json"]), rawFormat);
    return this.run(host, async (tx) => {
      const processes = await listPublicProcurements(tx, parse(pncpFilterSchema, raw));
      const rows = [
        [
          "Demonstração",
          "Modalidade",
          "Ano",
          "Número",
          "Processo",
          "Objeto",
          "Situação",
          "Código simulado",
        ],
        ...processes.map((row) => [
          "Sim",
          pncpProfiles[row.modality].label,
          row.year,
          row.number,
          row.process,
          row.subject,
          row.status,
          row.receipt.code,
        ]),
      ];
      return new StreamableFile(
        Buffer.from(
          format === "json"
            ? JSON.stringify({ warning: pncpWarning, processes }, null, 2)
            : "\uFEFF" + rows.map((row) => row.map(celulaCsv).join(";")).join("\r\n") + "\r\n",
        ),
        {
          type: format === "json" ? "application/json; charset=utf-8" : "text/csv; charset=utf-8",
          disposition: 'attachment; filename="licitacoes-demonstracao.' + format + '"',
        },
      );
    });
  }

  @Get(":id/:document")
  @Header("Cache-Control", noStore)
  @Header("X-Content-Type-Options", "nosniff")
  download(
    @Param("host") host: string,
    @Param("id") rawId: string,
    @Param("document") rawDocument: string,
  ) {
    const id = parse(z.uuid(), rawId);
    const document = parse(pncpDocument, rawDocument);
    return this.run(host, async (tx) => {
      const [row] = await tx.select().from(pncpProcesses).where(eq(pncpProcesses.id, id));
      const file = row?.form[document];
      if (!row || row.status !== "simulated" || !file)
        throw new NotFoundException("Anexo público não encontrado.");
      const summary = pdfSummary(file);
      const manifest = document === "notice" ? row.package?.documento : row.package?.anexo;
      if (!summary || summary.sha256 !== manifest?.sha256)
        throw new NotFoundException("Anexo indisponível.");
      return new StreamableFile(Buffer.from(file.data, "base64"), {
        type: "application/pdf",
        disposition:
          'attachment; filename="' +
          (document === "notice" ? "instrumento" : "termo-de-referencia") +
          '.pdf"',
      });
    });
  }
}
