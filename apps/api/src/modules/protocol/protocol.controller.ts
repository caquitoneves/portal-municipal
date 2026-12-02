import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import {
  attendanceTokenSchema,
  protocolActionSchema,
  protocolComplementSchema,
  protocolIdSchema,
  protocolOpenSchema,
  protocolReferenceDays,
  publicHostSchema,
} from "@portal/contracts";
import { desc, eq } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { AdminAccess } from "../../platform/auth/admin-access.ts";
import { digest } from "../../platform/auth/session.ts";
import { calendar } from "../../platform/attendance/calendar.ts";
import { AttendanceNotices } from "../../platform/attendance/notices.ts";
import { dateInBahia, deadline, newProtocol } from "../../platform/attendance/terms.ts";
import { DatabaseService } from "../../platform/db/database.service.ts";
import { protocolRequests } from "../../platform/db/schema/protocol.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { PublicOrganizations } from "../orgs/index.ts";
import {
  addMovement,
  catalog,
  checkFiles,
  document,
  history,
  requireProtocol,
  sectors,
  summarize,
} from "./records.ts";

const noStore = "private, no-store";
const roles = ["admin", "protocolo"] as const;
const fileIndex = z.coerce.number().int().min(0).max(1);
const now = () => new Date(Date.now());

function parse<T>(schema: z.ZodType<T>, value: unknown) {
  const result = schema.safeParse(value);
  if (!result.success) throw new BadRequestException("Confira os campos do protocolo e os anexos.");
  return result.data;
}

async function byToken(tx: OrgTransaction, token: string, lock = false) {
  const query = tx
    .select()
    .from(protocolRequests)
    .where(eq(protocolRequests.tokenHash, digest(parse(attendanceTokenSchema, token))));
  const [row] = await (lock ? query.for("update") : query);
  if (!row) throw new NotFoundException("Protocolo não encontrado.");
  return row;
}

@Controller("public/protocol/:host")
export class PublicProtocolController {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PublicOrganizations) private readonly organizations: PublicOrganizations,
    @Inject(AttendanceNotices) private readonly notices: AttendanceNotices,
  ) {}

  private async run<T>(host: string, operation: (tx: OrgTransaction, orgId: string) => Promise<T>) {
    const org = await this.organizations.resolve(parse(publicHostSchema, host));
    if (!org) throw new NotFoundException("Órgão não encontrado.");
    return (await this.database.access()).withOrg(org.orgId, async (tx) => {
      await requireProtocol(tx);
      return operation(tx, org.orgId);
    });
  }

  @Get("catalog")
  @Header("Cache-Control", noStore)
  list(@Param("host") host: string) {
    return this.run(host, (tx) => catalog(tx));
  }

  @Post()
  @Header("Cache-Control", noStore)
  open(@Param("host") host: string, @Body() raw: unknown) {
    const input = parse(protocolOpenSchema, raw);
    const files = checkFiles(input.files);
    return this.run(host, async (tx, orgId) => {
      const service = (await catalog(tx)).find((entry) => entry.slug === input.service);
      const units = await sectors(tx);
      const initial = units.find((unit) => unit.slug === "administracao") ?? units[0];
      if (!service || !initial)
        throw new NotFoundException("Assunto ou setor indisponível para este órgão.");
      const at = now();
      const day = dateInBahia(at);
      const key = newProtocol("PRO", day);
      const due = deadline(day, protocolReferenceDays, await calendar(tx, day));
      const [row] = await tx
        .insert(protocolRequests)
        .values({
          orgId,
          protocol: key.protocol,
          tokenHash: key.hash,
          subject: service.title,
          name: input.name,
          email: input.email,
          openedAt: at,
          due,
          sectorId: initial.id,
          sector: initial.title,
        })
        .returning();
      await addMovement(
        tx,
        { orgId, userId: null, ip: "public" },
        {
          requestId: row!.id,
          sequence: 1,
          kind: "opened",
          at,
          message: input.message,
          sectorId: initial.id,
          sector: initial.title,
          files,
        },
      );
      await this.notices.enqueue(tx, {
        to: input.email,
        subject: "Requerimento recebido",
        text:
          "Protocolo " +
          key.protocol +
          ". Data de referência: " +
          due +
          ". Guarde o link privado exibido no portal.",
      });
      return { protocol: key.protocol, token: key.token };
    });
  }

  @Get("tracking")
  @Header("Cache-Control", noStore)
  read(@Param("host") host: string, @Headers("x-attendance-token") token: string) {
    return this.run(host, async (tx) => {
      const row = await byToken(tx, token);
      const { protocol, subject, status, openedAt, due, sector, revision } = summarize(row);
      return {
        protocol,
        subject,
        status,
        openedAt,
        due,
        sector,
        revision,
        history: await history(tx, row.id),
      };
    });
  }

  @Post("tracking")
  @HttpCode(200)
  @Header("Cache-Control", noStore)
  complement(
    @Param("host") host: string,
    @Headers("x-attendance-token") token: string,
    @Body() raw: unknown,
  ) {
    const input = parse(protocolComplementSchema, raw);
    const files = checkFiles(input.files);
    return this.run(host, async (tx, orgId) => {
      const row = await byToken(tx, token, true);
      if (row.status !== "waiting" || input.revision !== row.revision) {
        throw new ConflictException(
          "Confira a situação atual do requerimento antes de complementar.",
        );
      }
      const sequence = row.revision + 1;
      await tx
        .update(protocolRequests)
        .set({ revision: sequence, status: "open" })
        .where(eq(protocolRequests.id, row.id));
      await addMovement(
        tx,
        { orgId, userId: null, ip: "public" },
        {
          requestId: row.id,
          sequence,
          kind: "complement",
          at: now(),
          message: input.message,
          sector: row.sector,
          sectorId: row.sectorId,
          files,
        },
      );
      await this.notices.enqueue(tx, {
        to: row.email,
        subject: "Complementação recebida",
        text: "Protocolo " + row.protocol + ". Consulte pelo seu link privado.",
      });
      return { ok: true };
    });
  }

  @Get("tracking/:movement/:index")
  @Header("Cache-Control", noStore)
  @Header("X-Content-Type-Options", "nosniff")
  file(
    @Param("host") host: string,
    @Headers("x-attendance-token") token: string,
    @Param("movement") movement: string,
    @Param("index") index: string,
  ) {
    return this.run(host, async (tx) =>
      document(
        tx,
        (await byToken(tx, token)).id,
        parse(protocolIdSchema, movement),
        parse(fileIndex, index),
      ),
    );
  }
}

