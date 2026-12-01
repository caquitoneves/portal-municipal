import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Headers,
  Inject,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import {
  sicActionSchema,
  sicAppealSchema,
  sicRequestSchema,
  sicTokenSchema,
  type SicEvent,
} from "@portal/contracts";
import { and, asc, desc, eq, gte, lt, sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { AdminAccess } from "../../platform/auth/admin-access.ts";
import { digest } from "../../platform/auth/session.ts";
import { AttendanceNotices } from "../../platform/attendance/notices.ts";
import {
  dateInBahia,
  deadline,
  newProtocol,
  remainingDays,
  sicTerms,
} from "../../platform/attendance/terms.ts";
import { DatabaseService } from "../../platform/db/database.service.ts";
import { orgHolidays, sicRequests } from "../../platform/db/schema/sic.ts";
import { orgModules } from "../../platform/db/schema/orgs.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { PublicOrganizations } from "../orgs/index.ts";

type RequestRow = typeof sicRequests.$inferSelect;
const operators = ["sic"] as const;

function parse<T>(schema: z.ZodType<T>, input: unknown) {
  const result = schema.safeParse(input);
  if (!result.success) throw new BadRequestException("Confira os campos do pedido.");
  return result.data;
}

async function requireSic(tx: OrgTransaction) {
  const [enabled] = await tx
    .select({ module: orgModules.module })
    .from(orgModules)
    .where(and(eq(orgModules.module, "esic"), eq(orgModules.enabled, true)))
    .limit(1);
  if (!enabled) throw new NotFoundException("e-SIC indisponível para este órgão.");
}

async function calendar(tx: OrgTransaction, today: string) {
  return (
    await tx
      .select({ day: orgHolidays.day })
      .from(orgHolidays)
      .where(gte(orgHolidays.day, today))
      .orderBy(asc(orgHolidays.day))
  ).map((row) => row.day);
}

function canAppeal(row: RequestRow, day: string) {
  return (
    row.outcome === "denied" &&
    row.appealUntil !== null &&
    day <= row.appealUntil &&
    row.appealDeadline === null &&
    (row.status === "answered" || row.status === "closed")
  );
}

function tracking(row: RequestRow, day: string) {
  return {
    protocol: row.protocol,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    deadline: row.deadline,
    outcome: row.outcome,
    appealUntil: row.appealUntil,
    appealDeadline: row.appealDeadline,
    canAppeal: canAppeal(row, day),
    history: row.history,
  };
}

function daysLeft(row: Pick<RequestRow, "status" | "deadline" | "appealDeadline">, day: string) {
  if (row.status === "open") return remainingDays(day, row.deadline);
  if (row.status === "appeal" && row.appealDeadline) return remainingDays(day, row.appealDeadline);
  return null;
}

function detail(row: RequestRow, day: string, user: string) {
  return {
    ...tracking(row, day),
    id: row.id,
    name: row.name,
    email: row.email,
    description: row.description,
    extended: row.extended,
    canReview: row.status === "appeal" && row.answeredBy !== user,
    daysLeft: daysLeft(row, day),
  };
}

async function find(tx: OrgTransaction, id: string) {
  const [row] = await tx.select().from(sicRequests).where(eq(sicRequests.id, id)).limit(1);
  if (!row) throw new NotFoundException("Pedido não encontrado.");
  return row;
}

@Controller("public/sic/:host")
export class PublicSicController {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PublicOrganizations) private readonly organizations: PublicOrganizations,
    @Inject(AttendanceNotices) private readonly notices: AttendanceNotices,
  ) {}

  private async run<T>(host: string, operation: (tx: OrgTransaction, orgId: string) => Promise<T>) {
    const org = await this.organizations.resolve(parse(z.hostname(), host.toLowerCase()));
    if (!org) throw new NotFoundException("Órgão não encontrado.");
    return (await this.database.access()).withOrg(org.orgId, async (tx) => {
      await requireSic(tx);
      return operation(tx, org.orgId);
    });
  }

  @Post()
  @Header("Cache-Control", "no-store")
  async open(@Param("host") host: string, @Body() body: unknown) {
    const request = parse(sicRequestSchema, body);
    return this.run(host, async (tx, orgId) => {
      const now = new Date(Date.now());
      const day = dateInBahia(now);
      const { protocol, token, hash } = newProtocol("SIC", day);
      const due = deadline(day, sicTerms.response, await calendar(tx, day));
      await tx.insert(sicRequests).values({
        ...request,
        orgId,
        protocol,
        tokenHash: hash,
        createdAt: now,
        deadline: due,
        history: [{ kind: "request", at: now.toISOString() }],
      });
      await this.notices.enqueue(tx, {
        to: request.email,
        subject: "Pedido e-SIC recebido",
        text:
          "Pedido recebido. Protocolo " + protocol + ". Guarde o link privado exibido no portal.",
      });
      await this.notices.enqueue(tx, {
        to: request.email,
        subject: "Prazo do pedido e-SIC",
        text: "Protocolo " + protocol + ". Data prevista para resposta: " + due + ".",
      });
      return { protocol, token };
    });
  }

  private async capability(tx: OrgTransaction, token: string) {
    const [row] = await tx
      .select()
      .from(sicRequests)
      .where(eq(sicRequests.tokenHash, digest(parse(sicTokenSchema, token))))
      .for("update");
    if (!row) throw new NotFoundException("Pedido não encontrado.");
    return row;
  }

  @Get("tracking")
  @Header("Cache-Control", "no-store")
  async read(@Param("host") host: string, @Headers("x-sic-token") token: string) {
    return this.run(host, async (tx) => {
      const row = await this.capability(tx, token);
      const day = dateInBahia(new Date(Date.now()));
      if (row.outcome === "denied" && !row.appealUntil && !row.appealDeadline) {
        row.appealUntil = deadline(day, sicTerms.appeal, await calendar(tx, day));
        await tx
          .update(sicRequests)
          .set({ appealUntil: row.appealUntil })
          .where(eq(sicRequests.id, row.id));
      }
      return tracking(row, day);
    });
  }

  @Post("appeal")
  @Header("Cache-Control", "no-store")
  async appeal(
    @Param("host") host: string,
    @Headers("x-sic-token") token: string,
    @Body() body: unknown,
  ) {
    const { text } = parse(sicAppealSchema, body);
    return this.run(host, async (tx) => {
      const row = await this.capability(tx, token);
      const now = new Date(Date.now());
      const day = dateInBahia(now);
      if (!canAppeal(row, day))
        throw new ConflictException("O recurso não está disponível para este pedido.");
      const [updated] = await tx
        .update(sicRequests)
        .set({
          status: "appeal",
          appealDeadline: deadline(day, sicTerms.review, await calendar(tx, day)),
          history: [...row.history, { kind: "appeal", at: now.toISOString(), text }],
        })
        .where(eq(sicRequests.id, row.id))
        .returning();
      return tracking(updated!, day);
    });
  }
}

