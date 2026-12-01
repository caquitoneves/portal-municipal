import {
  BadRequestException,
  Controller,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  Query,
  StreamableFile,
} from "@nestjs/common";
import { z } from "zod";
import { DatabaseService } from "../../platform/db/database.service.ts";
import { PublicOrganizations } from "../orgs/index.ts";
import { publicCsv, publicJson } from "./model.ts";
import { readPublishedTransparency } from "./publication.ts";

const querySchema = z.object({
  unidade: z
    .string()
    .regex(/^\d{1,4}$/)
    .optional(),
  competencia: z
    .string()
    .regex(/^\d{4}(?:0[1-9]|1[0-2])$/)
    .optional(),
  formato: z.enum(["json", "csv"]).default("json"),
  secao: z.enum(["receitas", "empenhos"]).default("empenhos"),
});

@Controller("public/transparency")
export class PublicTransparencyController {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PublicOrganizations) private readonly organizations: PublicOrganizations,
  ) {}

  @Get(":host")
  @Header("Cache-Control", "no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async read(@Param("host") host: string, @Query() query: unknown) {
    const hostname = z.hostname().safeParse(host.toLowerCase().replace(/\.$/, ""));
    const input = querySchema.safeParse(query);
    if (!hostname.success || !input.success) throw new BadRequestException("Parâmetros inválidos.");
    const org = await this.organizations.resolve(hostname.data);
    if (!org) throw new NotFoundException("Órgão não encontrado.");
    const { unidade, competencia, formato, secao } = input.data;
    const scopes = await (
      await this.database.access()
    ).withOrg(org.orgId, (tx) =>
      readPublishedTransparency(tx, { managementUnit: unidade, period: competencia }),
    );
    return formato === "csv"
      ? new StreamableFile(Buffer.from(publicCsv(scopes, secao)), {
          type: "text/csv; charset=utf-8",
          disposition: `attachment; filename="${secao}.csv"`,
        })
      : new StreamableFile(Buffer.from(publicJson(scopes)), {
          type: "application/json; charset=utf-8",
        });
  }
}
