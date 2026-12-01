import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  Headers,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import {
  attendanceTokenSchema,
  manifestationActionSchema,
  manifestationInputSchema,
  manifestationKindSchema,
  type ManifestationEvent,
} from "@portal/contracts";
import { and, desc, eq, sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { AdminAccess } from "../../platform/auth/admin-access.ts";
import { digest } from "../../platform/auth/session.ts";
import { calendar } from "../../platform/attendance/calendar.ts";
import { AttendanceNotices } from "../../platform/attendance/notices.ts";
import {
  dateInBahia,
  deadline,
  newProtocol,
  ombudsmanTerms,
  remainingDays,
} from "../../platform/attendance/terms.ts";
import { DatabaseService } from "../../platform/db/database.service.ts";
import { manifestations } from "../../platform/db/schema/ombudsman.ts";
import { orgModules } from "../../platform/db/schema/orgs.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { PublicOrganizations } from "../orgs/index.ts";

type Row = typeof manifestations.$inferSelect;
const operators = ["ouvidor"] as const;
const fields = {
  id: manifestations.id,
  protocol: manifestations.protocol,
  kind: manifestations.kind,
  createdAt: manifestations.createdAt,
  deadline: manifestations.deadline,
  status: manifestations.status,
};
type Summary = Pick<Row, keyof typeof fields>;
const now = () => new Date(Date.now());

function parse<T>(schema: z.ZodType<T>, value: unknown) {
  const result = schema.safeParse(value);
  if (!result.success) throw new BadRequestException("Confira os campos da manifestação.");
  return result.data;
}
async function requireModule(tx: OrgTransaction) {
  const [enabled] = await tx
    .select({ module: orgModules.module })
    .from(orgModules)
    .where(and(eq(orgModules.module, "ouvidoria"), eq(orgModules.enabled, true)));
  if (!enabled) throw new NotFoundException("Ouvidoria indisponível para este órgão.");
}
function tracking(row: Row) {
  return {
    protocol: row.protocol,
    kind: row.kind,
    createdAt: row.createdAt.toISOString(),
    deadline: row.deadline,
    status: row.status,
    history: row.history,
  };
}
function summary({ createdAt, ...row }: Summary, day: string) {
  return {
    ...row,
    createdAt: createdAt.toISOString(),
    daysLeft: row.status === "open" ? remainingDays(day, row.deadline) : null,
  };
}
function detail(row: Row, day: string) {
  return {
    ...tracking(row),
    id: row.id,
    name: row.name,
    email: row.email,
    description: row.description,
    extended: row.extended,
    daysLeft: row.status === "open" ? remainingDays(day, row.deadline) : null,
  };
}

@Controller("public/ombudsman/:host")
export class PublicOmbudsmanController {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PublicOrganizations) private readonly organizations: PublicOrganizations,
    @Inject(AttendanceNotices) private readonly notices: AttendanceNotices,
  ) {}

  private async run<T>(host: string, operation: (tx: OrgTransaction, orgId: string) => Promise<T>) {
    const org = await this.organizations.resolve(parse(z.hostname(), host.toLowerCase()));
    if (!org) throw new NotFoundException("Órgão não encontrado.");
    return (await this.database.access()).withOrg(org.orgId, async (tx) => {
      await requireModule(tx);
      return operation(tx, org.orgId);
    });
  }

  @Post()
  @Header("Cache-Control", "no-store")
  async open(@Param("host") host: string, @Body() body: unknown) {
    const { kind, name, email, description } = parse(manifestationInputSchema, body);
    return this.run(host, async (tx, orgId) => {
      const createdAt = now();
      const day = dateInBahia(createdAt);
      const { protocol, token, hash } = newProtocol("OUV", day);
      const due = deadline(day, ombudsmanTerms.response, await calendar(tx, day));
      await tx.insert(manifestations).values({
        kind,
        name,
        email,
        description,
        orgId,
        protocol,
        tokenHash: hash,
        createdAt,
        deadline: due,
        history: [{ kind: "received", at: createdAt.toISOString() }],
      });
      await this.notices.enqueue(tx, {
        to: email,
        subject: "Manifestação recebida pela Ouvidoria",
        text: "Protocolo " + protocol + ". Guarde o link privado exibido no portal.",
      });
      await this.notices.enqueue(tx, {
        to: email,
        subject: "Prazo da manifestação na Ouvidoria",
        text: "Protocolo " + protocol + ". Data prevista para resposta: " + due + ".",
      });
      return { protocol, token };
    });
  }

  @Get("tracking")
  @Header("Cache-Control", "no-store")
  async read(@Param("host") host: string, @Headers("x-attendance-token") token: string) {
    const hash = digest(parse(attendanceTokenSchema, token));
    return this.run(host, async (tx) => {
      const [row] = await tx
        .select()
        .from(manifestations)
        .where(eq(manifestations.tokenHash, hash));
      if (!row) throw new NotFoundException("Manifestação não encontrada.");
      return tracking(row);
    });
  }
}

