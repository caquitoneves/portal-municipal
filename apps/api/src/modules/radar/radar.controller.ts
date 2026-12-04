import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  StreamableFile,
} from "@nestjs/common";
import {
  radarEvidenceSchema,
  radarExpirySchema,
  radarItemId,
  radarMonthSchema,
  type RadarReport,
} from "@portal/contracts";
import { and, desc, eq } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { AdminAccess } from "../../platform/auth/admin-access.ts";
import { LocalStorage } from "../../platform/storage/local-storage.ts";
import { AttendanceNotices } from "../../platform/attendance/notices.ts";
import {
  radarAlerts,
  radarEvidence,
  radarExpiries,
  radarReports,
} from "../../platform/db/schema/radar.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { celulaCsv } from "../transparency/consulta.ts";
import { evaluate } from "./evaluate.ts";
import { cycle, reference, rules } from "./rules.ts";

const roles = ["admin"] as const;
const viewers = ["admin", "controle_interno"] as const;
const scope = (id: z.infer<typeof radarItemId>) =>
  and(eq(radarEvidence.cycle, cycle), eq(radarEvidence.item, id));

function parse<T>(schema: z.ZodType<T>, value: unknown) {
  const result = schema.safeParse(value);
  if (!result.success) throw new BadRequestException("Confira os dados informados.");
  return result.data;
}
function documental(value: string) {
  const id = parse(radarItemId, value);
  if (rules[id].level !== "documental")
    throw new NotFoundException("Item documental não encontrado.");
  return id;
}
function csv(report: RadarReport) {
  const rows = [
    ["Radar PNTP · estimativa interna do recorte demonstrado"],
    ["Mês", "Ciclo", "Nota estimada", "Peso verificado", "Peso aplicável"],
    [report.month, report.cycle, report.score, report.verifiedWeight, report.eligibleWeight],
    [
      "Critério",
      "Item",
      "Nível",
      "Situação",
      "Peso interno",
      "Evidência",
      "Como resolver",
      "Fonte",
    ],
    ...report.items.map((item) => [
      item.criterion,
      item.label,
      item.level,
      item.status,
      item.weight,
      item.evidence,
      item.steps.join(" "),
      item.source,
    ]),
    ["Vencimento", "Data", "Dias restantes"],
    ...report.alerts.map((a) => [a.title, a.due, a.daysLeft]),
  ];
  return "\uFEFF" + rows.map((row) => row.map(celulaCsv).join(";")).join("\r\n") + "\r\n";
}
async function monthly(tx: OrgTransaction, month: string) {
  const [row] = await tx
    .select({ report: radarReports.report })
    .from(radarReports)
    .where(eq(radarReports.month, month));
  if (!row) throw new NotFoundException("Relatório mensal não registrado.");
  return row.report;
}