@Controller("admin/sic")
export class AdminSicController {
  constructor(
    @Inject(AdminAccess) private readonly admin: AdminAccess,
    @Inject(AttendanceNotices) private readonly notices: AttendanceNotices,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  list(@Req() req: FastifyRequest) {
    return this.admin.run(req, operators, async (tx) => {
      await requireSic(tx);
      const day = dateInBahia(new Date(Date.now()));
      const rows = await tx
        .select({
          id: sicRequests.id,
          protocol: sicRequests.protocol,
          status: sicRequests.status,
          createdAt: sicRequests.createdAt,
          deadline: sicRequests.deadline,
          appealDeadline: sicRequests.appealDeadline,
        })
        .from(sicRequests)
        .orderBy(desc(sicRequests.createdAt));
      return rows.map((row) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
        daysLeft: daysLeft(row, day),
      }));
    });
  }

  @Get("report")
  @Header("Cache-Control", "no-store")
  report(@Req() req: FastifyRequest, @Query("year") value: string) {
    const year = parse(z.coerce.number().int().min(2000).max(2099), value);
    return this.admin.run(req, operators, async (tx) => {
      await requireSic(tx);
      const from = new Date(year + "-01-01T03:00:00Z");
      const until = new Date(year + 1 + "-01-01T03:00:00Z");
      const rows = await tx
        .select({
          outcome: sicRequests.outcome,
          reason: sicRequests.reason,
          count: sql<number>`count(*)::int`,
        })
        .from(sicRequests)
        .where(and(gte(sicRequests.createdAt, from), lt(sicRequests.createdAt, until)))
        .groupBy(sicRequests.outcome, sicRequests.reason);
      let granted = 0;
      let denied = 0;
      let pending = 0;
      const denialReasons = [];
      for (const row of rows) {
        if (row.outcome === "granted") granted += row.count;
        else if (row.outcome === "denied") {
          denied += row.count;
          denialReasons.push({ reason: row.reason ?? "Motivo não informado", count: row.count });
        } else pending += row.count;
      }
      return {
        year,
        requests: granted + denied + pending,
        granted,
        denied,
        pending,
        denialReasons,
      };
    });
  }

  @Get(":id")
  @Header("Cache-Control", "no-store")
  read(@Req() req: FastifyRequest, @Param("id") id: string) {
    const uuid = parse(z.uuid(), id);
    return this.admin.run(req, operators, async (tx, context) => {
      await requireSic(tx);
      return detail(await find(tx, uuid), dateInBahia(new Date(Date.now())), context.userId);
    });
  }

  @Post(":id")
  @Header("Cache-Control", "no-store")
  update(@Req() req: FastifyRequest, @Param("id") id: string, @Body() body: unknown) {
    const uuid = parse(z.uuid(), id);
    const command = parse(sicActionSchema, body);
    return this.admin.run(req, operators, async (tx, context) => {
      await requireSic(tx);
      const [row] = await tx
        .select()
        .from(sicRequests)
        .where(eq(sicRequests.id, uuid))
        .for("update");
      if (!row) throw new NotFoundException("Pedido não encontrado.");
      const now = new Date(Date.now());
      const day = dateInBahia(now);
      const text = "text" in command ? command.text : undefined;
      const event: SicEvent = {
        kind: command.action,
        at: now.toISOString(),
        ...(text && { text }),
      };
      const changes: Partial<typeof sicRequests.$inferInsert> = {
        history: [...row.history, event],
      };
      let subject: string | undefined;
      switch (command.action) {
        case "extend":
          if (row.status !== "open" || row.extended || day > row.deadline) {
            throw new ConflictException("Este pedido não pode ser prorrogado.");
          }
          changes.extended = true;
          changes.deadline = deadline(
            dateInBahia(row.createdAt),
            sicTerms.response + sicTerms.extension,
            await calendar(tx, day),
          );
          subject = "Novo prazo do pedido e-SIC";
          break;
        case "answer":
          if (row.status !== "open") throw new ConflictException("Este pedido já foi respondido.");
          changes.status = "answered";
          changes.outcome = command.outcome;
          changes.reason = command.outcome === "denied" ? command.text : null;
          changes.answeredBy = context.userId;
          subject = "Resposta ao pedido e-SIC";
          break;
        case "close":
          if (row.status !== "answered")
            throw new ConflictException("Responda o pedido antes de finalizar.");
          changes.status = "closed";
          break;
        case "decide":
          if (row.status !== "appeal")
            throw new ConflictException("Este pedido não tem recurso pendente.");
          if (row.answeredBy === context.userId)
            throw new ForbiddenException("O recurso deve ser decidido por outra pessoa do SIC.");
          changes.status = "closed";
          changes.outcome = command.outcome;
          changes.reason = command.outcome === "denied" ? command.text : null;
          subject = "Decisão do recurso e-SIC";
          break;
      }
      const [updated] = await tx
        .update(sicRequests)
        .set(changes)
        .where(eq(sicRequests.id, uuid))
        .returning();
      if (subject) {
        await this.notices.enqueue(tx, {
          to: row.email,
          subject,
          text:
            "Protocolo " +
            row.protocol +
            ". " +
            (changes.deadline
              ? "Nova data prevista: " + changes.deadline + "."
              : "Consulte pelo link privado que recebeu no portal."),
        });
      }
      return detail(updated!, day, context.userId);
    });
  }
}
