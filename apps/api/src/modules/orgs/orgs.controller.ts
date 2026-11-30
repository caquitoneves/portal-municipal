import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
} from "@nestjs/common";
import { z } from "zod";
import { DatabaseService } from "../../platform/db/database.service.ts";

const hostSchema = z.hostname();

@Controller("public/orgs")
export class OrgsController {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  @Get("by-host/:host")
  async byHost(@Param("host") candidate: string) {
    const host = hostSchema.safeParse(candidate.toLowerCase().replace(/\.$/, ""));
    if (!host.success) throw new BadRequestException("Host inválido.");
    const org = await (await this.database.access()).resolveOrgByHost(host.data);
    if (!org) throw new NotFoundException("Órgão não encontrado.");
    return org;
  }
}