@Controller("admin/radar")
export class AdminRadarController {
  constructor(
    @Inject(AdminAccess) private readonly admin: AdminAccess,
    @Inject(AttendanceNotices) private readonly notices: AttendanceNotices,
    @Inject(LocalStorage) private readonly storage: LocalStorage,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  dashboard(@Req() req: FastifyRequest) {
    return this.admin.run(req, viewers, async (tx, { orgId }) => {
      const { report: current, brokenLinks } = await evaluate(tx, new Date(Date.now()), (key) =>
        this.storage.read(orgId, key),
      );
      const history = (
        await tx
          .select({ report: radarReports.report })
          .from(radarReports)
          .orderBy(desc(radarReports.month))
      ).map(({ report: { cycle, month, checkedAt, score, verifiedWeight } }) => ({
        cycle,
        month,
        checkedAt,
        score,
        verifiedWeight,
      }));
      return { current, brokenLinks, history, benchmarks: reference() };
    });
  }

  @Post("verify")
  @Header("Cache-Control", "no-store")
  verify(@Req() req: FastifyRequest) {
    return this.admin.run(req, roles, async (tx, { orgId }) => {
      const { report, contact } = await evaluate(tx, new Date(Date.now()), (key) =>
        this.storage.read(orgId, key),
      );
      await tx
        .insert(radarReports)
        .values({ orgId, month: report.month, report })
        .onConflictDoUpdate({
          target: [radarReports.orgId, radarReports.month],
          set: { report },
        });
      if (contact && this.notices.active) {
        for (const alert of report.alerts.filter((a) => a.critical)) {
          const [claimed] = await tx
            .insert(radarAlerts)
            .values({ orgId, key: alert.key })
            .onConflictDoNothing()
            .returning({ key: radarAlerts.key });
          if (claimed)
            await this.notices.enqueue(tx, {
              to: contact,
              subject: "Prazo crítico no Radar PNTP",
              text:
                alert.title + " · vencimento " + alert.due + ". Confira o painel de demonstração.",
            });
        }
      }
      return report;
    });
  }

  @Post("evidence/:id")
  @Header("Cache-Control", "no-store")
  attach(@Req() req: FastifyRequest, @Param("id") raw: string, @Body() body: unknown) {
    const id = documental(raw);
    const data = parse(radarEvidenceSchema, body);
    const values = {
      link: data.type === "link" ? data.link : null,
      fileName: data.type === "pdf" ? data.fileName : null,
      fileBase64: data.type === "pdf" ? data.base64 : null,
      confirmedAt: null,
      confirmedBy: null,
    };
    if (values.fileBase64) {
      const bytes = Buffer.from(values.fileBase64, "base64");
      if (bytes.length > 512 * 1024 || !bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
        throw new BadRequestException("Anexe um PDF válido de até 512 KiB.");
      }
    }
    return this.admin.run(req, roles, async (tx, { orgId }) => {
      await tx
        .insert(radarEvidence)
        .values({ orgId, cycle, item: id, ...values })
        .onConflictDoUpdate({
          target: [radarEvidence.orgId, radarEvidence.cycle, radarEvidence.item],
          set: values,
        });
      return { ok: true };
    });
  }

  @Post("evidence/:id/confirm")
  @Header("Cache-Control", "no-store")
  confirm(@Req() req: FastifyRequest, @Param("id") raw: string) {
    const id = documental(raw);
    return this.admin.run(req, roles, async (tx, { userId }) => {
      const [entry] = await tx
        .update(radarEvidence)
        .set({ confirmedAt: new Date(Date.now()), confirmedBy: userId })
        .where(scope(id))
        .returning({ item: radarEvidence.item });
      if (!entry) throw new NotFoundException("Anexe a evidência antes de confirmar.");
      return { ok: true };
    });
  }

  @Get("evidence/:id/file")
  @Header("Cache-Control", "no-store")
  @Header("X-Content-Type-Options", "nosniff")
  file(@Req() req: FastifyRequest, @Param("id") raw: string) {
    const id = documental(raw);
    return this.admin.run(req, viewers, async (tx) => {
      const [entry] = await tx
        .select({ data: radarEvidence.fileBase64 })
        .from(radarEvidence)
        .where(scope(id));
      if (!entry?.data) throw new NotFoundException("Arquivo não encontrado.");
      return new StreamableFile(Buffer.from(entry.data, "base64"), {
        type: "application/pdf",
        disposition: 'attachment; filename="evidencia.pdf"',
      });
    });
  }

  @Post("expiries")
  @Header("Cache-Control", "no-store")
  expiry(@Req() req: FastifyRequest, @Body() body: unknown) {
    const input = parse(radarExpirySchema, body);
    return this.admin.run(req, roles, async (tx, { orgId }) => {
      await tx
        .insert(radarExpiries)
        .values({ ...input, orgId })
        .onConflictDoNothing();
      return { ok: true };
    });
  }

  @Get("reports/:month")
  @Header("Cache-Control", "no-store")
  report(
    @Req() req: FastifyRequest,
    @Param("month") raw: string,
    @Query("format") format?: string,
  ) {
    const month = parse(radarMonthSchema, raw);
    if (format) parse(z.enum(["csv", "json"]), format);
    return this.admin.run(req, viewers, async (tx) => {
      const report = await monthly(tx, month);
      if (!format) return report;
      const isCsv = format === "csv";
      return new StreamableFile(
        Buffer.from(isCsv ? csv(report) : JSON.stringify(report, null, 2)),
        {
          type: isCsv ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
          disposition: 'attachment; filename="radar-' + month + "." + format + '"',
        },
      );
    });
  }
}
