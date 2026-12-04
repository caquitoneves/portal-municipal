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
  Post,
  Query,
  Req,
  StreamableFile,
  UnprocessableEntityException,
} from "@nestjs/common";
import {
  publicTransparencyQuerySchema,
  transparencySectionSchema,
  transparencyLoadListQuerySchema,
  transparencyLoadRequestSchema,
  transparencyPublishRequestSchema,
  type TransparencyLoadRejection,
} from "@portal/contracts";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { AdminAccess } from "../../platform/auth/admin-access.ts";
import { DatabaseService } from "../../platform/db/database.service.ts";
import { PublicOrganizations } from "../orgs/index.ts";
import { ConsultaInvalida, consultar, exportarCsv, exportarJson } from "./consulta.ts";
import { publicCsv, publicJson } from "./model.ts";
import {
  listLoads,
  publishLoad,
  readLoad,
  readPublishedScopes,
  readPublishedTransparency,
  stageSiga,
  TransparencyLoadConflict,
  TransparencyLoadNotFound,
  TransparencyLoadRejected,
} from "./publication.ts";

/** Quem prepara a carga e quem a confirma: os mesmos papéis do conteúdo do site. */
const loaders = ["admin", "editor", "implantacao", "transparencia"] as const;
const publishers = ["admin", "publicador", "implantacao"] as const;
const viewers = ["admin", "editor", "publicador", "implantacao", "transparencia"] as const;

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new BadRequestException("Dados da carga inválidos.");
  return result.data;
}

/** Erros de domínio viram HTTP depois do rollback da transação. */
async function translate<T>(operation: Promise<T>): Promise<T> {
  try {
    return await operation;
  } catch (error) {
    if (error instanceof TransparencyLoadRejected) {
      const body: TransparencyLoadRejection = {
        code: "transparency.load_rejected",
        message: error.message,
        reasons: error.reasons,
      };
      throw new UnprocessableEntityException(body);
    }
    if (error instanceof TransparencyLoadNotFound) throw new NotFoundException(error.message);
    if (error instanceof TransparencyLoadConflict) throw new ConflictException(error.message);
    throw error;
  }
}

/**
 * Carga administrativa do D1. O órgão vem só da sessão (AdminAccess) e o
 * acesso ao banco passa pelo RLS do órgão selecionado.
 */
@Controller("admin/transparency")
export class AdminTransparencyController {
  constructor(@Inject(AdminAccess) private readonly admin: AdminAccess) {}

  /** Cargas do órgão da sessão, das mais recentes para as mais antigas. */
  @Get("loads")
  @Header("Cache-Control", "no-store")
  list(@Req() req: FastifyRequest, @Query() query: unknown) {
    const { situacao } = parse(transparencyLoadListQuerySchema, query);
    return this.admin.run(req, viewers, (tx, context) => listLoads(tx, context, situacao));
  }

  /** Prévia de uma carga gravada; uma carga superada volta como recusa (422). */
  @Get("loads/:id")
  @Header("Cache-Control", "no-store")
  read(@Req() req: FastifyRequest, @Param("id") id: string) {
    const loadId = parse(z.uuid(), id);
    return translate(this.admin.run(req, viewers, (tx) => readLoad(tx, loadId)));
  }

  @Post("loads")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  stage(@Req() req: FastifyRequest, @Body() body: unknown) {
    const input = parse(transparencyLoadRequestSchema, body);
    const files = input.files.map((file) => ({
      name: file.name,
      bytes: Buffer.from(file.base64, "base64"),
    }));
    return translate(
      this.admin.run(req, loaders, (tx, context) => stageSiga(tx, context, files, input.scopes)),
    );
  }

  @Post("loads/:id/publish")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  publish(@Req() req: FastifyRequest, @Param("id") id: string, @Body() body: unknown) {
    const loadId = parse(z.uuid(), id);
    const { loadHash } = parse(transparencyPublishRequestSchema, body);
    return translate(
      this.admin.run(req, publishers, (tx, context) => publishLoad(tx, context, loadId, loadHash)),
    );
  }
}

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

  /**
   * Consulta pública por seção (spec D1, seção 4). Sem `formato`, devolve a
   * página pedida para o site; com `formato=csv|json`, o recorte completo para
   * download, com os mesmos filtros, campos e ordenação. Órgão sem nenhuma
   * competência publicada recebe o recorte vazio; o site decide pelo módulo ativo.
   */
  @Get(":host/consulta/:secao")
  @Header("Cache-Control", "no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async consulta(
    @Param("host") host: string,
    @Param("secao") secao: string,
    @Query() query: unknown,
  ) {
    const hostname = z.hostname().safeParse(host.toLowerCase().replace(/\.$/, ""));
    const section = transparencySectionSchema.safeParse(secao);
    const input = publicTransparencyQuerySchema.safeParse(query);
    if (!hostname.success || !section.success || !input.success)
      throw new BadRequestException("Parâmetros inválidos.");
    const org = await this.organizations.resolve(hostname.data);
    if (!org) throw new NotFoundException("Órgão não encontrado.");
    const scopes = await (await this.database.access()).withOrg(org.orgId, readPublishedScopes);
    const formato = input.data.formato;
    let resposta;
    try {
      resposta = consultar(section.data, scopes, input.data, { tudo: formato !== undefined });
    } catch (error) {
      if (error instanceof ConsultaInvalida) throw new BadRequestException(error.message);
      throw error;
    }
    if (!formato) return resposta;
    const nome = `${section.data}-${resposta.meta.exercicio ?? "sem-exercicio"}.${formato}`;
    return formato === "csv"
      ? new StreamableFile(Buffer.from(exportarCsv(resposta)), {
          type: "text/csv; charset=utf-8",
          disposition: `attachment; filename="${nome}"`,
        })
      : new StreamableFile(Buffer.from(exportarJson(resposta)), {
          type: "application/json; charset=utf-8",
          disposition: `attachment; filename="${nome}"`,
        });
  }
}