@Controller("admin/ombudsman")
export class AdminOmbudsmanController {
  constructor(
    @Inject(AdminAccess) private readonly admin: AdminAccess,
    @Inject(AttendanceNotices) private readonly notices: AttendanceNotices,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  list(@Req() req: FastifyRequest) {
    return this.admin.run(req, operators, async (tx) => {
      await requireModule(tx);
      const day = dateInBahia(now());
      const rows = await tx
        .select(fields)
        .from(manifestations)
        .orderBy(desc(manifestations.createdAt));
      return rows.map((row) => summary(row, day));
    });
  }

  @Get("report")
  @Header("Cache-Control", "no-store")
  report(@Req() req: FastifyRequest) {
    return this.admin.run(req, operators, async (tx) => {
      await requireModule(tx);
      const counts = await tx
        .select({
          kind: manifestations.kind,
          received: sql<number>`count(*)::int`,
          answered: sql<number>`count(${manifestations.answeredAt})::int`,
        })
        .from(manifestations)
        .groupBy(manifestations.kind);
      const [average] = await tx
        .select({
          days: sql<
            number | null
          >`round(avg((${manifestations.answeredAt} AT TIME ZONE 'America/Bahia')::date - (${manifestations.createdAt} AT TIME ZONE 'America/Bahia')::date), 1)::float8`,
        })
        .from(manifestations);
      const byKind = manifestationKindSchema.options.map(
        (kind) => counts.find((row) => row.kind === kind) ?? { kind, received: 0, answered: 0 },
      );
      return {
        received: byKind.reduce((total, row) => total + row.received, 0),
        answered: byKind.reduce((total, row) => total + row.answered, 0),
        averageDays: average?.days ?? null,
        byKind,
      };
    });
  }

  @Get(":id")
  @Header("Cache-Control", "no-store")
  read(@Req() req: FastifyRequest, @Param("id") id: string) {
    const uuid = parse(z.uuid(), id);
    return this.admin.run(req, operators, async (tx) => {
      await requireModule(tx);
      const [row] = await tx.select().from(manifestations).where(eq(manifestations.id, uuid));
      if (!row) throw new NotFoundException("Manifestação não encontrada.");
      return detail(row, dateInBahia(now()));
    });
  }

  @Post(":id")
  @Header("Cache-Control", "no-store")
  update(@Req() req: FastifyRequest, @Param("id") id: string, @Body() body: unknown) {
    const uuid = parse(z.uuid(), id);
    const command = parse(manifestationActionSchema, body);
    return this.admin.run(req, operators, async (tx) => {
      await requireModule(tx);
      const [row] = await tx
        .select()
        .from(manifestations)
        .where(eq(manifestations.id, uuid))
        .for("update");
      if (!row) throw new NotFoundException("Manifestação não encontrada.");
      const at = now();
      const day = dateInBahia(at);
      const event: ManifestationEvent = {
        kind: command.action,
        at: at.toISOString(),
        ...("text" in command ? { text: command.text } : {}),
      };
      const changes: Partial<typeof manifestations.$inferInsert> = {
        history: [...row.history, event],
      };
      if (command.action === "extend") {
        if (row.status !== "open" || row.extended || day > row.deadline) {
          throw new ConflictException("Esta manifestação não pode ser prorrogada.");
        }
        changes.extended = true;
        changes.deadline = deadline(
          dateInBahia(row.createdAt),
          ombudsmanTerms.response + ombudsmanTerms.extension,
          await calendar(tx, day),
        );
        await this.notices.enqueue(tx, {
          to: row.email,
          subject: "Novo prazo da manifestação na Ouvidoria",
          text: "Protocolo " + row.protocol + ". Nova data prevista: " + changes.deadline + ".",
        });
      } else if (command.action === "answer") {
        if (row.status !== "open")
          throw new ConflictException("Esta manifestação já foi respondida.");
        changes.answeredAt = at;
        changes.status = "answered";
        await this.notices.enqueue(tx, {
          to: row.email,
          subject: "Resposta à manifestação na Ouvidoria",
          text: "Protocolo " + row.protocol + ". Consulte a resposta pelo link privado.",
        });
      } else {
        if (row.status !== "answered") throw new ConflictException("Responda antes de finalizar.");
        changes.status = "closed";
      }
      const [updated] = await tx
        .update(manifestations)
        .set(changes)
        .where(eq(manifestations.id, uuid))
        .returning();
      return detail(updated!, day);
    });
  }
}