@Controller("admin/protocol")
export class AdminProtocolController {
  constructor(
    @Inject(AdminAccess) private readonly admin: AdminAccess,
    @Inject(AttendanceNotices) private readonly notices: AttendanceNotices,
  ) {}

  @Get()
  @Header("Cache-Control", noStore)
  inbox(@Req() req: FastifyRequest) {
    return this.admin.run(req, roles, async (tx) => {
      await requireProtocol(tx);
      const rows = await tx
        .select()
        .from(protocolRequests)
        .orderBy(desc(protocolRequests.openedAt));
      return {
        requests: rows.map(summarize),
        sectors: (await sectors(tx)).map(({ id, title }) => ({ id, title })),
      };
    });
  }

  @Get(":id")
  @Header("Cache-Control", noStore)
  detail(@Req() req: FastifyRequest, @Param("id") id: string) {
    return this.admin.run(req, roles, async (tx) => {
      await requireProtocol(tx);
      const [row] = await tx
        .select()
        .from(protocolRequests)
        .where(eq(protocolRequests.id, parse(protocolIdSchema, id)));
      if (!row) throw new NotFoundException("Protocolo não encontrado.");
      return {
        ...summarize(row),
        name: row.name,
        email: row.email,
        history: await history(tx, row.id),
      };
    });
  }

  @Post(":id/actions")
  @HttpCode(200)
  @Header("Cache-Control", noStore)
  act(@Req() req: FastifyRequest, @Param("id") id: string, @Body() raw: unknown) {
    const input = parse(protocolActionSchema, raw);
    const files = checkFiles(input.files);
    return this.admin.run(req, roles, async (tx, context) => {
      await requireProtocol(tx);
      const [row] = await tx
        .select()
        .from(protocolRequests)
        .where(eq(protocolRequests.id, parse(protocolIdSchema, id)))
        .for("update");
      if (!row) throw new NotFoundException("Protocolo não encontrado.");
      if (row.status !== "open" || input.revision !== row.revision) {
        throw new ConflictException(
          "Atualize a fila. O protocolo mudou ou está aguardando complementação.",
        );
      }
      const unit =
        input.action === "forward"
          ? (await sectors(tx)).find(
              (entry) => entry.id === input.destination && entry.id !== row.sectorId,
            )
          : undefined;
      if (input.action === "forward" && !unit)
        throw new BadRequestException("Selecione outro setor ativo.");
      const status =
        input.action === "request" ? "waiting" : input.action === "grant" ? "granted" : "open";
      const sequence = row.revision + 1;
      const sectorId = unit?.id ?? row.sectorId;
      const sector = unit?.title ?? row.sector;
      await tx
        .update(protocolRequests)
        .set({ revision: sequence, status, sector, sectorId })
        .where(eq(protocolRequests.id, row.id));
      await addMovement(tx, context, {
        requestId: row.id,
        sequence,
        kind: input.action,
        at: now(),
        message: input.message,
        sector,
        sectorId,
        files,
      });
      const subject =
        input.action === "request"
          ? "Complementação solicitada"
          : input.action === "grant"
            ? "Despacho final do requerimento"
            : "Requerimento encaminhado";
      await this.notices.enqueue(tx, {
        to: row.email,
        subject,
        text: "Protocolo " + row.protocol + ". Consulte pelo seu link privado.",
      });
      return { ok: true };
    });
  }

  @Get(":id/:movement/:index")
  @Header("Cache-Control", noStore)
  @Header("X-Content-Type-Options", "nosniff")
  file(
    @Req() req: FastifyRequest,
    @Param("id") id: string,
    @Param("movement") movement: string,
    @Param("index") index: string,
  ) {
    return this.admin.run(req, roles, async (tx) => {
      await requireProtocol(tx);
      return document(
        tx,
        parse(protocolIdSchema, id),
        parse(protocolIdSchema, movement),
        parse(fileIndex, index),
      );
    });
  }
}
